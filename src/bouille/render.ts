import { hair2d } from './hair2d';
import { eyeSvg, eyeUsesColor } from './eyes';
import { EYE, GLASS, FLAT_HEAD_BOX, HAIR, LIP, PAINT_BOX, SKIN, colorOf, isSafePaint, pantsOf, shirtOf, type BouilleData, type Category, type Part } from './model';

/**
 * Dessin d'une Bouille en SVG (chaîne). Repère : tête centrée en (100, 100), crâne de 38 à 162 en x,
 * sommet à y = 26 ; le menton dépend de la forme du visage.
 */

export type View = 'bust' | 'full' | 'head';

/** Parties dont le modèle 0 veut dire « aucun » */
const NONE_AT_0 = new Set<Category>(['beard', 'must', 'glasses', 'mark']);
/** La partie est-elle dessinée ? Sinon ses réglages n'ont pas d'effet (l'éditeur les cache). */
export function partShown(c: Category, s: number): boolean {
  return s >= 0 && !(NONE_AT_0.has(c) && s === 0);
}
/** Le modèle choisi utilise-t-il la couleur de la partie ? Bouches sans lèvres, yeux fermés : non. */
export function usesColor(c: Category, s: number): boolean {
  if (!partShown(c, s)) return false;
  if (c === 'mouth') return s === 8 || s === 11;
  if (c === 'eyes') return eyeUsesColor(s);
  return true;
}

export interface RenderOptions {
  view?: View;
  /** Rotation de la « caméra » (-1 à 1) : décale les traits pour un léger effet de volume. */
  turn?: number;
  /** N'afficher qu'une partie (vignettes du créateur). */
  only?: Category;
  /** Expression du visage */
  expr?: Expression;
  /** Cadrage personnalisé (x y largeur hauteur) */
  viewBox?: string;
  /** Ne pas afficher la peinture du visage (fond de l'éditeur de peinture) */
  noPaint?: boolean;
  /** Seulement les traits du visage, sur fond transparent, cadrés 0 0 200 200 (texture de la Bouille 3D) */
  featuresOnly?: boolean;
  /** Place des traits (texture du visage 3D : proportions des têtes sculptées) ; sans : proportions du dessin 2D */
  layout?: FeatureLayout;
}

/** Place et taille des traits du visage dans le repère 2D (200 × 200). */
export interface FeatureLayout {
  eyeY: number; eyeDx: number; eyeK: number;
  browY: number; browDx: number; browK: number;
  noseY: number; noseK: number;
  mouthY: number; mouthK: number;
  /** Les barbes, moustaches et lunettes sont des pièces 3D : pas dessinées */
  noHairParts?: boolean;
  /** Échelle (x, y) du repère 2D vers celui de la texture : pour les marques (taches, grains de beauté…) */
  frame?: [number, number];
}

export type Expression = 'neutral' | 'happy' | 'surprised' | 'sad' | 'angry' | 'wink';
export const EXPRESSIONS: Expression[] = ['neutral', 'happy', 'surprised', 'sad', 'angry', 'wink'];

/** Changements apportés par chaque expression : bouche imposée, sourcils (hauteur, rotation), yeux (échelle verticale). */
const EXPR: Record<Expression, { mouth?: number; browY: number; browR: number; eyeY: number; eyeK: number }> = {
  neutral: { browY: 0, browR: 0, eyeY: 1, eyeK: 1 },
  happy: { mouth: 3, browY: -2, browR: 0, eyeY: 0.8, eyeK: 1 },
  surprised: { mouth: 15, browY: -5, browR: 0, eyeY: 1.18, eyeK: 1.1 },
  sad: { mouth: 2, browY: 0, browR: -3, eyeY: 0.9, eyeK: 1 },
  angry: { mouth: 13, browY: 2, browR: 3, eyeY: 0.85, eyeK: 1 },
  wink: { mouth: 9, browY: -1, browR: 0, eyeY: 1, eyeK: 1 },
};

// ---------- Couleurs ----------

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** Assombrit (k < 0) ou éclaircit (k > 0) une couleur. */
export function shade(c: string, k: number): string {
  const [r, g, b] = hex(c).map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const INK = '#3a2a25';
/** Contour des planches : brun foncé */
const OUT = '#3b2620';
const MOUTH_IN = '#7a2a2a';

// ---------- Visage ----------

/** [demi-largeur des joues, demi-largeur de la mâchoire, y du menton, rondeur du menton] */
const FACES: [number, number, number, number][] = [
  [58, 34, 174, 0.75], [60, 40, 172, 1], [56, 30, 177, 0.8], [61, 46, 170, 0.3], [54, 30, 183, 0.6], [59, 18, 176, 0.2],
  [63, 44, 168, 0.9], [52, 26, 178, 0.5], [64, 50, 172, 1], [58, 36, 174, 0], [62, 42, 165, 1], [55, 22, 179, 0.1],
];

function facePath(s: number): { d: string; chin: number; cheek: number } {
  const [cw, jw, cy, round] = FACES[s] ?? FACES[0];
  const k = (1 - round) * 12;
  const d =
    `M100 26C136 26 162 50 162 92C162 106 ${101 + cw} 116 ${100 + cw} 128` +
    `C${99 + cw} ${128 + (cy - 128) * 0.55} ${100 + jw} ${cy - k} 100 ${cy}` +
    `C${100 - jw} ${cy - k} ${101 - cw} ${128 + (cy - 128) * 0.55} ${100 - cw} 128` +
    `C${99 - cw} 116 38 106 38 92C38 50 64 26 100 26Z`;
  return { d, chin: cy, cheek: cw };
}

// ---------- Cheveux : voir hair2d.ts ----------

// ---------- Yeux ----------

// Styles : voir eyes.ts (planche de référence des 12 yeux)

// ---------- Sourcils ----------

const BROWS: { d: string; w: number; fill?: boolean }[] = [
  { d: 'M-10 1Q0 -4 10 0', w: 2.4 },
  { d: 'M-10 1Q0 -4 10 0', w: 3.8 },
  { d: 'M-10 1Q0 -4 10 0', w: 5.6 },
  { d: 'M-10 3Q-2 -6 10 1', w: 3.6 },
  { d: 'M-10 3Q0 -1 10 -4', w: 4 },
  { d: 'M-10 -4Q0 -1 10 3', w: 3.6 },
  { d: 'M-5 0L5 0', w: 4.4 },
  { d: 'M-11 2L-8 -3L-4 0L0 -4L4 -1L8 -4L11 1Q0 -1 -11 2Z', w: 1.5, fill: true },
  { d: 'M-10 2Q0 -5 10 2', w: 4 },
  { d: 'M-10 0L10 0', w: 5.4 },
  { d: 'M-11 2Q-6 -5 11 -1Q-2 0 -11 6Z', w: 1, fill: true },
  { d: 'M-4 -2.5A4.5 3 0 1 1 -4 2.5A4.5 3 0 1 1 -4 -2.5Z', w: 0.5, fill: true },
];

function brow(s: number, color: string): string {
  const b = BROWS[s] ?? BROWS[0];
  return b.fill
    ? `<path d="${b.d}" fill="${color}" stroke="${color}" stroke-width="${b.w}" stroke-linejoin="round"/>`
    : `<path d="${b.d}" fill="none" stroke="${color}" stroke-width="${b.w}" stroke-linecap="round"/>`;
}

// ---------- Nez ----------

function nose(s: number, skin: string): string {
  const c = shade(skin, -0.38);
  const ln = (d: string, w = 2.2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  switch (s) {
    case 0: return ln('M-1 -8Q5 0 0 3');
    case 1: return `<ellipse cx="0" cy="0" rx="5.5" ry="3.8" fill="${c}" fill-opacity=".45"/>`;
    case 2: return `<ellipse cx="-3.2" cy="1" rx="1.6" ry="1.2" fill="${c}"/><ellipse cx="3.2" cy="1" rx="1.6" ry="1.2" fill="${c}"/>`;
    case 3: return ln('M-2 -11Q8 2 -2 4');
    case 4: return ln('M-7 1Q0 6 7 1', 2) + `<ellipse cx="-3" cy="0" rx="1.4" ry="1" fill="${c}"/><ellipse cx="3" cy="0" rx="1.4" ry="1" fill="${c}"/>`;
    case 5: return ln('M0 -10L5 3L-1 3');
    case 6: return `<circle cx="0" cy="0" r="6" fill="${shade(skin, -0.12)}"/><circle cx="-2" cy="-2" r="1.6" fill="#fff" fill-opacity=".6"/>`;
    case 7: return ln('M0 -10L0 3L-5 3', 2.6);
    case 8: return ln('M-3 1Q0 3 3 1', 2);
    // Retroussé : bout relevé, narine visible
    case 9: return ln('M-2 -9Q1 -2 5.5 -0.5Q4.5 3.5 -0.5 2.5') + `<ellipse cx="2" cy="0.6" rx="1.4" ry="1" fill="${c}"/>`;
    default: return '';
  }
}

// ---------- Bouche ----------

function mouth(s: number, lip: string): string {
  const ln = (d: string, w = 2.4) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const open = (d: string, teeth = true, tongue = true) =>
    `<path d="${d}" fill="${MOUTH_IN}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>` +
    (tongue ? `<ellipse cx="0" cy="8" rx="5" ry="3" fill="#e27a7a"/>` : '') +
    (teeth ? `<path d="M-8 -1.5H8L7 2H-7Z" fill="#fff"/>` : '');
  switch (s) {
    case 0: return ln('M-9 -1Q0 7 9 -1');
    case 1: return ln('M-8 0L8 0');
    case 2: return ln('M-9 3Q0 -4 9 3');
    case 3: return open('M-10 -2Q0 -2 10 -2Q8 12 0 12Q-8 12 -10 -2Z');
    case 4: return `<path d="M-11 -2Q0 -3 11 -2Q9 7 0 7Q-9 7 -11 -2Z" fill="#fff" stroke="${INK}" stroke-width="1.8"/><path d="M-10 1.5H10" stroke="#ccc" stroke-width="1"/>`;
    case 5: return `<ellipse cx="0" cy="1" rx="3.6" ry="4.6" fill="${MOUTH_IN}" stroke="${INK}" stroke-width="1.6"/>`;
    case 6: return ln('M-8 1Q2 3 9 -4');
    case 7: return ln('M-9 -2Q-4.5 4 0 -1Q4.5 4 9 -2');
    case 8: return `<path d="M-10 0Q-5 -5 0 -2Q5 -5 10 0Q5 1 0 1Q-5 1 -10 0Z" fill="${lip}"/><path d="M-10 0Q0 9 10 0Q0 2 -10 0Z" fill="${shade(lip, -0.1)}"/>`;
    case 9: return `<path d="M-2 2Q2 12 6 2Z" fill="#e27a7a" stroke="${INK}" stroke-width="1.4"/>` + ln('M-9 -1Q0 5 9 -1');
    case 10: return open('M-12 -3Q0 -3 12 -3Q11 15 0 15Q-11 15 -12 -3Z');
    case 11: return `<ellipse cx="0" cy="0" rx="5" ry="3.6" fill="${lip}" stroke="${shade(lip, -0.3)}" stroke-width="1.2"/><path d="M-4 0H4" stroke="${shade(lip, -0.35)}" stroke-width="1"/>`;
    case 12: return ln('M-9 0Q-4.5 -3 0 0Q4.5 3 9 0');
    case 13: return `<rect x="-10" y="-4" width="20" height="8" rx="3" fill="#fff" stroke="${INK}" stroke-width="1.8"/><path d="M-10 0H10M-5 -4V4M0 -4V4M5 -4V4" stroke="#bbb" stroke-width="1"/>`;
    case 14: return ln('M-5 0Q0 4 5 0', 2.2);
    default: return open('M-5 -1Q-5 -7 0 -7Q5 -7 5 -1Q5 8 0 8Q-5 8 -5 -1Z', false, false);
  }
}

// ---------- Barbe, moustache ----------
// D'après les pièces 3D (planches Meshy, voir v2.ts) : 1-2 barbes de trois jours, 3 barbe pleine, 4 bouc,
// 5 collier, 6 barbiche, 7 favoris, 8 grande barbe ; moustaches 1 à 5.

/**
 * Dessine des formes de poils comme une seule masse : contour autour de l'ensemble (traits d'abord, puis
 * les aplats par-dessus), puis les sillons plus sombres.
 */
function furry(shapes: string[], color: string, grooves = ''): string {
  const all = shapes.map((d) => `<path d="${d}" fill-rule="evenodd"/>`).join('');
  return `<g fill="${color}" stroke="${shade(color, -0.45)}" stroke-width="2.4" stroke-linejoin="round">${all}</g><g fill="${color}">${all}</g>` +
    (grooves ? `<path d="${grooves}" fill="none" stroke="${shade(color, -0.35)}" stroke-width="1.3" stroke-linecap="round"/>` : '');
}

/** Ouverture de la bouche dans une barbe (ellipse, à soustraire en evenodd) */
const mouthHole = (my: number, rx = 11, ry = 5.5) => `M${100 - rx} ${my}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;

/** Moustache intégrée aux barbes pleines */
const beardMust = (my: number, w = 16) =>
  `M100 ${my - 4}Q${100 - w * 0.55} ${my - 8} ${100 - w} ${my - 1}Q${100 - w - 2} ${my + 4} ${100 - w * 0.75} ${my + 3}Q${100 - w * 0.4} ${my + 2} 100 ${my + 1}` +
  `Q${100 + w * 0.4} ${my + 2} ${100 + w * 0.75} ${my + 3}Q${100 + w + 2} ${my + 4} ${100 + w} ${my - 1}Q${100 + w * 0.55} ${my - 8} 100 ${my - 4}Z`;

function beard(s: number, color: string, shape: number, face: string, my: number, id: string): string {
  if (s <= 0) return '';
  const [cw, jw, cy, round] = FACES[shape] ?? FACES[0];
  const L = 100 - cw, R = 100 + cw;
  const k = (1 - round) * 12;
  const mid = (t: number) => 128 + (cy - 128) * t;
  if (s === 1 || s === 2) {
    // Barbe de trois jours : petits points, fondus vers le haut, sans la bouche
    const top = s === 1 ? 120 : 132;
    const dots = s === 1
      ? '<circle cx="1.2" cy="1.4" r=".62"/><circle cx="3.8" cy="3.9" r=".62"/><circle cx="3.9" cy="1.1" r=".45"/><circle cx="1.4" cy="4.1" r=".45"/>'
      : '<circle cx="1.2" cy="1.4" r=".5"/><circle cx="3.8" cy="3.9" r=".5"/>';
    return `<pattern id="${id}st" width="5" height="5" patternUnits="userSpaceOnUse" fill="${shade(color, -0.1)}">${dots}</pattern>` +
      `<linearGradient id="${id}sg" gradientUnits="userSpaceOnUse" x1="0" y1="${top}" x2="0" y2="${top + 16}"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>` +
      `<mask id="${id}sm"><path d="${face}" fill="url(#${id}sg)"/><path d="${mouthHole(my, 9, 4.5)}" fill="#000"/></mask>` +
      `<g mask="url(#${id}sm)"><path d="${face}" fill="${color}" fill-opacity="${s === 1 ? 0.12 : 0.06}"/><rect x="30" y="100" width="140" height="100" fill="url(#${id}st)" opacity="${s === 1 ? 0.85 : 0.6}"/></g>`;
  }
  // Pourtour de la mâchoire, décalé de `out` vers l'extérieur et prolongé de `ext` sous le menton
  const jaw = (out: number, ext: number, top = 110) =>
    `M${L - out} ${top}L${L - out} 128C${L - out + 1} ${mid(0.62)} ${100 - jw - out * 2} ${cy + ext - k * 0.6} 100 ${cy + ext}` +
    `C${100 + jw + out * 2} ${cy + ext - k * 0.6} ${R + out - 1} ${mid(0.62)} ${R + out} 128L${R + out} ${top}`;
  switch (s) {
    case 3:
    case 8: {
      // Barbe pleine (8 : plus longue et plus large), moustache comprise, bouche dégagée
      const ext = s === 3 ? 14 : 30;
      const out = s === 3 ? 1.5 : 4;
      const body = `${jaw(out, ext)}L${R - 7} 110C${R - 7} 130 ${100 + 30} 137 ${100 + 15} ${my - 6}L${100 - 15} ${my - 6}C${100 - 30} 137 ${L + 7} 130 ${L + 7} 110Z` + mouthHole(my + 1);
      const lumps: string[] = [];
      const n = s === 3 ? 5 : 7;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1) - 0.5;
        const x = 100 + t * 2 * (jw + out * 2 + 4);
        const y = cy + ext - 3 - Math.abs(t) * (ext * 0.9 + k * 0.4) * 1.3;
        lumps.push(`M${x - 6.5} ${y}a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0Z`);
      }
      const g = `M${100 - 22} ${cy - 4}q5 6 3 13M${100 + 22} ${cy - 4}q-5 6 -3 13M100 ${my + 10}v${ext - 2}M${L + 9} 134q3 9 9 13M${R - 9} 134q-3 9 -9 13` +
        (s === 8 ? `M${100 - 12} ${cy + 6}q2 10 -2 18M${100 + 12} ${cy + 6}q-2 10 2 18` : '');
      return furry([body, ...lumps], color, g) + furry([beardMust(my - 5, s === 3 ? 16 : 18)], color, `M100 ${my - 8}v4`);
    }
    case 4:
      // Bouc : moustache reliée au menton autour de la bouche
      return furry([
        `M${100 - 9} ${my - 9}Q100 ${my - 11} ${100 + 9} ${my - 9}Q${100 + 19} ${my - 9} ${100 + 18} ${my + 1}L${100 + 15} ${cy - 5}Q${100 + 11} ${cy + 5} 100 ${cy + 5}Q${100 - 11} ${cy + 5} ${100 - 15} ${cy - 5}L${100 - 18} ${my + 1}Q${100 - 19} ${my - 9} ${100 - 9} ${my - 9}Z` + mouthHole(my + 1, 11, 5),
      ], color, `M100 ${my + 9}v${Math.max(4, cy - my - 10)}M${100 - 9} ${cy - 3}q3 4 3 7M${100 + 9} ${cy - 3}q-3 4 -3 7`);
    case 5: {
      // Collier : bande le long de la mâchoire, d'une oreille à l'autre, plus épaisse au menton
      const inner = `L${R - 5} 110L${R - 5} 128C${R - 6} ${mid(0.55)} ${100 + jw - 3} ${cy - 7 - k * 0.6} 100 ${cy - 8}C${100 - jw + 3} ${cy - 7 - k * 0.6} ${L + 6} ${mid(0.55)} ${L + 5} 128L${L + 5} 110Z`;
      return furry([jaw(1, 4) + inner], color, `M${100 - 10} ${cy - 3}q2 4 1 7M${100 + 10} ${cy - 3}q-2 4 -1 7`);
    }
    case 6:
      // Barbiche : sous la lèvre jusqu'au menton, en pointe
      return furry([`M${100 - 10} ${my + 8}Q100 ${my + 5} ${100 + 10} ${my + 8}Q${100 + 13} ${cy - 1} 100 ${cy + 9}Q${100 - 13} ${cy - 1} ${100 - 10} ${my + 8}Z`], color, `M100 ${my + 11}v${cy - my - 6}`);
    default:
      // Favoris : bandes sur les joues, devant les oreilles
      return furry([
        `M${L - 1} 106L${L - 1} 130Q${L + 1} 146 ${L + 8} 151Q${L + 7} 136 ${L + 8} 106Z`,
        `M${R + 1} 106L${R + 1} 130Q${R - 1} 146 ${R - 8} 151Q${R - 7} 136 ${R - 8} 106Z`,
      ], color, `M${L + 3} 116q1 12 3 22M${R - 3} 116q-1 12 -3 22`);
  }
}

/** Moustaches (centrées en 0, sous le nez) */
const MUSTACHES: string[] = [
  '',
  // 1. Pointes relevées
  'M0 -3Q-7 -7 -13 -2Q-16 1 -19 -2.5Q-18.5 3.5 -12 3.5Q-6 3 0 1.5Q6 3 12 3.5Q18.5 3.5 19 -2.5Q16 1 13 -2Q7 -7 0 -3Z',
  // 2. Petite, en chevron
  'M0 -3.5Q-6 -6.5 -11.5 1Q-6 0.5 0 1Q6 0.5 11.5 1Q6 -6.5 0 -3.5Z',
  // 3. Morse : épaisse, tombante
  'M0 -6Q-12 -9 -18 -2Q-21 6 -18 15Q-15 7 -9 5Q-4 4 0 3Q4 4 9 5Q15 7 18 15Q21 6 18 -2Q12 -9 0 -6Z',
  // 4. Guidon : longues pointes enroulées
  'M0 -3Q-8 -6.5 -15 -1Q-19 2 -23 -0.5Q-26.5 -3.5 -24 -7.5Q-21.5 -9.5 -20 -7Q-22.5 -5 -20.5 -3Q-17.5 0.5 -14 2.5Q-7 4.5 0 1.5Q7 4.5 14 2.5Q17.5 0.5 20.5 -3Q22.5 -5 20 -7Q21.5 -9.5 24 -7.5Q26.5 -3.5 23 -0.5Q19 2 15 -1Q8 -6.5 0 -3Z',
  // 5. Fine, bouts frisés
  'M0 -2Q-6 -5 -11 -1.5Q-14 0.5 -16.5 -2.5Q-16 2.2 -11 2.2Q-5 2 0 1Q5 2 11 2.2Q16 2.2 16.5 -2.5Q14 0.5 11 -1.5Q6 -5 0 -2Z',
];

function mustache(s: number, color: string): string {
  const d = MUSTACHES[s];
  if (!d) return '';
  return `<path d="${d}" fill="${color}" stroke="${shade(color, -0.45)}" stroke-width="1.1" stroke-linejoin="round"/>` +
    `<path d="M0 -2.5V0.5" stroke="${shade(color, -0.35)}" stroke-width="1" stroke-linecap="round"/>`;
}

// ---------- Lunettes ----------
// D'après les pièces 3D : 1 rondes, 2 grandes arrondies, 3 rectangulaires, 4 carrées épaisses, 5 pantos,
// 6 papillon, 7 aviateur, 8 rondes noires, 9 cœurs, 10 étoiles, 11 demi-cerclées, 12 masque.

const rrect = (x0: number, y0: number, x1: number, y1: number, r: number) =>
  `M${x0 + r} ${y0}H${x1 - r}Q${x1} ${y0} ${x1} ${y0 + r}V${y1 - r}Q${x1} ${y1} ${x1 - r} ${y1}H${x0 + r}Q${x0} ${y1} ${x0} ${y1 - r}V${y0 + r}Q${x0} ${y0} ${x0 + r} ${y0}Z`;
const circlePath = (r: number) => `M${-r} 0A${r} ${r} 0 1 1 ${r} 0A${r} ${r} 0 1 1 ${-r} 0Z`;
function starPath(r: number, ri: number): string {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const q = i % 2 ? ri : r;
    d += `${i ? 'L' : 'M'}${(Math.cos(a) * q).toFixed(1)} ${(Math.sin(a) * q + 1).toFixed(1)}`;
  }
  return d + 'Z';
}

/** Verre (côté extérieur vers +x), demi-largeur, épaisseur de la monture, teinte et opacité des verres */
const GLASSES: { lens: string; w: number; sw: number; tint?: string; a?: number; top?: string }[] = [
  { lens: '', w: 0, sw: 0 },
  { lens: circlePath(12.5), w: 12.5, sw: 2.2 },
  { lens: rrect(-15, -11, 15, 12, 7), w: 15, sw: 3.4 },
  { lens: 'M-15 -9H15L14 6Q13 9.5 9 9.5H-10Q-14 9.5 -14.5 6Z', w: 15, sw: 3 },
  { lens: rrect(-13, -12, 13, 12, 3), w: 13, sw: 4 },
  { lens: 'M-13 -4Q-12 -11 0 -11Q12 -11 13 -4Q14 10 0 11Q-14 10 -13 -4Z', w: 13.5, sw: 2.4 },
  { lens: 'M-12 -6Q-4 -11 10 -10Q15 -10 19 -14Q18 -2 13 6Q8 11 0 11Q-11 10 -12 -6Z', w: 17, sw: 3 },
  { lens: 'M-12 -9Q0 -11 15 -9Q16 3 10 10Q4 14 -3 11Q-13 6 -12 -9Z', w: 15, sw: 2, tint: '#2b2522', a: 0.88, top: 'bar' },
  { lens: circlePath(13), w: 13, sw: 2.4, tint: '#2b2522', a: 0.88 },
  { lens: 'M0 11C-6 6 -15 0 -15 -6C-15 -11 -10 -13 -6.5 -12C-3.5 -11 -1.5 -8.5 0 -6.5C1.5 -8.5 3.5 -11 6.5 -12C10 -13 15 -11 15 -6C15 0 6 6 0 11Z', w: 15, sw: 2.6, tint: '#5a3a3a', a: 0.75 },
  { lens: starPath(15.5, 7.2), w: 14, sw: 2.6, tint: '#9a9aa4', a: 0.5 },
  { lens: 'M-14 -7Q0 -10 14 -7Q14 8 0 10Q-14 8 -14 -7Z', w: 14.5, sw: 1.1, top: 'brow' },
  { lens: '', w: 0, sw: 3, tint: '#8ea0b8', a: 0.45 },
];

function glasses(s: number, color: string, dx: number, edge: number): string {
  const g = GLASSES[s];
  if (!s || !g) return '';
  const st = (w: number) => `fill="none" stroke="${color}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const tint = g.tint ?? '#dfeaf2';
  const alpha = g.a ?? 0.22;
  const glint = (w: number) => `<path d="M${-w * 0.55} ${-w * 0.25}L${-w * 0.25} ${-w * 0.55}" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-opacity=".75"/>`;
  if (s === 12) {
    // Masque : un seul verre sur les deux yeux, sangle jusqu'aux tempes
    const W = dx + 16;
    const d = `M${-W} -10Q0 -15 ${W} -10Q${W + 3} 0 ${W - 1} 10Q${dx} 15 7 9Q0 5 -7 9Q${-dx} 15 ${-W + 1} 10Q${-W - 3} 0 ${-W} -10Z`;
    return `<path d="M${-edge} -3H${edge}" ${st(5)}/>` +
      `<path d="${d}" fill="${tint}" fill-opacity="${alpha}"/><path d="${d}" ${st(g.sw)}/>` +
      `<path d="M${-W + 6} -6Q${-dx} -10 ${-dx + 8} -9" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-opacity=".7"/>`;
  }
  const one = `<path d="${g.lens}" fill="${tint}" fill-opacity="${alpha}"/>` + glint(g.w) +
    (g.top === 'brow' ? `<path d="${g.lens}" ${st(g.sw)}/><path d="M-14.5 -6Q0 -11.5 14.5 -6" ${st(4.4)}/>` : `<path d="${g.lens}" ${st(g.sw)}/>`);
  const pair = [-dx, dx].map((x) => `<g transform="translate(${x} 0)${x < 0 ? ' scale(-1 1)' : ''}">${one}</g>`).join('');
  const bridge = `<path d="M${-dx + g.w - 1} -2Q0 -6 ${dx - g.w + 1} -2" ${st(Math.max(1.8, g.sw * 0.85))}/>` +
    (g.top === 'bar' ? `<path d="M${-dx + 6} -10H${dx - 6}" ${st(1.8)}/>` : '');
  const temples = edge > dx + g.w + 1 ? `<path d="M${dx + g.w - 0.5} -4L${edge} -6M${-dx - g.w + 0.5} -4L${-edge} -6" ${st(Math.max(1.8, g.sw * 0.8))}/>` : '';
  return temples + pair + bridge;
}

// ---------- Marques du visage ----------

/**
 * Marque du visage. Réglages : `y` hauteur ; `x` position (grain de beauté seul) ou écart (marques des deux côtés).
 * `eyeY`, `dx` : centre et écart des yeux ; `eo`, `ex` : bas de l'œil et son bord extérieur (suivent la taille des yeux).
 */
function mark(p: Part, skin: string, eyeY: number, dx: number, eo = 14, ex = 9): string {
  const c = shade(skin, -0.32);
  // Pas d'un cran : assez pour bouger la marque, sans la faire sortir du visage aux extrêmes
  const single = p.s === 1 || p.s === 6;
  const x = p.x * (single ? 1.5 : 1.4);
  const y = p.y * (single ? 1.5 : 2);
  // Marques des deux côtés : côté gauche à −1, côté droit à +1, écartées de `x`
  const both = (f: (side: 1 | -1, cx: number) => string, cx: number) => f(-1, 100 - cx - x) + f(1, 100 + cx + x);
  switch (p.s) {
    case 1: return `<circle cx="${124 + x}" cy="${150 + y}" r="2.2" fill="#4a3228"/>`;
    case 2: {
      let dots = '';
      for (const [px, py] of [[-6, 0], [0, 3], [6, -1], [-3, 6], [4, 7]]) dots += both((side, cx) => `<circle cx="${cx - side * px}" cy="${132 + y + py}" r="1.1"/>`, 30);
      return `<g fill="${c}" fill-opacity=".8">${dots}</g>`;
    }
    case 3: return `<g fill="#ff7b8a" fill-opacity=".38">${both((_, cx) => `<ellipse cx="${cx}" cy="${134 + y}" rx="10" ry="5.5"/>`, 34)}</g>`;
    case 4: return `<path d="${both((side, cx) => `M${cx} ${132 + y}Q${cx + side * 8} ${146 + y} ${cx + side * 4} ${158 + y}`, 22)}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 5: {
      const yy = eyeY + eo + y;
      return `<path d="${both((_, cx) => `M${cx - 7} ${yy}Q${cx} ${yy + 4} ${cx + 7} ${yy}`, dx)}" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`;
    }
    case 6: return `<circle cx="${100 + dx + ex + x}" cy="${eyeY + eo + y}" r="1.6" fill="#4a3228"/>`;
    case 7: return `<path d="${both((side, cx) => `M${cx} ${124 + y}l${side * 6} -3M${cx} ${128 + y}l${side * 7} 0`, 40)}" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`;
    default: return '';
  }
}

// ---------- Corps ----------

function body(b: BouilleData, view: View, skin: string): { svg: string; bottom: number } {
  const shirt = shirtOf(b);
  const sl = OUT;
  const neck = `<path d="M86 150V188H114V150Z" fill="${shade(skin, -0.12)}"/>`;
  // T-shirt uni, comme sur les planches
  const pattern = '';
  if (view !== 'full') {
    return {
      svg: neck + `<path d="M14 226C16 198 46 186 82 182Q100 196 118 182C154 186 184 198 186 226Z" fill="${shirt}" stroke="${sl}" stroke-width="1.6"/>` +
        `<path d="M82 182Q100 200 118 182" fill="none" stroke="${sl}" stroke-width="2"/>` + pattern,
      bottom: 226,
    };
  }
  const hf = 1 + b.body.h * 0.12;
  const bw = 1 + b.body.w * 0.1;
  const top = 182;
  const tb = top + 54 * hf;
  const sw = 34 * bw;
  const ww = 31 * bw;
  const legL = 44 * hf;
  const pants = pantsOf(b);
  const pl = OUT;
  const arm = (side: 1 | -1) => {
    const x = 100 + side * (sw + 6);
    return `<g transform="rotate(${side * -8} ${x} ${top + 6})"><rect x="${x - 7}" y="${top + 2}" width="14" height="${46 * hf}" rx="7" fill="${shirt}" stroke="${sl}" stroke-width="1.4"/>` +
      `<circle cx="${x}" cy="${top + 2 + 46 * hf}" r="7.5" fill="${skin}" stroke="${shade(skin, -0.25)}" stroke-width="1.2"/></g>`;
  };
  const leg = (side: 1 | -1) => {
    const x = 100 + side * ww * 0.5;
    const w = ww * 0.82;
    return `<rect x="${x - w / 2}" y="${tb - 6}" width="${w}" height="${legL}" rx="6" fill="${pants}" stroke="${pl}" stroke-width="1.4"/>` +
      `<ellipse cx="${x + side * 2}" cy="${tb - 6 + legL}" rx="${w / 2 + 3}" ry="6.5" fill="#7a4528" stroke="${OUT}" stroke-width="1.4"/>`;
  };
  const svg = neck + arm(-1) + arm(1) + leg(-1) + leg(1) +
    `<path d="M${100 - sw} ${top + 10}Q${100 - sw} ${top} ${100 - sw + 14} ${top}H${100 + sw - 14}Q${100 + sw} ${top} ${100 + sw} ${top + 10}L${100 + ww} ${tb}H${100 - ww}Z" fill="${shirt}" stroke="${sl}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<path d="M84 182Q100 196 116 182" fill="none" stroke="${sl}" stroke-width="2"/>` +
    `<g transform="translate(0 ${(tb - top - 54) / 2})">${pattern}</g>`;
  return { svg, bottom: tb - 6 + legL + 7 };
}

// ---------- Assemblage ----------

let counter = 0;

const VIEWBOX: Partial<Record<Category, string>> = {
  brows: '64 78 72 30', eyes: '62 96 76 32', nose: '84 114 32 30', mouth: '78 134 44 30', must: '68 124 64 34',
  glasses: '34 88 132 48', beard: '24 96 152 124', mark: '26 60 148 124', face: '22 14 156 176',
};

export function renderBouille(b: BouilleData, opt: RenderOptions = {}): string {
  const id = `bq${++counter}`;
  const view = opt.view ?? 'bust';
  const turn = Math.max(-1, Math.min(1, opt.turn ?? 0));
  const only = opt.only;
  const skin = colorOf(b.face, SKIN);
  const hairC = colorOf(b.hair, HAIR);
  const face = facePath(b.face.s);
  const show = (c: Category) => !only || only === c;
  const ex = EXPR[opt.expr ?? 'neutral'] ?? EXPR.neutral;

  // Positions (en crans → pixels)
  const L = opt.layout;
  const eyeY = (L?.eyeY ?? 112) + b.eyes.y * 2.5 * (L?.eyeK ?? 1);
  const eyeDx = (L?.eyeDx ?? 23) + b.eyes.x * 1.6 * (L?.eyeK ?? 1);
  const browY = (L?.browY ?? 92) + b.brows.y * 2.5 * (L?.browK ?? 1);
  const browDx = (L?.browDx ?? 23) + b.brows.x * 1.6 * (L?.browK ?? 1);
  const noseY = (L?.noseY ?? 131) + b.nose.y * 2.5 * (L?.noseK ?? 1);
  const mouthY = (L?.mouthY ?? 150) + b.mouth.y * 2.5 * (L?.mouthK ?? 1);
  const mustY = 141 + b.must.y * 2.5;
  const glassY = eyeY + b.glasses.y * 2;
  const k = (z: number) => 1 + z * 0.09;
  const tx = turn * 7;

  const pairOf = (inner: (side: 1 | -1) => string, dx: number, y: number, z: number, r: number, base = 1) =>
    ([-1, 1] as const)
      .map((side) => `<g transform="translate(${100 + side * dx} ${y}) scale(${side * k(z) * base} ${k(z) * base}) rotate(${-r * 5})">${inner(side)}</g>`)
      .join('');

  const hair = hair2d(b.hair.s, hairC, skin, id);
  const flip = b.hair.f ? 'translate(200 0) scale(-1 1)' : '';
  const skinLine = OUT;
  const parts: string[] = [];
  const bod = body(b, view, skin);

  const fo = !!opt.featuresOnly;
  if (fo) {
    if (b.paint && isSafePaint(b.paint) && !opt.noPaint) {
      parts.push(
        `<clipPath id="${id}p"><path d="${face.d}"/></clipPath><image href="${b.paint}" x="${PAINT_BOX.x}" y="${PAINT_BOX.y}" width="${PAINT_BOX.s}" height="${PAINT_BOX.s}" ` +
          `preserveAspectRatio="none" clip-path="url(#${id}p)" style="image-rendering:pixelated"/>`,
      );
    }
  } else {
    // Cheveux de derrière (longs, queues, chignons) : derrière le corps
    if (!only || only === 'hair') parts.push(`<g transform="translate(${-turn * 3} 0) ${flip}">${hair.back}</g>`);
    if (!only || only === 'body') parts.push(`<g transform="translate(${-turn * 2} 0)">${bod.svg}</g>`);
  }
  if (!fo && (!only || only === 'hair' || only === 'face' || only === 'beard' || only === 'mark')) {
    // Oreilles, visage
    const ear = (side: 1 | -1) =>
      `<g transform="translate(${100 + side * (FACES[b.face.s]?.[0] ?? 58) + side * 4 - turn * 4} 114)"><ellipse rx="9" ry="13.5" fill="${skin}" stroke="${skinLine}" stroke-width="2.2"/>` +
      `<path d="M${side * 1} -6Q${side * 5} 0 ${side * 1} 6" fill="none" stroke="${shade(skin, -0.3)}" stroke-width="1.8" stroke-linecap="round"/></g>`;
    parts.push(ear(-1) + ear(1));
    // La peinture du visage couvre aussi les oreilles
    const earX = (FACES[b.face.s]?.[0] ?? 58) + 4;
    const earClip = ([-1, 1] as const).map((sd) => `<ellipse cx="${100 + sd * earX - turn * 4}" cy="114" rx="9" ry="13.5"/>`).join('');
    parts.push(
      `<radialGradient id="${id}s" cx="50%" cy="38%" r="70%"><stop offset=".6" stop-color="${skin}"/><stop offset="1" stop-color="${shade(skin, -0.09)}"/></radialGradient>` +
        `<path d="${face.d}" fill="url(#${id}s)" stroke="${skinLine}" stroke-width="2.3"/>` +
        // Ombre de la frange sur le front (découpée au visage)
        (hair.shadow && (!only || only === 'hair' || only === 'face') ? `<clipPath id="${id}hc"><path d="${face.d}"/></clipPath><g clip-path="url(#${id}hc)"><g transform="translate(${turn * 3} 0) ${flip}">${hair.shadow}</g></g>` : ''),
    );
    if (b.paint && isSafePaint(b.paint) && !opt.noPaint && (!only || only === 'face')) {
      parts.push(
        `<clipPath id="${id}p"><path d="${face.d}"/>${earClip}</clipPath><image href="${b.paint}" x="${PAINT_BOX.x}" y="${PAINT_BOX.y}" width="${PAINT_BOX.s}" height="${PAINT_BOX.s}" ` +
          `preserveAspectRatio="none" clip-path="url(#${id}p)" style="image-rendering:pixelated"/>`,
      );
    }
  }
  const feats: string[] = [];
  const hairParts = !L?.noHairParts;
  if (show('mark') && only !== 'face') {
    // Marques : dessinées dans le repère 2D, ramenées dans celui de la texture 3D
    const [fx, fy] = L?.frame ?? [1, 1];
    // Bas de l'œil (demi-hauteur du blanc), à la taille où l'œil est dessiné : cernes et grain près de l'œil juste dessous
    const er = 10.5 * (L?.eyeK ?? 1.25) * k(b.eyes.z);
    const m = mark(b.mark, skin, 100 + (eyeY - 100) / fy, eyeDx / fx, (er + 1) / fy, (er * 0.7) / fx);
    feats.push(L?.frame ? `<g transform="translate(100 100) scale(${fx} ${fy}) translate(-100 -100)">${m}</g>` : m);
  }
  if (show('beard') && only !== 'face' && hairParts) feats.push(beard(b.beard.s, b.beard.k ?? hairC, b.face.s, face.d, mouthY, id));
  if (show('eyes') && b.eyes.s >= 0) {
    feats.push(pairOf((side) => {
      if (opt.expr === 'wink' && side === 1) return `<path d="M-9 2Q0 -8 9 2" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
      const inner = eyeSvg(b.eyes.s, colorOf(b.eyes, EYE), `${id}e${side}`);
      return ex.eyeY === 1 && ex.eyeK === 1 ? inner : `<g transform="scale(${ex.eyeK} ${ex.eyeY * ex.eyeK})">${inner}</g>`;
    }, eyeDx, eyeY, b.eyes.z, b.eyes.r, L?.eyeK ?? 1.25));
  }
  if (show('brows') && b.brows.s >= 0) feats.push(pairOf(() => brow(b.brows.s, colorOf(b.brows, HAIR)), browDx, browY + ex.browY * (L?.browK ?? 1), b.brows.z, b.brows.r + ex.browR, L?.browK ?? 1));
  if (show('nose') && b.nose.s >= 0 && !L) feats.push(`<g transform="translate(${100 + turn * 3} ${noseY}) scale(${k(b.nose.z)})">${nose(b.nose.s, skin)}</g>`);
  if (show('mouth') && b.mouth.s >= 0) feats.push(`<g transform="translate(100 ${mouthY}) scale(${k(b.mouth.z) * (L?.mouthK ?? 1)})">${mouth(ex.mouth ?? b.mouth.s, colorOf(b.mouth, LIP))}</g>`);
  if (show('must') && hairParts) feats.push(`<g transform="translate(100 ${mustY}) scale(${k(b.must.z)})">${mustache(b.must.s, b.must.k ?? hairC)}</g>`);
  if (feats.length) parts.push(`<g transform="translate(${tx} 0)">${feats.join('')}</g>`);
  if (!fo && (!only || only === 'hair')) parts.push(`<g transform="translate(${turn * 3} 0) ${flip}">${hair.front}</g>`);
  if (!fo && show('glasses')) {
    // Branches jusqu'au bord du visage (demi-largeur au niveau des yeux)
    const cw = FACES[b.face.s]?.[0] ?? 58;
    const edge = 62 + (cw - 62) * Math.min(1, Math.max(0, (glassY - 92) / 36));
    parts.push(`<g transform="translate(${100 + tx} ${glassY}) scale(${k(b.glasses.z)})">${glasses(b.glasses.s, colorOf(b.glasses, GLASS), eyeDx / k(b.glasses.z), edge / k(b.glasses.z))}</g>`);
  }

  // Calque plat du visage : posé par-dessus tout, il peut dépasser de la tête
  if (!fo && b.flatFace && isSafePaint(b.flatFace) && (!only || only === 'face')) {
    const f = FLAT_HEAD_BOX;
    parts.push(`<image href="${b.flatFace}" x="${f.x}" y="${f.y}" width="${f.s}" height="${f.s}" preserveAspectRatio="none" style="image-rendering:pixelated"/>`);
  }
  let vb: string;
  if (fo) vb = '0 0 200 200';
  else if (opt.viewBox) vb = opt.viewBox;
  else if (only && VIEWBOX[only]) vb = VIEWBOX[only]!;
  else if (only === 'hair') vb = '-14 -24 228 248';
  // Cadrages assez larges pour les coiffures volumineuses (afro, chignons, couettes)
  else if (view === 'full' || only === 'body') vb = `-34 -26 268 ${bod.bottom + 32}`;
  else if (view === 'head') vb = '-2 -14 204 210';
  else vb = '-16 -22 232 248';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="100%" height="100%">${parts.join('')}</svg>`;
}

/** Image PNG (fond transparent ou coloré) d'une Bouille, pour l'avatar du compte. */
export async function bouillePng(b: BouilleData, size = 256, background: string | null = null, view: View = 'bust', expr: Expression = 'neutral'): Promise<Blob> {
  // Une image SVG ouverte comme <img> ne charge rien d'extérieur : la peinture doit être intégrée
  for (const k of ['paint', 'flatFace'] as const) {
    const v = b[k];
    if (v?.startsWith('https:')) b = { ...b, [k]: await toDataUrl(v).catch(() => undefined) };
  }
  const svg = renderBouille(b, { view, expr }).replace('width="100%" height="100%"', `width="${size}" height="${size}"`);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, size, size);
    }
    ctx.drawImage(img, 0, 0, size, size);
    return await new Promise((res, rej) => c.toBlob((x) => (x ? res(x) : rej(new Error('png'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Télécharge une image et la renvoie en data URL. */
export async function toDataUrl(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob();
  return await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}
