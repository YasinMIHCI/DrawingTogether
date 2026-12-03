import { native } from './platform';

/**
 * Notifications du système : API Notification + service worker sur le site, notifications locales dans l'appli.
 * Un clic ouvre l'adresse interne (#/messages/…) donnée à la notification.
 */

export const notifySupported = native || (typeof window !== 'undefined' && 'Notification' in window);

export async function notifyPermission(): Promise<NotificationPermission> {
  if (native) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const p = (await LocalNotifications.checkPermissions()).display;
    return p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'default';
  }
  return notifySupported ? Notification.permission : 'denied';
}

/** Demande l'autorisation (si besoin) ; true si elle est accordée. */
export async function requestNotify(): Promise<boolean> {
  try {
    if (native) {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      return (await LocalNotifications.requestPermissions()).display === 'granted';
    }
    if (!notifySupported || Notification.permission === 'denied') return false;
    if (Notification.permission === 'granted') return true;
    return (await Notification.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

/** Petit nombre stable tiré d'un texte (identifiant des notifications locales : une par discussion). */
function idOf(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 2_000_000_000;
}

export async function showNotification(n: { title: string; body: string; tag: string; icon?: string | null; hash: string }): Promise<void> {
  try {
    if (native) {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      await LocalNotifications.schedule({ notifications: [{ id: idOf(n.tag), title: n.title, body: n.body, extra: { hash: n.hash } }] });
      return;
    }
    if ((await notifyPermission()) !== 'granted') return;
    // Par le service worker si possible : seule façon qui marche sur Android, et le clic revient dans l'onglet
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    const opts = { body: n.body, tag: n.tag, icon: n.icon ?? undefined, data: { hash: n.hash } };
    if (reg) {
      await reg.showNotification(n.title, opts);
      return;
    }
    const note = new Notification(n.title, opts);
    note.onclick = () => {
      window.focus();
      location.hash = n.hash;
      note.close();
    };
  } catch {
    /* notification impossible : la bulle et le badge restent */
  }
}

/** Clics sur les notifications (service worker ou appli) : ouvrir la bonne page. */
export function listenNotificationClicks(): void {
  if (native) {
    import('@capacitor/local-notifications').then(({ LocalNotifications }) =>
      LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
        const hash = (e.notification.extra as { hash?: string } | undefined)?.hash;
        if (hash?.startsWith('#/')) location.hash = hash;
      }),
    ).catch(() => {});
    return;
  }
  navigator.serviceWorker?.addEventListener('message', (e: MessageEvent) => {
    const d = e.data as { type?: string; hash?: string } | null;
    if (d?.type === 'dt-open' && d.hash?.startsWith('#/')) location.hash = d.hash;
  });
}
