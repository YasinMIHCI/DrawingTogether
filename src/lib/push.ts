import { getSupabase } from '../net/supabase';
import { VAPID_PUBLIC_KEY } from '../net/config';
import { native } from './platform';

/**
 * Web Push : le navigateur garde un abonnement (adresse + clés) que l'on range dans le compte
 * (table push_subscriptions, social-9.sql). La fonction Supabase « push » s'en sert pour prévenir
 * même quand le site est fermé : « Bob a répondu à ton dessin ».
 */
export const pushSupported =
  !native && !!VAPID_PUBLIC_KEY && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  return (await navigator.serviceWorker.getRegistration()) ?? undefined;
}

export type PushResult = 'ok' | 'denied' | 'unsupported' | 'setup' | 'error';

/** Active les notifications sur cet appareil. */
export async function enablePush(locale: string): Promise<PushResult> {
  if (!pushSupported) return 'unsupported';
  try {
    if ((await Notification.requestPermission()) !== 'granted') return 'denied';
    const reg = await registration();
    if (!reg) return 'unsupported';
    const sub = (await reg.pushManager.getSubscription())
      ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
    const json = sub.toJSON();
    const r = await (await getSupabase()).from('push_subscriptions').upsert({
      endpoint: sub.endpoint, p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '', locale,
    });
    if (r.error) return /push_subscriptions|relation|schema cache/i.test(r.error.message) ? 'setup' : 'error';
    return 'ok';
  } catch {
    return 'error';
  }
}

/** Coupe les notifications sur cet appareil. */
export async function disablePush(): Promise<void> {
  if (!pushSupported) return;
  try {
    const sub = await (await registration())?.pushManager.getSubscription();
    if (!sub) return;
    await (await getSupabase()).from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  } catch {
    /* rien */
  }
}
