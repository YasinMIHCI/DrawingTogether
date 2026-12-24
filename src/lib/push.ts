import { getSupabase } from '../net/supabase';
import { SUPABASE_KEY, SUPABASE_URL } from '../net/config';
import { native } from './platform';

/**
 * Web Push : le navigateur garde un abonnement (adresse + clés) que l'on range dans le compte
 * (push_subscribe, social-10.sql). La fonction Supabase « push » s'en sert pour prévenir même quand
 * le site est fermé : nouveau message, réponse à un dessin… Elle donne aussi la clé publique d'envoi.
 */
export const pushSupported =
  !native && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const registration = () => navigator.serviceWorker.getRegistration();

export type PushResult = 'ok' | 'denied' | 'unsupported' | 'setup' | 'error';

/** Clé publique d'envoi ; null si la fonction « push » n'est pas (ou mal) installée. Pas de réseau : erreur. */
async function serverKey(): Promise<string | null> {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/push`, { headers: { apikey: SUPABASE_KEY } });
  if (!r.ok) return null;
  const { key } = (await r.json().catch(() => ({}))) as { key?: unknown };
  return typeof key === 'string' && key ? key : null;
}

/** Abonne cet appareil et le range dans le compte connecté. */
async function subscribe(locale: string): Promise<PushResult> {
  const reg = await registration();
  if (!reg) return 'unsupported';
  const key = await serverKey();
  if (!key) return 'setup';
  const wanted = keyBytes(key);
  let sub = await reg.pushManager.getSubscription();
  const current = sub?.options.applicationServerKey;
  // Abonnement fait avec une autre clé (fonction réinstallée) : le serveur ne pourrait plus s'en servir
  if (sub && current && String(new Uint8Array(current)) !== String(wanted)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted });
  const keys = sub.toJSON().keys;
  const { error } = await (await getSupabase()).rpc('push_subscribe', {
    p_endpoint: sub.endpoint, p_p256dh: keys?.p256dh ?? '', p_auth: keys?.auth ?? '', p_locale: locale,
  });
  if (!error) return 'ok';
  return /push_subscribe|schema cache/i.test(error.message) ? 'setup' : 'error';
}

/** Active les notifications sur cet appareil. */
export async function enablePush(locale: string): Promise<PushResult> {
  if (!pushSupported) return 'unsupported';
  try {
    if ((await Notification.requestPermission()) !== 'granted') return 'denied';
    return await subscribe(locale);
  } catch {
    return 'error';
  }
}

/** Au démarrage, option déjà active : le navigateur a pu changer d'adresse, ou le compte n'est plus le même. */
export async function refreshPush(locale: string): Promise<void> {
  if (!pushSupported || Notification.permission !== 'granted') return;
  await subscribe(locale).catch(() => {});
}

/** Coupe les notifications sur cet appareil (réglage, ou déconnexion du compte). */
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
