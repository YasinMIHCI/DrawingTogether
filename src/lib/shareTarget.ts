/**
 * Image, vidéo ou texte reçus du bouton « Partager » d'une autre appli (appli installée depuis le site, Android
 * et ordinateur). Le service worker les range dans le cache « dt-shared » puis ouvre #/feed?share=1
 * (voir src/sw-template.js et « share_target » dans public/manifest.webmanifest).
 */
export const SHARE_CACHE = 'dt-shared';
/** Un partage plus vieux est oublié (on ne propose pas un fichier d'hier). */
const MAX_AGE = 60 * 60 * 1000;

export interface Incoming {
  file: File | null;
  text: string;
}

export function hasIncoming(hash = location.hash): boolean {
  return /[?&]share=1(&|$)/.test(hash);
}

/** Lit puis efface le partage en attente (null s'il n'y en a pas ou s'il a expiré). */
export async function takeIncoming(): Promise<Incoming | null> {
  if (typeof caches === 'undefined') return null;
  const cache = await caches.open(SHARE_CACHE);
  const meta = await cache.match('shared/meta');
  if (!meta) return null;
  const m = (await meta.json().catch(() => null)) as { name?: string; type?: string; text?: string; at?: number } | null;
  const res = await cache.match('shared/file');
  const blob = res ? await res.blob() : null;
  await Promise.all([cache.delete('shared/meta'), cache.delete('shared/file')]);
  if (!m || !m.at || Date.now() - m.at > MAX_AGE) return null;
  const file = blob && blob.size ? new File([blob], m.name || 'partage', { type: m.type || blob.type }) : null;
  const text = (m.text ?? '').trim();
  return file || text ? { file, text } : null;
}
