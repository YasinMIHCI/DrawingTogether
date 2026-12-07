import { native } from './platform';

/** Installation de l'appli : invite d'installation (Chrome, Edge, Android), consignes pour iPhone / iPad. */

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Fichier APK publié par GitHub Actions (dernière version). */
export const APK_URL = 'https://github.com/YasinMIHCI/DrawingTogether/releases/latest/download/DrawingTogether.apk';

const standalone = () =>
  typeof matchMedia === 'function' && (matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);

export const install = $state<{ prompt: InstallPromptEvent | null; installed: boolean }>({ prompt: null, installed: standalone() });

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // On garde l'invite pour notre propre bouton « Installer »
    e.preventDefault();
    install.prompt = e as InstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => {
    install.installed = true;
    install.prompt = null;
  });
}

const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
/** iPhone, iPad (y compris les iPad qui se présentent comme un Mac) */
export const isIos = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
export const isAndroid = /Android/.test(ua);
/** Safari sur iPhone : les autres navigateurs d'iOS n'ont pas toujours « Sur l'écran d'accueil » */
export const isIosSafari = isIos && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);

export type InstallState = 'app' | 'installed' | 'prompt' | 'ios' | 'ios-other' | 'manual';

export function installState(): InstallState {
  if (native) return 'app';
  if (install.installed) return 'installed';
  if (install.prompt) return 'prompt';
  if (isIos) return isIosSafari ? 'ios' : 'ios-other';
  return 'manual';
}

/** Ouvre l'invite d'installation du navigateur ; true si l'utilisateur a accepté. */
export async function promptInstall(): Promise<boolean> {
  const p = install.prompt;
  if (!p) return false;
  await p.prompt();
  const { outcome } = await p.userChoice;
  install.prompt = null;
  if (outcome === 'accepted') install.installed = true;
  return outcome === 'accepted';
}
