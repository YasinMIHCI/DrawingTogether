/** Une « Bouille » : personnage du joueur, décrit par un petit objet JSON (quelques centaines d'octets). */

/** Réglages d'une partie : modèle, couleur, taille, hauteur, écart, rotation (en crans). */
export interface Part {
  /** Modèle ; -1 = aucun (pour les parties retirables : voir REMOVABLE) */
  s: number;
  c: number;
  /** Couleur libre (#rrggbb) choisie au nuancier : remplace la couleur de la palette `c` */
  k?: string;
  z: number;
  y: number;
  x: number;
  r: number;
}

export interface BouilleData {
  /** 2 : yeux, lunettes, barbes, moustaches des planches 3D (voir migrateV1) */
  v: 2;
  face: Part; // s = forme du visage, c = teint
  hair: Part & { f: boolean }; // f = coiffure en miroir
  brows: Part;
  eyes: Part;
  nose: Part;
  mouth: Part; // c = couleur des lèvres
  beard: Part;
  must: Part;
  glasses: Part;
  mark: Part; // grain de beauté, taches de rousseur, joues…
  hat: Part; // accessoire de tête (à débloquer : voir rewards.ts), 0 = aucun
  body: { h: number; w: number; c: number; p: number; ck?: string; pk?: string }; // taille, carrure, haut, bas (+ couleurs libres)
  /** Peinture sur le visage : image PNG (data URL en local, ou adresse publique une fois envoyée) */
  paint?: string;
  /** Peinture de l'arrière de la tête, du corps (devant) et du dos — mêmes formats */
  paintHead?: string;
  paintBody?: string;
  paintBack?: string;
  /** Calques plats (« feuilles » posées devant / derrière la tête et le corps) : le dessin peut dépasser de la silhouette */
  flatFace?: string;
  flatHead?: string;
  flatBody?: string;
  flatBack?: string;
}

/** Cadre des calques de la tête (repère 2D) : déborde largement autour de la tête. */
export const FLAT_HEAD_BOX = { x: -30, y: -40, s: 260 } as const;

/** Les 4 feuilles de peinture : champ de la Bouille, taille en pixels, nom du fichier en ligne. */
export const PAINT_SHEETS = {
  face: { key: 'paint', w: 128, h: 128, file: 'paint.png' },
  head: { key: 'paintHead', w: 128, h: 128, file: 'paint-head.png' },
  body: { key: 'paintBody', w: 128, h: 208, file: 'paint-body.png' },
  back: { key: 'paintBack', w: 128, h: 208, file: 'paint-back.png' },
  flatFace: { key: 'flatFace', w: 160, h: 160, file: 'flat-face.png' },
  flatHead: { key: 'flatHead', w: 160, h: 160, file: 'flat-head.png' },
  flatBody: { key: 'flatBody', w: 160, h: 208, file: 'flat-body.png' },
  flatBack: { key: 'flatBack', w: 160, h: 208, file: 'flat-back.png' },
} as const;
export type PaintSheet = keyof typeof PAINT_SHEETS;

/** Zone (repère de la Bouille) couverte par la peinture, et taille de l'image en pixels. */
export const PAINT_BOX = { x: 18, y: 22, s: 164 } as const;
export const PAINT_SIZE = 128;

/** N'accepte que des images PNG en data URL ou hébergées dans le stockage public des avatars (pas de guillemets possibles). */
export function isSafePaint(v: unknown): v is string {
  return typeof v === 'string' && v.length < 400_000 &&
    (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v) || /^https:\/\/[a-z0-9.-]+\/storage\/v1\/object\/public\/avatars\/[\w\-/.]+(\?v=\d+)?$/.test(v));
}

export type Category = 'face' | 'hair' | 'brows' | 'eyes' | 'nose' | 'mouth' | 'beard' | 'must' | 'glasses' | 'mark' | 'hat' | 'body';

export const SKIN = ['#ffe4cc', '#fcd5b0', '#f6c393', '#eaae7b', '#d69766', '#bb7c4c', '#9a643d', '#734a2d', '#ffdcd2', '#f3cba6'];
export const HAIR = ['#2b2523', '#4a2f23', '#6e4426', '#9a6a3c', '#d9b263', '#efe3c4', '#b0452a', '#d9772f', '#8f8f8f', '#f2f2f2', '#3c6fd1', '#e07aa8', '#4f9a4a', '#7c4ec4'];
export const EYE = ['#2a2420', '#6b4325', '#8a6a2e', '#3e8a4f', '#3b7fc4', '#7c8691', '#7a4fb8', '#b0383a'];
export const LIP = ['#d9776f', '#c75b5b', '#b04a5e', '#e39a8a', '#8d4a3d', '#e2607f'];
export const GLASS = ['#2b2b2b', '#7a4a2a', '#c23b3b', '#2f6fd0', '#3c9a3c', '#d4a12a', '#9a9aa2', '#e07aa8'];
export const CLOTH = ['#e2483d', '#f08a2c', '#f2c933', '#9bd33f', '#3c9a3c', '#2f6fd0', '#5cb8e6', '#ef8fb7', '#8a5ad0', '#8a5a3a', '#f4f4f4', '#3a3a3a'];
/** Accessoires de tête : mêmes teintes que les vêtements, avec l'or à la place du jaune */
export const HAT = CLOTH.map((c, i) => (i === 2 ? '#ffcf4a' : c));
export const PANTS = ['#3b4a6b', '#2b2b2b', '#6b5a48', '#8b8f96', '#c8b08a', '#5a3d6b', '#4271b8'];

/** Parties qu'on peut retirer (tête vide) : s = -1. Les numéros existants ne changent pas. */
export const REMOVABLE = new Set<Category>(['brows', 'eyes', 'nose', 'mouth']);

const HEX = /^#[0-9a-f]{6}$/i;
/** Couleur d'une partie : la couleur libre si elle existe, sinon celle de la palette. */
export function colorOf(p: { c: number; k?: string }, palette: string[], fallback = 0): string {
  return p.k && HEX.test(p.k) ? p.k : (palette[p.c] ?? palette[fallback]);
}
export const shirtOf = (b: BouilleData) => (b.body.ck && HEX.test(b.body.ck) ? b.body.ck : (CLOTH[b.body.c] ?? CLOTH[0]));
export const pantsOf = (b: BouilleData) => (b.body.pk && HEX.test(b.body.pk) ? b.body.pk : (PANTS[b.body.p] ?? PANTS[0]));

/** Nombre de modèles par partie (le 0 vaut « aucun » pour les parties facultatives). */
export const COUNT: Record<Exclude<Category, 'body'>, number> = {
  face: 12, hair: 25, brows: 12, eyes: 12, nose: 10, mouth: 16, beard: 9, must: 6, glasses: 13, mark: 8, hat: 12,
};
export const COLORS: Partial<Record<Category, string[]>> = {
  face: SKIN, hair: HAIR, brows: HAIR, eyes: EYE, mouth: LIP, glasses: GLASS, hat: HAT, body: CLOTH,
};
/** Réglages proposés pour chaque partie. */
export const ADJUST: Record<Category, ('z' | 'y' | 'x' | 'r')[]> = {
  face: [], hair: [], brows: ['z', 'y', 'x', 'r'], eyes: ['z', 'y', 'x', 'r'], nose: ['z', 'y'], mouth: ['z', 'y'],
  beard: [], must: ['z', 'y'], glasses: ['z', 'y'], mark: ['y', 'x'], hat: ['z', 'y'], body: [],
};
export const RANGE = { z: 5, y: 6, x: 6, r: 4 } as const;

const part = (s = 0, c = 0): Part => ({ s, c, z: 0, y: 0, x: 0, r: 0 });

export function defaultBouille(): BouilleData {
  return {
    v: 2,
    face: part(2, 1), hair: { ...part(4, 1), f: false }, brows: part(1, 1), eyes: part(0, 0), nose: part(0),
    mouth: part(0, 0), beard: part(0), must: part(0), glasses: part(0), mark: part(0), hat: part(0),
    body: { h: 0, w: 0, c: 5, p: 0 },
  };
}

let rng: () => number = Math.random;
const rnd = (n: number) => Math.floor(rng() * n);
const chance = (p: number) => rng() < p;

/** Générateur pseudo-aléatoire reproductible (mêmes passants à chaque visite). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomBouille(random: () => number = Math.random): BouilleData {
  rng = random;
  const b = defaultBouille();
  const hairC = chance(0.85) ? rnd(9) : rnd(HAIR.length);
  b.face = part(rnd(COUNT.face), rnd(SKIN.length));
  b.hair = { ...part(rnd(COUNT.hair - 1) + 1, hairC), f: chance(0.5) };
  b.brows = { ...part(rnd(COUNT.brows), hairC), y: rnd(3) - 1 };
  b.eyes = { ...part(rnd(COUNT.eyes), rnd(EYE.length)), z: rnd(3) - 1, x: rnd(3) - 1 };
  b.nose = part(rnd(COUNT.nose));
  b.mouth = part(rnd(COUNT.mouth), rnd(LIP.length));
  const man = chance(0.3);
  b.beard = part(man ? rnd(COUNT.beard) : 0);
  b.must = part(man && chance(0.5) ? rnd(COUNT.must) : 0);
  b.glasses = part(chance(0.25) ? rnd(COUNT.glasses - 1) + 1 : 0, rnd(GLASS.length));
  b.mark = part(chance(0.35) ? rnd(COUNT.mark - 1) + 1 : 0);
  b.body = { h: rnd(5) - 2, w: rnd(5) - 2, c: rnd(CLOTH.length), p: rnd(PANTS.length) };
  rng = Math.random;
  return b;
}

const clamp = (v: unknown, lo: number, hi: number, d = 0) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

function cleanPart(p: Partial<Part> | undefined, count: number, colors: number, d: Part, removable = false): Part {
  const out: Part = {
    s: clamp(p?.s, removable ? -1 : 0, count - 1, d.s), c: clamp(p?.c, 0, Math.max(0, colors - 1), d.c),
    z: clamp(p?.z, -RANGE.z, RANGE.z), y: clamp(p?.y, -RANGE.y, RANGE.y), x: clamp(p?.x, -RANGE.x, RANGE.x), r: clamp(p?.r, -RANGE.r, RANGE.r),
  };
  if (typeof p?.k === 'string' && HEX.test(p.k)) out.k = p.k.toLowerCase();
  return out;
}

/**
 * Bouilles enregistrées avant les planches 3D (v1) : 20 styles d'yeux, 8 lunettes, 6 barbes, 6 moustaches.
 * Chaque ancien modèle prend le nouveau qui lui ressemble le plus.
 */
const FROM_V1: Partial<Record<Category, number[]>> = {
  eyes: [0, 1, 2, 9, 10, 3, 4, 8, 5, 11, 7, 2, 6, 6, 10, 9, 10, 6, 6, 10],
  glasses: [0, 1, 3, 11, 2, 7, 6, 5, 4],
  beard: [0, 1, 3, 6, 5, 5, 8],
  must: [0, 5, 4, 2, 3, 1, 2],
};
function migrateV1(o: Partial<BouilleData>): Partial<BouilleData> {
  const out = { ...o } as Record<string, unknown>;
  for (const [k, map] of Object.entries(FROM_V1)) {
    const p = out[k] as Partial<Part> | undefined;
    if (p && typeof p.s === 'number' && p.s >= 0 && p.s < map.length) out[k] = { ...p, s: map[Math.round(p.s)] };
  }
  return out as Partial<BouilleData>;
}

/** Lit une Bouille (venue du stockage ou du réseau) en corrigeant toute valeur invalide. */
export function parseBouille(raw: unknown): BouilleData | null {
  let o: Partial<BouilleData>;
  try {
    o = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Partial<BouilleData>;
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object') return null;
  if ((o as { v?: unknown }).v !== 2) o = migrateV1(o);
  const d = defaultBouille();
  const cats = Object.keys(COUNT) as (keyof typeof COUNT)[];
  const out = { ...d } as BouilleData;
  for (const k of cats) {
    const colors = (COLORS[k] ?? [''])
      .length;
    (out[k] as Part) = cleanPart(o[k] as Partial<Part>, COUNT[k], colors, d[k] as Part, REMOVABLE.has(k));
  }
  out.hair = { ...out.hair, f: !!(o.hair as { f?: boolean } | undefined)?.f };
  out.body = {
    h: clamp(o.body?.h, -4, 4), w: clamp(o.body?.w, -4, 4),
    c: clamp(o.body?.c, 0, CLOTH.length - 1, d.body.c), p: clamp(o.body?.p, 0, PANTS.length - 1),
  };
  if (typeof o.body?.ck === 'string' && HEX.test(o.body.ck)) out.body.ck = o.body.ck.toLowerCase();
  if (typeof o.body?.pk === 'string' && HEX.test(o.body.pk)) out.body.pk = o.body.pk.toLowerCase();
  for (const s of Object.values(PAINT_SHEETS)) {
    const v = (o as Record<string, unknown>)[s.key];
    if (isSafePaint(v)) (out as unknown as Record<string, string>)[s.key] = v;
  }
  return out;
}

export const stringifyBouille = (b: BouilleData) => JSON.stringify(b);

/** Taille maximale d'une Bouille partagée dans une salle (voir supabaseTransport.ts) */
export const PRESENCE_MAX = 32000;

/**
 * Bouille à partager dans une salle. Les peintures en ligne (adresses) passent toujours ; les peintures encore
 * locales (data URL, comptes invités) passent tant que le total reste sous PRESENCE_MAX, les plus lourdes partent en premier.
 */
export function presenceBouille(json: string | null | undefined = undefined): string | null {
  const b = parseBouille(json === undefined ? loadLocal() : json);
  if (!b) return null;
  const local = Object.values(PAINT_SHEETS)
    .map((s) => s.key as keyof BouilleData)
    .filter((k) => typeof b[k] === 'string' && (b[k] as string).startsWith('data:'))
    .sort((x, y) => (b[y] as string).length - (b[x] as string).length);
  for (const k of local) {
    if (stringifyBouille(b).length <= PRESENCE_MAX) break;
    delete b[k];
  }
  return stringifyBouille(b);
}
function loadLocal(): string | null {
  try {
    return (JSON.parse(localStorage.getItem('dt.settings') ?? '{}') as { bouille?: string }).bouille ?? null;
  } catch {
    return null;
  }
}
