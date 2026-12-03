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
  /** Étirement : > 0 plus large, < 0 plus haut (en plus de la taille z) */
  q: number;
}

export interface BouilleData {
  v: 1;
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
  hat: Part; // couvre-chef : 0 aucun, 1 casquette, 2 bonnet, 3 chapeau, 4 serre-tête, 5 nœud, 6 capuche
  body: {
    h: number; w: number; c: number; p: number; ck?: string; pk?: string; o?: number; a?: number; ak?: string; // taille, carrure, haut, bas (+ couleurs libres), tenue et couleur secondaire
    /** Proportions (−3..3) : longueur des bras, des jambes, taille de la tête */
    al?: number; ll?: number; hs?: number;
    /** Chaussures : palette ou couleur libre */
    s?: number; sk?: string;
    /** Accessoire (voir ACCESSORIES) et sa couleur */
    x?: number; xc?: number; xk?: string;
  };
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

/** Finesse des peintures : 4 fois plus de pixels qu'à l'origine (les anciennes peintures sont agrandies au chargement). */
export const PAINT_SCALE = 4;
/** Les feuilles de peinture : champ de la Bouille, taille en pixels, nom du fichier en ligne. */
export const PAINT_SHEETS = {
  face: { key: 'paint', w: 512, h: 512, file: 'paint.png' },
  head: { key: 'paintHead', w: 512, h: 512, file: 'paint-head.png' },
  body: { key: 'paintBody', w: 512, h: 832, file: 'paint-body.png' },
  back: { key: 'paintBack', w: 512, h: 832, file: 'paint-back.png' },
  flatFace: { key: 'flatFace', w: 640, h: 640, file: 'flat-face.png' },
  flatHead: { key: 'flatHead', w: 640, h: 640, file: 'flat-head.png' },
  flatBody: { key: 'flatBody', w: 640, h: 832, file: 'flat-body.png' },
  flatBack: { key: 'flatBack', w: 640, h: 832, file: 'flat-back.png' },
} as const;
export type PaintSheet = keyof typeof PAINT_SHEETS;

/** Zone (repère de la Bouille) couverte par la peinture, et taille de l'image en pixels. */
export const PAINT_BOX = { x: 18, y: 22, s: 164 } as const;
export const PAINT_SIZE = 512;

/** N'accepte que des images PNG en data URL ou hébergées dans le stockage public des avatars (pas de guillemets possibles). */
export function isSafePaint(v: unknown): v is string {
  return typeof v === 'string' && v.length < 1_500_000 &&
    (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v) || /^https:\/\/[a-z0-9.-]+\/storage\/v1\/object\/public\/avatars\/[\w\-/.]+(\?v=\d+)?$/.test(v));
}

export type Category = 'face' | 'hair' | 'brows' | 'eyes' | 'nose' | 'mouth' | 'beard' | 'must' | 'glasses' | 'mark' | 'hat' | 'body';

export const SKIN = ['#ffe4cc', '#fcd5b0', '#f6c393', '#eaae7b', '#d69766', '#bb7c4c', '#9a643d', '#734a2d', '#ffdcd2', '#f3cba6'];
export const HAIR = ['#2b2523', '#4a2f23', '#6e4426', '#9a6a3c', '#d9b263', '#efe3c4', '#b0452a', '#d9772f', '#8f8f8f', '#f2f2f2', '#3c6fd1', '#e07aa8', '#4f9a4a', '#7c4ec4'];
export const EYE = ['#2a2420', '#6b4325', '#8a6a2e', '#3e8a4f', '#3b7fc4', '#7c8691', '#7a4fb8', '#b0383a'];
export const LIP = ['#d9776f', '#c75b5b', '#b04a5e', '#e39a8a', '#8d4a3d', '#e2607f'];
export const GLASS = ['#2b2b2b', '#7a4a2a', '#c23b3b', '#2f6fd0', '#3c9a3c', '#d4a12a', '#9a9aa2', '#e07aa8'];
export const CLOTH = ['#e2483d', '#f08a2c', '#f2c933', '#9bd33f', '#3c9a3c', '#2f6fd0', '#5cb8e6', '#ef8fb7', '#8a5ad0', '#8a5a3a', '#f4f4f4', '#3a3a3a'];
export const PANTS = ['#3b4a6b', '#2b2b2b', '#6b5a48', '#8b8f96', '#c8b08a', '#5a3d6b', '#4271b8'];

/** Parties qu'on peut retirer (tête vide) : s = -1. Les numéros existants ne changent pas. */
export const REMOVABLE = new Set<Category>(['brows', 'eyes', 'nose', 'mouth']);

const HEX = /^#[0-9a-f]{6}$/i;
/** Couleur d'une partie : la couleur libre si elle existe, sinon celle de la palette. */
export function colorOf(p: { c: number; k?: string }, palette: string[], fallback = 0): string {
  return p.k && HEX.test(p.k) ? p.k : (palette[p.c] ?? palette[fallback]);
}
/**
 * Tenues : 0 uni, 1 manches d'une autre couleur, 2 costume (chemise blanche et cravate), 3 rayures, 4 salopette,
 * 5 sweat à capuche, 6 manteau long, 7 robe, 8 jupe
 */
export const OUTFITS = 9;
/** Robe et jupe : jambes nues */
export const bareLegs = (b: BouilleData) => b.body.o === 7 || b.body.o === 8;
/** Accessoires : 0 aucun, 1 écharpe, 2 collier, 3 nœud papillon, 4 cravate, 5 sac à dos */
export const ACCESSORIES = 6;
export const SHOES = ['#8a5030', '#2b2b2b', '#f4f4f2', '#d83c34', '#2f6fd0', '#f2c933', '#8a5ad0', '#3c9a3c', '#ef8fb7'];
export const shoeOf = (b: BouilleData) => (b.body.sk && HEX.test(b.body.sk) ? b.body.sk : (SHOES[b.body.s ?? 0] ?? SHOES[0]));
export const accessoryOf = (b: BouilleData) => (b.body.xk && HEX.test(b.body.xk) ? b.body.xk : (CLOTH[b.body.xc ?? 0] ?? CLOTH[0]));
/** Facteurs des proportions : bras, jambes, tête */
export const proportions = (b: BouilleData) => ({ arm: 1 + (b.body.al ?? 0) * 0.1, leg: 1 + (b.body.ll ?? 0) * 0.12, head: 1 + (b.body.hs ?? 0) * 0.07 });
/** Couleur secondaire de la tenue (manches, cravate, rayures) */
export const accentOf = (b: BouilleData) => (b.body.ak && HEX.test(b.body.ak) ? b.body.ak : (CLOTH[b.body.a ?? 10] ?? CLOTH[10]));
export const shirtOf = (b: BouilleData) => (b.body.ck && HEX.test(b.body.ck) ? b.body.ck : (CLOTH[b.body.c] ?? CLOTH[0]));
export const pantsOf = (b: BouilleData) => (b.body.pk && HEX.test(b.body.pk) ? b.body.pk : (PANTS[b.body.p] ?? PANTS[0]));

/** Nombre de modèles par partie (le 0 vaut « aucun » pour les parties facultatives). */
export const COUNT: Record<Exclude<Category, 'body'>, number> = {
  face: 12, hair: 24, brows: 12, eyes: 25, nose: 10, mouth: 20, beard: 7, must: 7, glasses: 9, mark: 8, hat: 7,
};
export const COLORS: Partial<Record<Category, string[]>> = {
  face: SKIN, hair: HAIR, brows: HAIR, eyes: EYE, mouth: LIP, glasses: GLASS, hat: CLOTH, body: CLOTH,
};
/** Réglages proposés pour chaque partie. */
export type Adjust = 'z' | 'q' | 'y' | 'x' | 'r';
export const ADJUST: Record<Category, Adjust[]> = {
  face: [], hair: [], brows: ['z', 'q', 'y', 'x', 'r'], eyes: ['z', 'q', 'y', 'x', 'r'], nose: ['z', 'q', 'y'], mouth: ['z', 'q', 'y', 'r'],
  beard: [], must: ['z', 'q', 'y'], glasses: ['z', 'q', 'y'], mark: ['y', 'x'], hat: ['z', 'y', 'r'], body: [],
};
export const RANGE = { z: 5, q: 5, y: 6, x: 6, r: 4 } as const;
/** Échelles horizontale et verticale d'un trait (taille z, étirement q) */
export function traitScale(p: Part): [number, number] {
  const k = 1 + p.z * 0.09;
  const q = p.q ?? 0;
  return [k * (1 + q * 0.08), k * (1 - q * 0.07)];
}

const part = (s = 0, c = 0): Part => ({ s, c, z: 0, y: 0, x: 0, r: 0, q: 0 });

export function defaultBouille(): BouilleData {
  return {
    v: 1,
    face: part(2, 1), hair: { ...part(4, 1), f: false }, brows: part(1, 1), eyes: part(0, 0), nose: part(0),
    mouth: part(0, 0), beard: part(0), must: part(0), glasses: part(0), mark: part(0), hat: part(0, 0),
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
    q: clamp(p?.q, -RANGE.q, RANGE.q),
  };
  if (typeof p?.k === 'string' && HEX.test(p.k)) out.k = p.k.toLowerCase();
  return out;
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
  if (o.body?.o) out.body.o = clamp(o.body.o, 0, OUTFITS - 1);
  if (o.body?.a !== undefined) out.body.a = clamp(o.body.a, 0, CLOTH.length - 1);
  if (typeof o.body?.ak === 'string' && HEX.test(o.body.ak)) out.body.ak = o.body.ak.toLowerCase();
  if (typeof o.body?.pk === 'string' && HEX.test(o.body.pk)) out.body.pk = o.body.pk.toLowerCase();
  for (const k of ['al', 'll', 'hs'] as const) if (o.body?.[k]) out.body[k] = clamp(o.body[k], -3, 3);
  if (o.body?.s) out.body.s = clamp(o.body.s, 0, SHOES.length - 1);
  if (typeof o.body?.sk === 'string' && HEX.test(o.body.sk)) out.body.sk = o.body.sk.toLowerCase();
  if (o.body?.x) out.body.x = clamp(o.body.x, 0, ACCESSORIES - 1);
  if (o.body?.xc) out.body.xc = clamp(o.body.xc, 0, CLOTH.length - 1);
  if (typeof o.body?.xk === 'string' && HEX.test(o.body.xk)) out.body.xk = o.body.xk.toLowerCase();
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
