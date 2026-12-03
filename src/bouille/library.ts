import { PAINT_SHEETS, defaultBouille, parseBouille, stringifyBouille, type BouilleData, type Part } from './model';

/**
 * Bibliothèque de Bouilles : modèles de départ, Bouilles enregistrées sur l'appareil, et code de partage
 * (Bouille compressée, sans les peintures, à coller ou à scanner en QR code).
 */

// ---------- Bouilles de départ ----------

type Over = Partial<Record<Exclude<keyof BouilleData, 'v' | 'body'>, Partial<Part> & { f?: boolean }>> & { body?: Partial<BouilleData['body']> };
function make(o: Over): BouilleData {
  const b = defaultBouille();
  for (const [k, v] of Object.entries(o)) {
    const cur = (b as unknown as Record<string, object>)[k];
    (b as unknown as Record<string, object>)[k] = { ...cur, ...v };
  }
  return parseBouille(b)!;
}

export const STARTERS: { id: string; b: () => BouilleData }[] = [
  { id: 'sacha', b: () => make({ hair: { s: 3, c: 1 }, eyes: { s: 1, c: 1 }, mouth: { s: 1 }, body: { c: 5, p: 0 } }) },
  { id: 'lina', b: () => make({ face: { s: 4, c: 0 }, hair: { s: 13, c: 3 }, eyes: { s: 12, c: 4 }, mouth: { s: 0, c: 5 }, hat: { s: 5, c: 7 }, body: { o: 7, c: 7, a: 10 } }) },
  { id: 'papy', b: () => make({ face: { s: 1, c: 2 }, hair: { s: 1, c: 9 }, brows: { s: 3, c: 9 }, must: { s: 2, k: '#e8e8e8' }, glasses: { s: 2, c: 1 }, body: { o: 6, c: 9, a: 2, h: -1 } }) },
  { id: 'rocky', b: () => make({ face: { s: 6, c: 4 }, hair: { s: 5, c: 0 }, brows: { s: 5, c: 0, z: 2 }, eyes: { s: 3, c: 0 }, body: { o: 1, c: 0, a: 11, w: 2, x: 1, xc: 5 } }) },
  { id: 'nina', b: () => make({ face: { s: 3, c: 1 }, hair: { s: 20, c: 6 }, eyes: { s: 2, c: 3 }, mark: { s: 3 }, body: { o: 8, c: 10, p: 5, x: 2, xc: 2 } }) },
  { id: 'max', b: () => make({ face: { s: 2, c: 5 }, hair: { s: 2, c: 0 }, eyes: { s: 4, c: 0 }, hat: { s: 1, c: 0 }, body: { o: 5, c: 4, a: 10, x: 5, xc: 1 } }) },
  { id: 'zoe', b: () => make({ face: { s: 5, c: 0 }, hair: { s: 22, c: 11 }, eyes: { s: 15, c: 6 }, mouth: { s: 3, c: 5 }, body: { o: 3, c: 8, a: 10, s: 8 } }) },
  { id: 'leo', b: () => make({ face: { s: 7, c: 7 }, hair: { s: 21, c: 0 }, eyes: { s: 5, c: 0 }, beard: { s: 2 }, body: { o: 2, c: 11, a: 0, p: 1, s: 1, h: 1 } }) },
];

// ---------- Code de partage ----------

const PREFIX = 'B1';
const b64url = (u8: Uint8Array) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const w = stream.writable.getWriter();
  w.write(data as BufferSource).catch(() => {});
  w.close().catch(() => {});
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

/** Bouille sans ses peintures (trop lourdes pour un code ou un QR code) */
export function withoutPaint(b: BouilleData): BouilleData {
  const c = parseBouille(stringifyBouille(b))!;
  for (const s of Object.values(PAINT_SHEETS)) delete (c as unknown as Record<string, unknown>)[s.key];
  return c;
}
export const hasPaint = (b: BouilleData) => Object.values(PAINT_SHEETS).some((s) => !!(b as unknown as Record<string, unknown>)[s.key]);

/** Code court d'une Bouille (sans peintures) : « B1 » + JSON compressé en base64url. */
export async function encodeShare(b: BouilleData): Promise<string> {
  const json = new TextEncoder().encode(stringifyBouille(withoutPaint(b)));
  return PREFIX + b64url(await pipe(json, new CompressionStream('deflate-raw')));
}

/** Retrouve une Bouille depuis un code, ou un lien qui en contient un (…#/bouille/B1…). */
export async function decodeShare(text: string): Promise<BouilleData | null> {
  const m = /B1[A-Za-z0-9_-]{8,}/.exec(text.trim());
  if (!m) return null;
  try {
    const raw = await pipe(unb64url(m[0].slice(PREFIX.length)), new DecompressionStream('deflate-raw'));
    const b = parseBouille(new TextDecoder().decode(raw));
    return b ? withoutPaint(b) : null;
  } catch {
    return null;
  }
}

/** Lien qui ouvre la Bouille partagée dans le créateur */
export const shareLink = (code: string) => `${location.origin}${location.pathname}#/bouille/${code}`;

// ---------- Bouilles enregistrées (sur cet appareil) ----------

export interface SavedBouille {
  id: string;
  name: string;
  data: string;
  at: number;
}
const KEY = 'dt.bouilles';
export const SAVED_MAX = 24;

export function listSaved(): SavedBouille[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedBouille[];
    return Array.isArray(v) ? v.filter((s) => s && typeof s.data === 'string' && parseBouille(s.data)) : [];
  } catch {
    return [];
  }
}
function write(list: SavedBouille[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}
/**
 * Enregistre une Bouille sous un nom. Si l'appareil manque de place, elle est gardée sans ses peintures.
 * Renvoie la liste à jour, ou null si c'est impossible (liste pleine).
 */
export function addSaved(b: BouilleData, name: string): { list: SavedBouille[]; noPaint: boolean } | null {
  const list = listSaved();
  if (list.length >= SAVED_MAX) return null;
  const item: SavedBouille = { id: Math.random().toString(36).slice(2, 10), name: name.trim().slice(0, 40) || '…', data: stringifyBouille(b), at: Date.now() };
  if (write([item, ...list])) return { list: [item, ...list], noPaint: false };
  item.data = stringifyBouille(withoutPaint(b));
  return write([item, ...list]) ? { list: [item, ...list], noPaint: true } : null;
}
export function removeSaved(id: string): SavedBouille[] {
  const list = listSaved().filter((s) => s.id !== id);
  write(list);
  return list;
}
