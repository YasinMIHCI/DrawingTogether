import { Capacitor } from '@capacitor/core';
import { downloadBlob } from './download';

/** Site ou appli Android / iOS (Capacitor) : ce qui change d'une plateforme à l'autre. */

export const platform = Capacitor.getPlatform() as 'web' | 'android' | 'ios';
export const native = platform !== 'web';

/** Adresse publique du site : les liens partagés depuis l'appli pointent ici (l'appli, elle, tourne sur « localhost »). */
export const PUBLIC_URL = 'https://yasinmihci.github.io/DrawingTogether/';

/** Adresse du site (sans le #) pour fabriquer des liens à partager. */
export function appBase(loc: { origin: string; pathname: string } = location): string {
  return native ? PUBLIC_URL : loc.origin + loc.pathname;
}

/** Fenêtre de partage du système disponible ? */
export const canShare = native || (typeof navigator !== 'undefined' && typeof navigator.share === 'function');

/** Partage d'un lien (feuille de partage du téléphone). Renvoie false si on a annulé ou si c'est impossible. */
export async function shareLink(o: { title: string; text?: string; url: string }): Promise<boolean> {
  try {
    if (native) {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title: o.title, text: o.text, url: o.url, dialogTitle: o.title });
    } else {
      await navigator.share(o);
    }
    return true;
  } catch {
    return false;
  }
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/**
 * Enregistre un fichier : téléchargement sur le site ; dans l'appli (où les téléchargements n'existent pas),
 * le fichier est écrit puis proposé à la feuille de partage (« Enregistrer dans Photos / Fichiers », envoyer…).
 */
export async function saveFile(blob: Blob, filename: string): Promise<void> {
  if (!native) {
    downloadBlob(blob, filename);
    return;
  }
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  const { uri } = await Filesystem.writeFile({ path: filename, data: await toBase64(blob), directory: Directory.Cache });
  try {
    await Share.share({ title: filename, files: [uri], dialogTitle: filename });
  } catch {
    /* partage annulé */
  }
}

/** La feuille de partage du téléphone accepte-t-elle ce fichier (vidéo, GIF…) ? */
export function canShareFile(file: File): boolean {
  if (native) return true;
  try {
    return typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * Partage un fichier vers une autre appli (Instagram, TikTok, messages…) par la feuille de partage ;
 * sinon il est enregistré. Renvoie false si la personne a annulé.
 */
export async function shareFile(blob: Blob, filename: string): Promise<boolean> {
  const file = new File([blob], filename, { type: blob.type });
  if (native) {
    await saveFile(blob, filename);
    return true;
  }
  if (canShareFile(file)) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false;
    }
  }
  downloadBlob(blob, filename);
  return true;
}
