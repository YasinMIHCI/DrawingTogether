/**
 * Mises à jour du site installé : quand une nouvelle version est prête (nouveau service worker en attente),
 * un bandeau propose de recharger. On vérifie au démarrage, quand on revient sur l'onglet, et toutes les 30 minutes.
 */
export const update = $state({ ready: false, dismissed: false });

let registration: ServiceWorkerRegistration | null = null;

export async function registerServiceWorker(): Promise<void> {
  const sw = navigator.serviceWorker;
  try {
    registration = await sw.register('./sw.js');
  } catch {
    return;
  }
  const reg = registration;
  // Une version attend déjà (téléchargée lors d'une visite précédente)
  if (reg.waiting && sw.controller) update.ready = true;
  reg.addEventListener('updatefound', () => {
    const next = reg.installing;
    next?.addEventListener('statechange', () => {
      // « installed » avec une page déjà contrôlée = mise à jour (pas la toute première installation)
      if (next.state === 'installed' && sw.controller) {
        update.ready = true;
        update.dismissed = false;
      }
    });
  });
  // La nouvelle version a pris la main : on recharge une seule fois
  let reloading = false;
  sw.addEventListener('controllerchange', () => {
    if (reloading || !update.ready) return;
    reloading = true;
    location.reload();
  });
  const check = () => reg.update().catch(() => {});
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
  setInterval(check, 30 * 60 * 1000);
}

/** Active la nouvelle version ; la page se recharge dès qu'elle a pris la main. */
export function applyUpdate(): void {
  const waiting = registration?.waiting;
  if (waiting) waiting.postMessage({ type: 'dt-skip-waiting' });
  else location.reload();
}
