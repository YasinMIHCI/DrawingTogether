import { PAINT_SHEETS, parseBouille, stringifyBouille, type BouilleData } from '../bouille/model';

/** Petits outils de la discussion : liens cliquables, Bouilles partagées, brouillons, emojis. */

/** 24 emojis proposés à côté de la zone de texte. */
export const EMOJIS = [
  '😊', '😂', '🥰', '😍', '😎', '🤔', '😮', '😢',
  '😡', '🥳', '😴', '🙃', '👍', '👏', '🙌', '💪',
  '❤️', '🔥', '✨', '🎨', '🖌️', '🌈', '⭐', '🎉',
];

// ---------- Brouillons ----------

/**
 * Message commencé, par discussion. Gardé en mémoire (module) : il survit aux changements de page dans l'appli,
 * mais disparaît à la fermeture de l'onglet.
 */
const drafts = new Map<string, string>();
export function getDraft(conv: string): string {
  return drafts.get(conv) ?? '';
}
export function setDraft(conv: string, text: string): void {
  if (text) drafts.set(conv, text);
  else drafts.delete(conv);
}

// ---------- Liens ----------

export type Segment = { text: string } | { url: string; label: string; internal: string | null };

const URL_RE = /\bhttps?:\/\/[^\s<>"']+/gi;
/** Ponctuation collée à la fin d'un lien (« voir https://x.fr. ») : elle n'en fait pas partie. */
const TRAIL = /[.,;:!?)\]}»]+$/;

/** Adresse de l'appli (sans le #) : les liens qui commencent par elle s'ouvrent dans l'appli. */
export function appBase(loc: { origin: string; pathname: string } = location): string {
  return loc.origin + loc.pathname;
}

/** Le #/… d'un lien vers l'appli, sinon null (lien externe). */
export function internalHash(url: string, base = appBase()): string | null {
  if (!url.startsWith(base)) return null;
  const rest = url.slice(base.length);
  if (rest === '' || rest === '#' || rest === '#/') return '#/';
  return rest.startsWith('#/') ? rest : null;
}

/** Découpe un message en texte et liens (http et https seulement). */
export function linkify(text: string, base = appBase()): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    let url = m[0];
    const trail = url.match(TRAIL)?.[0] ?? '';
    // Une parenthèse fermante fait partie du lien si elle en ferme une ouverte dedans (Wikipédia…)
    const keep = trail.startsWith(')') && (url.match(/\(/g)?.length ?? 0) > (url.slice(0, -trail.length).match(/\)/g)?.length ?? 0) ? 1 : 0;
    url = url.slice(0, url.length - trail.length + keep);
    const start = m.index!;
    if (start > last) out.push({ text: text.slice(last, start) });
    out.push({ url, label: url, internal: internalHash(url, base) });
    last = start + url.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

// ---------- Bouilles partagées ----------

/** Préfixe du paramètre de route : #/bouille/~CODE */
const MARK = '~';

function toBase64Url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromBase64Url(s: string): string | null {
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

/** Code d'une Bouille pour un lien. Les peintures encore locales (data URL, trop lourdes pour un lien) sont retirées. */
export function bouilleCode(b: BouilleData): string {
  const copy = parseBouille(stringifyBouille(b))!;
  for (const s of Object.values(PAINT_SHEETS)) {
    const k = s.key as keyof BouilleData;
    if (typeof copy[k] === 'string' && (copy[k] as string).startsWith('data:')) delete copy[k];
  }
  return toBase64Url(stringifyBouille(copy));
}

/** Lien de partage complet d'une Bouille. */
export function bouilleLink(b: BouilleData, base = appBase()): string {
  return `${base}#/bouille/${MARK}${bouilleCode(b)}`;
}

/** Paramètre de route (#/bouille/~CODE) → Bouille, ou null. */
export function bouilleFromParam(param: string): BouilleData | null {
  if (!param.startsWith(MARK)) return null;
  const json = fromBase64Url(param.slice(MARK.length));
  return json ? parseBouille(json) : null;
}

/** Bouille contenue dans un lien interne (#/bouille/~CODE), ou null. */
export function bouilleInHash(hash: string | null): BouilleData | null {
  const m = hash?.match(/^#\/bouille\/(~[A-Za-z0-9_-]+)$/);
  return m ? bouilleFromParam(m[1]) : null;
}
