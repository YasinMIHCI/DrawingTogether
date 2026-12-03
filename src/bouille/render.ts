import { hair2d } from './hair2d';
import { CLOTH, EYE, GLASS, FLAT_HEAD_BOX, HAIR, LIP, PAINT_BOX, SKIN, accentOf, accessoryOf, bareLegs, colorOf, proportions, shoeOf, traitScale, isSafePaint, pantsOf, shirtOf, type BouilleData, type Category, type Part } from './model';

/**
 * Dessin d'une Bouille en SVG (chaîne). Repère : tête centrée en (100, 100), crâne de 38 à 162 en x,
 * sommet à y = 26 ; le menton dépend de la forme du visage.
 */

export type View = 'bust' | 'full' | 'head';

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
  /** Avec featuresOnly : dessiner aussi les lunettes (la Bouille 3D v2 les porte peintes sur le visage) */
  withGlasses?: boolean;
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

/** Contour du blanc de l'œil (œil droit à l'écran, centré en 0, 0) et ligne de la paupière. */
const EYE_SHAPES: { white: string; lid: string; iris: number }[] = [
  { white: 'M-9 0A9 10.5 0 1 1 9 0A9 10.5 0 1 1 -9 0Z', lid: 'M-9 -1A9 10.5 0 0 1 9 -1', iris: 6.2 },
  { white: 'M-8 0A8 11.5 0 1 1 8 0A8 11.5 0 1 1 -8 0Z', lid: 'M-8 -1A8 11.5 0 0 1 8 -1', iris: 5.8 },
  { white: 'M-11 1Q-1 -11 11 -2Q1 9 -11 1Z', lid: 'M-11 1Q-1 -11 11 -2', iris: 5.6 },
  { white: 'M-10 -3Q0 -10 10 2Q0 9 -10 -3Z', lid: 'M-10 -3Q0 -10 10 2', iris: 5.4 },
  { white: 'M-10 2Q-2 -10 11 -5Q2 8 -10 2Z', lid: 'M-10 2Q-2 -10 11 -5', iris: 5.4 },
  { white: 'M-11 0Q0 -6.5 11 0Q0 5.5 -11 0Z', lid: 'M-11 0Q0 -6.5 11 0', iris: 4.6 },
  { white: 'M-11 0A11 12 0 1 1 11 0A11 12 0 1 1 -11 0Z', lid: 'M-11 -1A11 12 0 0 1 11 -1', iris: 7.4 },
  { white: 'M-10 -1L10 -1Q10 9 0 9Q-10 9 -10 -1Z', lid: 'M-11 -1L11 -1', iris: 5.6 },
  { white: '', lid: 'M-9 2Q0 -8 9 2', iris: 0 },
  { white: '', lid: '', iris: 0 },
  { white: 'M-10 0A10 11 0 1 1 10 0A10 11 0 1 1 -10 0Z', lid: 'M-10 -1A10 11 0 0 1 10 -1', iris: 7 },
  { white: 'M-10 -1Q0 -9 10 -1Q0 7 -10 -1Z', lid: 'M-10 -1Q0 -9 10 -1', iris: 5 },
  // 12 : grands yeux « anime » (haut, grand iris)
  { white: 'M-10 1A10 13.5 0 1 1 10 1A10 13.5 0 1 1 -10 1Z', lid: 'M-11 -3Q-6 -14 0 -13Q7 -13 11 -4', iris: 8.6 },
  // 13 : mi-clos (endormi)
  { white: 'M-10 0Q0 -2 10 0Q0 8 -10 0Z', lid: 'M-11 0Q0 -2.5 11 0', iris: 5 },
  // 14 : fermé, arc vers le bas
  { white: '', lid: 'M-9 -1Q0 5 9 -1', iris: 0 },
  // 15 : étoile (voir eye())
  { white: '', lid: '', iris: 0 },
];
/** Styles d'yeux : [forme, cils] */
const EYES: [number, boolean][] = [
  [0, false], [1, false], [2, false], [3, false], [4, false], [5, false], [6, false], [7, false], [8, false], [9, false],
  [10, false], [11, false], [0, true], [1, true], [2, true], [3, true], [4, true], [6, true], [10, true], [11, true],
  [12, true], [12, false], [13, false], [14, false], [15, false],
];

function eye(s: number, color: string, clip: string): string {
  const [shape, lashes] = EYES[s] ?? EYES[0];
  const e = EYE_SHAPES[shape];
  if (shape === 15) {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10 - Math.PI / 2;
      const r = i % 2 ? 4.2 : 10;
      d += `${i ? 'L' : 'M'}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
    }
    return `<path d="${d}Z" fill="${color}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><circle cx="-2" cy="-2.5" r="1.6" fill="#fff"/>`;
  }
  if (shape === 9) return `<ellipse cx="0" cy="0" rx="3.6" ry="4.8" fill="${INK}"/><circle cx="-1" cy="-1.8" r="1.2" fill="#fff"/><circle cx="1.3" cy="1.6" r=".55" fill="#fff"/>`;
  if (!e.white) return `<path d="${e.lid}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  // Yeux des planches de référence : iris en dégradé (plus sombre en haut), grande pupille, deux reflets
  const r = e.iris * 1.3;
  const f = (v: number) => v.toFixed(2);
  let out = `<clipPath id="${clip}"><path d="${e.white}"/></clipPath>` +
    `<linearGradient id="${clip}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(color, -0.45)}"/><stop offset=".55" stop-color="${color}"/><stop offset="1" stop-color="${shade(color, 0.28)}"/></linearGradient>` +
    `<path d="${e.white}" fill="#fff" stroke="${INK}" stroke-width="1.3"/>` +
    `<g clip-path="url(#${clip})"><circle cx="0" cy="1" r="${r}" fill="url(#${clip}g)" stroke="${shade(color, -0.55)}" stroke-width="${f(r * 0.12)}"/>` +
    `<circle cx="0" cy="1" r="${f(r * 0.52)}" fill="#1b1512"/>` +
    `<circle cx="${f(-r * 0.34)}" cy="${f(1 - r * 0.36)}" r="${f(r * 0.34)}" fill="#fff"/>` +
    `<circle cx="${f(r * 0.38)}" cy="${f(1 + r * 0.4)}" r="${f(r * 0.15)}" fill="#fff" fill-opacity=".9"/>` +
    `<path d="M-14 -14H14V-4Q0 -9 -14 -4Z" fill="#000" fill-opacity=".06"/></g>` +
    `<path d="${e.lid}" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>`;
  if (lashes) out += `<path d="M7 -6l5 -4M9.5 -2.5l5 -2" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`;
  return out;
}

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
    case 15: return open('M-5 -1Q-5 -7 0 -7Q5 -7 5 -1Q5 8 0 8Q-5 8 -5 -1Z', false, false);
    // 16 : sourire en coin
    case 16: return ln('M-7 1Q1 3 8 -4') + ln('M8 -4L9.5 -2', 2);
    // 17 : grand sourire, dents visibles
    case 17: return `<path d="M-12 -3Q0 -1 12 -3Q10 9 0 9Q-10 9 -12 -3Z" fill="#fff" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><path d="M-11 1.5Q0 3 11 1.5" stroke="#c9c9c9" stroke-width="1"/>`;
    // 18 : bouche de chat
    case 18: return ln('M-9 -2Q-4.5 4 0 -0.5Q4.5 4 9 -2', 2.2);
    // 19 : langue tirée
    case 19: return ln('M-9 -1Q0 4 9 -1') + `<path d="M-4 1.5Q-4 10 0 10Q4 10 4 1.5Z" fill="#e2607f" stroke="${INK}" stroke-width="1.4"/><path d="M0 2.5V8" stroke="#b03a58" stroke-width="1"/>`;
    default: return '';
  }
}

// ---------- Barbe, moustache ----------

function beard(s: number, color: string, face: string, chin: number, id: string): string {
  if (!s) return '';
  const clip = (y: number) => `<clipPath id="${id}b"><rect x="0" y="${y}" width="200" height="120"/></clipPath>`;
  const scaled = (k: number) => `<path d="${face}" transform="translate(100 100) scale(${k}) translate(-100 -100)"/>`;
  switch (s) {
    // Barbe de trois jours : fondue vers le haut (pas de bord net en travers du visage)
    case 1: return `<linearGradient id="${id}bg" gradientUnits="userSpaceOnUse" x1="0" y1="128" x2="0" y2="${chin}"><stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset=".45" stop-color="${color}" stop-opacity=".2"/><stop offset="1" stop-color="${color}" stop-opacity=".26"/></linearGradient>` +
      `${clip(124)}<g clip-path="url(#${id}b)" fill="url(#${id}bg)">${scaled(1)}</g>`;
    case 2: return `${clip(130)}<g clip-path="url(#${id}b)" fill="${color}">${scaled(1.07)}</g><ellipse cx="100" cy="149" rx="14" ry="7" fill="${color}" stroke="${shade(color, -0.3)}" stroke-width="1"/>`;
    case 3: return `<path d="M88 ${chin - 22}Q100 ${chin - 28} 112 ${chin - 22}L110 ${chin - 2}Q100 ${chin + 5} 90 ${chin - 2}Z" fill="${color}"/>`;
    case 4: return `${clip(118)}<g clip-path="url(#${id}b)" fill="none" stroke="${color}" stroke-width="7">${scaled(1.02)}</g>`;
    case 5: return `${clip(100)}<g clip-path="url(#${id}b)" fill="none" stroke="${color}" stroke-width="13" stroke-opacity=".95">${scaled(1.04)}</g>`;
    default: return `${clip(124)}<g clip-path="url(#${id}b)" fill="${color}" stroke="${shade(color, -0.3)}" stroke-width="1">${scaled(1.13)}</g>`;
  }
}

function mustache(s: number, color: string): string {
  const st = `fill="${color}" stroke="${shade(color, -0.3)}" stroke-width="1" stroke-linejoin="round"`;
  switch (s) {
    case 1: return `<path ${st} d="M0 -2Q-8 -5 -15 2Q-8 1 0 2Q8 1 15 2Q8 -5 0 -2Z"/>`;
    case 2: return `<path ${st} d="M0 -2Q-10 -6 -16 0Q-20 4 -22 -3Q-21 6 -14 4Q-6 2 0 2Q6 2 14 4Q21 6 22 -3Q20 4 16 0Q10 -6 0 -2Z"/>`;
    case 3: return `<path d="M-11 0Q0 -4 11 0" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/>`;
    case 4: return `<path ${st} d="M0 -4Q-12 -6 -16 4Q-10 8 -4 5Q0 3 4 5Q10 8 16 4Q12 -6 0 -4Z"/>`;
    case 5: return `<path ${st} d="M0 -2Q-6 -5 -12 -1Q-16 2 -15 -4Q-17 4 -11 3Q-5 2 0 2Q5 2 11 3Q17 4 15 -4Q16 2 12 -1Q6 -5 0 -2Z"/>`;
    case 6: return `<path ${st} d="M-6 -2H6V2H-6Z"/>`;
    default: return '';
  }
}

// ---------- Lunettes ----------

function glasses(s: number, color: string, dx: number): string {
  if (!s) return '';
  const st = `fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round"`;
  const pair = (one: string, fill = '') =>
    [-dx, dx].map((x) => `<g transform="translate(${x} 0)${x < 0 ? ' scale(-1 1)' : ''}">${fill}${one}</g>`).join('');
  const bridge = `<path d="M${-dx + 10} -2Q0 -6 ${dx - 10} -2" ${st}/>`;
  const lens = `fill="#bfe3ff" fill-opacity=".18"`;
  switch (s) {
    case 1: return pair(`<circle r="12" ${st}/>`, `<circle r="12" ${lens}/>`) + bridge;
    case 2: return pair(`<rect x="-13" y="-10" width="26" height="20" rx="4" ${st}/>`, `<rect x="-13" y="-10" width="26" height="20" rx="4" ${lens}/>`) + bridge;
    case 3: return pair(`<path d="M-13 -2H13Q13 10 0 10Q-13 10 -13 -2" ${st}/>`) + bridge;
    case 4: return pair(`<circle r="15" ${st}/>`, `<circle r="15" ${lens}/>`) + bridge;
    case 5: return pair(`<path d="M-13 -8H13Q14 10 0 10Q-14 10 -13 -8Z" fill="#20242a" fill-opacity=".88" stroke="${color}" stroke-width="2"/>`) + bridge;
    case 6: return pair(`<path d="M-12 -4Q-4 -10 15 -11Q14 8 0 9Q-12 9 -12 -4Z" ${st}/>`) + bridge;
    case 7: return pair(`<ellipse rx="13" ry="9" ${st}/>`, `<ellipse rx="13" ry="9" ${lens}/>`) + bridge;
    default: return pair(`<rect x="-13" y="-5" width="26" height="10" rx="2" ${st}/>`) + bridge;
  }
}

// ---------- Marques du visage ----------

function mark(p: Part, skin: string, eyeY: number, dx: number): string {
  // Couleur libre (p.k) si elle est choisie, sinon les couleurs habituelles
  const c = p.k ?? shade(skin, -0.32);
  const x = p.x * 3;
  const y = p.y * 3;
  switch (p.s) {
    case 1: return `<circle cx="${124 + x}" cy="${150 + y}" r="2.2" fill="${p.k ?? '#4a3228'}"/>`;
    case 2: {
      let dots = '';
      for (const [px, py] of [[-6, 0], [0, 3], [6, -1], [-3, 6], [4, 7]]) {
        dots += `<circle cx="${100 - 30 + px}" cy="${132 + py}" r="1.1"/><circle cx="${100 + 30 - px}" cy="${132 + py}" r="1.1"/>`;
      }
      return `<g fill="${c}" fill-opacity=".8">${dots}</g>`;
    }
    case 3: return `<g fill="${p.k ?? '#ff7b8a'}" fill-opacity=".38"><ellipse cx="${100 - 34}" cy="134" rx="10" ry="5.5"/><ellipse cx="${100 + 34}" cy="134" rx="10" ry="5.5"/></g>`;
    case 4: return `<path d="M${100 - 22} 132Q${100 - 30} 146 ${100 - 26} 158M${100 + 22} 132Q${100 + 30} 146 ${100 + 26} 158" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 5: return `<path d="M${100 - dx - 7} ${eyeY + 13}Q${100 - dx} ${eyeY + 17} ${100 - dx + 7} ${eyeY + 13}M${100 + dx - 7} ${eyeY + 13}Q${100 + dx} ${eyeY + 17} ${100 + dx + 7} ${eyeY + 13}" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`;
    case 6: return `<circle cx="${100 + dx + 9 + x}" cy="${eyeY + 13 + y}" r="1.6" fill="${p.k ?? '#4a3228'}"/>`;
    case 7: return `<path d="M${100 - 40} 124l-6 -3M${100 - 40} 128l-7 0M${100 + 40} 124l6 -3M${100 + 40} 128l7 0" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`;
    default: return '';
  }
}

// ---------- Corps ----------

/**
 * Motif de la tenue (b.body.o) dans la forme du haut `shape` (chemin SVG) : manches d'une autre couleur, costume,
 * rayures, salopette. `top` / `bottom` : haut et bas du haut ; `sleeves` : zones des manches (x0, x1) en buste.
 */
function outfit(b: BouilleData, id: string, shape: string, top: number, bottom: number, full: boolean): string {
  const o = b.body.o ?? 0;
  if (!o) return '';
  const acc = accentOf(b);
  const clip = `<clipPath id="${id}o"><path d="${shape}"/></clipPath>`;
  const inner = (() => {
    switch (o) {
      case 1: return full ? '' : `<rect x="-10" y="${top}" width="58" height="${bottom - top}" fill="${acc}"/><rect x="152" y="${top}" width="58" height="${bottom - top}" fill="${acc}"/>`;
      case 2: {
        const h = Math.min(44, bottom - top - 4);
        return `<path d="M84 ${top}L100 ${top + h}L116 ${top}Z" fill="#f6f6f4"/>` +
          `<path d="M96.5 ${top + 4}H103.5L105 ${top + 9}L102.5 ${top + h - 2}L100 ${top + h + 2}L97.5 ${top + h - 2}L95 ${top + 9}Z" fill="${acc}" stroke="${OUT}" stroke-width="0.8"/>` +
          `<path d="M84 ${top}L100 ${top + h}L116 ${top}" fill="none" stroke="${OUT}" stroke-width="1.2"/>`;
      }
      case 3: {
        let r = '';
        for (let y = top + 6; y < bottom; y += 12) r += `<rect x="-40" y="${y}" width="280" height="5.5" fill="${acc}"/>`;
        return r;
      }
      case 5: {
        // Sweat à capuche : cordons et poche ventrale
        const acc2 = shade(shirtOf(b), -0.18);
        return `<path d="M94 ${top + 4}V${top + 26}M106 ${top + 4}V${top + 26}" stroke="${acc}" stroke-width="2.4" stroke-linecap="round"/>` +
          `<circle cx="94" cy="${top + 27}" r="2.2" fill="${acc}"/><circle cx="106" cy="${top + 27}" r="2.2" fill="${acc}"/>` +
          (full ? `<path d="M76 ${bottom}L80 ${bottom - 20}Q100 ${bottom - 24} 120 ${bottom - 20}L124 ${bottom}Z" fill="${acc2}" stroke="${OUT}" stroke-width="1"/>` : '');
      }
      case 6: {
        // Manteau : boutonnage et revers
        let r = `<path d="M100 ${top + 6}V${bottom + 2}" stroke="${shade(shirtOf(b), -0.3)}" stroke-width="1.4"/>` +
          `<path d="M84 ${top}L94 ${top + 16}L100 ${top + 6}L106 ${top + 16}L116 ${top}" fill="${shade(shirtOf(b), -0.12)}" stroke="${OUT}" stroke-width="1"/>`;
        for (let y = top + 18; y < bottom - 4; y += 14) r += `<circle cx="104" cy="${y}" r="2.6" fill="${acc}" stroke="${OUT}" stroke-width="0.7"/>`;
        return r;
      }
      case 7: // Robe : ceinture
        return full ? `<rect x="40" y="${bottom - 9}" width="120" height="5" fill="${acc}"/>` : '';
      case 4: {
        const pants = pantsOf(b);
        const bib = top + (bottom - top) * 0.45;
        return `<rect x="80" y="${top}" width="6" height="${bottom - top}" fill="${pants}" stroke="${OUT}" stroke-width="0.8"/>` +
          `<rect x="114" y="${top}" width="6" height="${bottom - top}" fill="${pants}" stroke="${OUT}" stroke-width="0.8"/>` +
          `<rect x="78" y="${bib}" width="44" height="${bottom - bib + 2}" rx="3" fill="${pants}" stroke="${OUT}" stroke-width="1"/>`;
      }
      default: return '';
    }
  })();
  return inner ? `${clip}<g clip-path="url(#${id}o)">${inner}</g>` : '';
}

function body(b: BouilleData, view: View, skin: string, id: string): { svg: string; bottom: number } {
  const shirt = shirtOf(b);
  const sl = OUT;
  const neck = `<path d="M86 150V188H114V150Z" fill="${shade(skin, -0.12)}"/>`;
  if (view !== 'full') {
    const shape = 'M14 226C16 198 46 186 82 182Q100 196 118 182C154 186 184 198 186 226Z';
    const hoodB = b.body.o === 5 ? `<path d="M64 192Q58 162 100 160Q142 162 136 192Z" fill="${shade(shirt, -0.15)}" stroke="${OUT}" stroke-width="1.6"/>` : '';
    return {
      svg: hoodB + neck + `<path d="${shape}" fill="${shirt}"/>` + outfit(b, id, shape, 182, 226, false) +
        `<path d="${shape}" fill="none" stroke="${sl}" stroke-width="1.6"/>` +
        `<path d="M82 182Q100 200 118 182" fill="none" stroke="${sl}" stroke-width="2"/>` + accessory(b, 182, 226, 62, false),
      bottom: 226,
    };
  }
  const hf = 1 + b.body.h * 0.12;
  const bw = 1 + b.body.w * 0.1;
  const P = proportions(b);
  const top = 182;
  const tb = top + 54 * hf;
  const sw = 34 * bw;
  const ww = 31 * bw;
  const legL = 44 * hf * P.leg;
  const armL = 46 * hf * P.arm;
  const bare = bareLegs(b);
  const pants = bare ? skin : pantsOf(b);
  const pl = bare ? shade(skin, -0.25) : OUT;
  const arm = (side: 1 | -1) => {
    const x = 100 + side * (sw + 6);
    // Manches d'une autre couleur (tenue 1), ou rayées (tenue 3)
    const sleeve = b.body.o === 1 ? accentOf(b) : shirt;
    const stripes = b.body.o === 3 ? Array.from({ length: Math.ceil(armL / 12) }, (_, i) => `<rect x="${x - 7}" y="${top + 8 + i * 12}" width="14" height="5.5" fill="${accentOf(b)}"/>`).join('') : '';
    return `<g transform="rotate(${side * -8} ${x} ${top + 6})"><rect x="${x - 7}" y="${top + 2}" width="14" height="${armL}" rx="7" fill="${sleeve}"/>${stripes}<rect x="${x - 7}" y="${top + 2}" width="14" height="${armL}" rx="7" fill="none" stroke="${sl}" stroke-width="1.4"/>` +
      `<circle cx="${x}" cy="${top + 2 + armL}" r="7.5" fill="${skin}" stroke="${shade(skin, -0.25)}" stroke-width="1.2"/></g>`;
  };
  const leg = (side: 1 | -1) => {
    const x = 100 + side * ww * 0.5;
    const w = ww * 0.82;
    return `<rect x="${x - w / 2}" y="${tb - 6}" width="${w}" height="${legL}" rx="6" fill="${pants}" stroke="${pl}" stroke-width="1.4"/>` +
      `<ellipse cx="${x + side * 2}" cy="${tb - 6 + legL}" rx="${w / 2 + 3}" ry="6.5" fill="${shoeOf(b)}" stroke="${OUT}" stroke-width="1.4"/>`;
  };
  // Bas long par-dessus les jambes : manteau (couleur du haut), robe (évasée), jupe (couleur du bas)
  const o = b.body.o ?? 0;
  const skirt = (() => {
    if (o < 6) return '';
    const len = o === 6 ? legL * 0.62 : o === 7 ? legL * 0.52 : legL * 0.44;
    const flare = o === 6 ? 4 : 13;
    const col = o === 8 ? pantsOf(b) : shirt;
    const y0 = tb - 8;
    const d = `M${100 - ww - 1} ${y0}H${100 + ww + 1}L${100 + ww + flare} ${y0 + len}Q100 ${y0 + len + 4} ${100 - ww - flare} ${y0 + len}Z`;
    const slit = o === 6 ? `<path d="M100 ${y0}V${y0 + len + 2}" stroke="${shade(shirt, -0.3)}" stroke-width="1.4"/>` : '';
    const pleats = o === 8 ? [-0.5, 0, 0.5].map((f) => `<path d="M${100 + f * ww} ${y0 + 4}L${100 + f * (ww + flare + 4)} ${y0 + len}" stroke="${shade(col, -0.2)}" stroke-width="1.2"/>`).join('') : '';
    return `<path d="${d}" fill="${col}"/>${slit}${pleats}<path d="${d}" fill="none" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>`;
  })();
  // Capuche du sweat : posée derrière le cou
  const hood = o === 5 ? `<path d="M70 ${top + 6}Q66 ${top - 18} 100 ${top - 20}Q134 ${top - 18} 130 ${top + 6}Z" fill="${shade(shirt, -0.15)}" stroke="${OUT}" stroke-width="1.6"/>` : '';
  const torso = `M${100 - sw} ${top + 10}Q${100 - sw} ${top} ${100 - sw + 14} ${top}H${100 + sw - 14}Q${100 + sw} ${top} ${100 + sw} ${top + 10}L${100 + ww} ${tb}H${100 - ww}Z`;
  const svg = hood + neck + arm(-1) + arm(1) + leg(-1) + leg(1) +
    `<path d="${torso}" fill="${shirt}"/>` + outfit(b, id, torso, top, tb, true) +
    `<path d="${torso}" fill="none" stroke="${sl}" stroke-width="1.6" stroke-linejoin="round"/>` + skirt +
    `<path d="M84 182Q100 196 116 182" fill="none" stroke="${sl}" stroke-width="2"/>` + accessory(b, top, tb, sw, true);
  return { svg, bottom: tb - 6 + legL + 7 };
}

/** Accessoire (b.body.x) posé sur le haut : écharpe, collier, nœud papillon, cravate, bretelles du sac à dos. */
function accessory(b: BouilleData, top: number, bottom: number, sw: number, full: boolean): string {
  const x = b.body.x ?? 0;
  if (!x) return '';
  const c = accessoryOf(b);
  const dk = shade(c, -0.22);
  const st = `stroke="${OUT}" stroke-width="1.5" stroke-linejoin="round"`;
  switch (x) {
    case 1: // écharpe
      return `<path d="M78 ${top - 8}Q100 ${top + 2} 122 ${top - 8}L124 ${top + 4}Q100 ${top + 16} 76 ${top + 4}Z" fill="${c}" ${st}/>` +
        `<path d="M106 ${top + 6}L118 ${top + 6}L120 ${top + (full ? 40 : 30)}L106 ${top + (full ? 42 : 32)}Z" fill="${dk}" ${st}/>` +
        `<path d="M108 ${top + (full ? 36 : 26)}H119" stroke="${c}" stroke-width="2"/>`;
    case 2: // collier
      return `<path d="M84 ${top - 1}Q100 ${top + 22} 116 ${top - 1}" fill="none" stroke="${OUT}" stroke-width="3.2"/><path d="M84 ${top - 1}Q100 ${top + 22} 116 ${top - 1}" fill="none" stroke="${c}" stroke-width="1.8"/>` +
        `<path d="M100 ${top + 9}L106 ${top + 16}L100 ${top + 23}L94 ${top + 16}Z" fill="${c}" ${st}/>`;
    case 3: // nœud papillon
      return `<path d="M100 ${top + 4}L84 ${top - 4}V${top + 12}Z" fill="${c}" ${st}/><path d="M100 ${top + 4}L116 ${top - 4}V${top + 12}Z" fill="${c}" ${st}/>` +
        `<rect x="95.5" y="${top}" width="9" height="8" rx="2.5" fill="${dk}" ${st}/>`;
    case 4: { // cravate
      const end = Math.min(bottom - 6, top + 48);
      return `<path d="M95 ${top - 1}H105L103 ${top + 7}H97Z" fill="${dk}" ${st}/><path d="M97 ${top + 7}H103L107 ${end - 8}L100 ${end}L93 ${end - 8}Z" fill="${c}" ${st}/>`;
    }
    case 5: { // sac à dos : bretelles
      const strap = (sx: number) => `<path d="M${100 + sx * (sw - 12)} ${top - 1}Q${100 + sx * (sw - 6)} ${top + 18} ${100 + sx * (sw - 10)} ${top + (full ? 40 : 46)}" fill="none" stroke="${OUT}" stroke-width="8.5" stroke-linecap="round"/>` +
        `<path d="M${100 + sx * (sw - 12)} ${top - 1}Q${100 + sx * (sw - 6)} ${top + 18} ${100 + sx * (sw - 10)} ${top + (full ? 40 : 46)}" fill="none" stroke="${c}" stroke-width="5.5" stroke-linecap="round"/>`;
      return strap(-1) + strap(1);
    }
    default: return '';
  }
}

// ---------- Couvre-chefs ----------

/** Couvre-chef : `back` derrière la tête (capuche), `front` par-dessus la coiffure. */
function hatLayers(p: Part, color: string): { back: string; front: string } {
  if (!p.s) return { back: '', front: '' };
  const dark = shade(color, -0.25);
  const light = shade(color, 0.35);
  const st = `stroke="${OUT}" stroke-width="2.3" stroke-linejoin="round"`;
  const [sx, sy] = traitScale({ ...p, q: 0 });
  const tf = (svg: string) =>
    `<g transform="translate(100 ${70 + p.y * 2.5}) rotate(${p.r * 5}) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(-100 -70)">${svg}</g>`;
  switch (p.s) {
    case 1: // casquette
      return { back: '', front: tf(
        `<path d="M32 76C28 16 66 4 100 4C134 4 172 16 168 76Z" fill="${color}" ${st}/>` +
        `<path d="M100 4V72M60 12Q72 40 70 74M140 12Q128 40 130 74" fill="none" stroke="${dark}" stroke-width="1.6"/>` +
        `<circle cx="100" cy="5" r="5" fill="${dark}" ${st}/>` +
        `<path d="M36 72Q100 58 164 72Q156 92 100 92Q44 92 36 72Z" fill="${dark}" ${st}/>`) };
    case 2: // bonnet
      return { back: '', front: tf(
        `<path d="M30 80C26 22 64 2 100 2C136 2 174 22 170 80Z" fill="${color}" ${st}/>` +
        `<path d="M26 64Q100 52 174 64L174 88Q100 78 26 88Z" fill="${light}" ${st}/>` +
        `<path d="M44 64V86M62 60V82M80 58V80M100 58V80M120 58V80M138 60V82M156 64V86" stroke="${shade(light, -0.12)}" stroke-width="2"/>` +
        `<circle cx="100" cy="-2" r="14" fill="${light}" ${st}/>`) };
    case 3: // chapeau
      return { back: '', front: tf(
        `<ellipse cx="100" cy="70" rx="88" ry="13" fill="${dark}" ${st}/>` +
        `<path d="M50 70L58 8Q100 -4 142 8L150 70Q100 80 50 70Z" fill="${color}" ${st}/>` +
        `<path d="M52 56Q100 64 148 56L150 68Q100 76 50 68Z" fill="${dark}"/>`) };
    case 4: // serre-tête
      return { back: '', front: tf(
        `<path d="M34 96C30 32 66 12 100 12C134 12 170 32 166 96" fill="none" stroke="${OUT}" stroke-width="12" stroke-linecap="round"/>` +
        `<path d="M34 96C30 32 66 12 100 12C134 12 170 32 166 96" fill="none" stroke="${color}" stroke-width="7.5" stroke-linecap="round"/>`) };
    case 5: // nœud
      return { back: '', front: tf(
        `<g transform="translate(140 26) rotate(18)"><path d="M0 0L-26 -16Q-32 0 -26 16Z" fill="${color}" ${st}/><path d="M0 0L26 -16Q32 0 26 16Z" fill="${color}" ${st}/>` +
        `<path d="M-20 -8L-6 0L-20 8M20 -8L6 0L20 8" fill="none" stroke="${dark}" stroke-width="1.6"/><circle r="7" fill="${dark}" ${st}/></g>`) };
    case 6: // capuche
      return {
        back: tf(`<path d="M10 210L14 110C8 30 60 -8 100 -8C140 -8 192 30 186 110L190 210Z" fill="${dark}" ${st}/>`),
        front: tf(`<path d="M22 150C14 60 58 8 100 8C142 8 186 60 178 150" fill="none" stroke="${OUT}" stroke-width="16" stroke-linecap="round"/>` +
          `<path d="M22 150C14 60 58 8 100 8C142 8 186 60 178 150" fill="none" stroke="${color}" stroke-width="11" stroke-linecap="round"/>`),
      };
    default:
      return { back: '', front: '' };
  }
}

// ---------- Assemblage ----------

let counter = 0;

const VIEWBOX: Partial<Record<Category, string>> = {
  brows: '64 78 72 30', eyes: '62 96 76 32', nose: '84 114 32 30', mouth: '78 134 44 30', must: '74 128 52 26',
  glasses: '54 90 92 44', hat: '-8 -24 216 130', beard: '28 96 144 104', mark: '26 60 148 124', face: '22 14 156 176',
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
  const eyeY = 112 + b.eyes.y * 2.5;
  const eyeDx = 23 + b.eyes.x * 1.6;
  const browY = 92 + b.brows.y * 2.5;
  const browDx = 23 + b.brows.x * 1.6;
  const noseY = 131 + b.nose.y * 2.5;
  const mouthY = 150 + b.mouth.y * 2.5;
  const mustY = 141 + b.must.y * 2.5;
  const glassY = eyeY + b.glasses.y * 2;
  const k = (z: number) => 1 + z * 0.09;
  const tx = turn * 7;

  const pairOf = (inner: (side: 1 | -1) => string, dx: number, y: number, p: Part, r: number, zAdd = 0) => {
    const [sx, sy] = traitScale({ ...p, z: p.z + zAdd });
    return ([-1, 1] as const)
      .map((side) => `<g transform="translate(${100 + side * dx} ${y}) scale(${side * sx} ${sy}) rotate(${-r * 5})">${inner(side)}</g>`)
      .join('');
  };
  const sc = (p: Part) => traitScale(p).map((v) => v.toFixed(3)).join(' ');
  const hat = hatLayers(b.hat, colorOf(b.hat, CLOTH));

  const hair = hair2d(b.hair.s, hairC, skin, id);
  const flip = b.hair.f ? 'translate(200 0) scale(-1 1)' : '';
  const skinLine = OUT;
  const parts: string[] = [];
  const bod = body(b, view, skin, id);
  /** Position du corps dans `parts` : en pied, tout le reste (la tête) suit la taille de la tête */
  let bodyAt = -1;

  const fo = !!opt.featuresOnly;
  if (fo) {
    if (b.paint && isSafePaint(b.paint) && !opt.noPaint) {
      parts.push(
        `<clipPath id="${id}p"><path d="${face.d}"/></clipPath><image href="${b.paint}" x="${PAINT_BOX.x}" y="${PAINT_BOX.y}" width="${PAINT_BOX.s}" height="${PAINT_BOX.s}" ` +
          `preserveAspectRatio="none" clip-path="url(#${id}p)"/>`,
      );
    }
  } else {
    // Cheveux de derrière (longs, queues, chignons) : derrière le corps
    if (!only || only === 'hat') parts.push(hat.back);
    if (!only || only === 'hair') parts.push(`<g transform="translate(${-turn * 3} 0) ${flip}">${hair.back}</g>`);
    bodyAt = parts.length;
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
          `preserveAspectRatio="none" clip-path="url(#${id}p)"/>`,
      );
    }
  }
  const feats: string[] = [];
  if (show('mark') && only !== 'face') feats.push(mark(b.mark, skin, eyeY, eyeDx));
  if (show('beard') && only !== 'face') feats.push(beard(b.beard.s, b.beard.k ?? hairC, face.d, face.chin, id));
  if (show('eyes') && b.eyes.s >= 0) {
    feats.push(pairOf((side) => {
      if (opt.expr === 'wink' && side === 1) return `<path d="M-9 2Q0 -8 9 2" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
      const inner = eye(b.eyes.s, colorOf(b.eyes, EYE), `${id}e${side}`);
      return ex.eyeY === 1 && ex.eyeK === 1 ? inner : `<g transform="scale(${ex.eyeK} ${ex.eyeY * ex.eyeK})">${inner}</g>`;
    }, eyeDx, eyeY, b.eyes, b.eyes.r, 2.8));
  }
  if (show('brows') && b.brows.s >= 0) feats.push(pairOf(() => brow(b.brows.s, colorOf(b.brows, HAIR)), browDx, browY + ex.browY, b.brows, b.brows.r + ex.browR));
  if (show('nose') && b.nose.s >= 0) feats.push(`<g transform="translate(${100 + turn * 3} ${noseY}) scale(${sc(b.nose)})">${nose(b.nose.s, skin)}</g>`);
  if (show('mouth') && b.mouth.s >= 0) feats.push(`<g transform="translate(100 ${mouthY}) scale(${sc(b.mouth)}) rotate(${-b.mouth.r * 5})">${mouth(ex.mouth ?? b.mouth.s, colorOf(b.mouth, LIP))}</g>`);
  if (show('must')) feats.push(`<g transform="translate(100 ${mustY}) scale(${sc(b.must)})">${mustache(b.must.s, b.must.k ?? hairC)}</g>`);
  if (feats.length) parts.push(`<g transform="translate(${tx} 0)">${feats.join('')}</g>`);
  if (!fo && (!only || only === 'hair')) parts.push(`<g transform="translate(${turn * 3} 0) ${flip}">${hair.front}</g>`);
  if (!fo && (!only || only === 'hat')) parts.push(`<g transform="translate(${turn * 3} 0)">${hat.front}</g>`);
  if ((!fo || opt.withGlasses) && show('glasses')) parts.push(`<g transform="translate(${100 + tx} ${glassY}) scale(${sc(b.glasses)})">${glasses(b.glasses.s, colorOf(b.glasses, GLASS), eyeDx / traitScale(b.glasses)[0])}</g>`);

  // Calque plat du visage : posé par-dessus tout, il peut dépasser de la tête
  if (!fo && b.flatFace && isSafePaint(b.flatFace) && (!only || only === 'face')) {
    const f = FLAT_HEAD_BOX;
    parts.push(`<image href="${b.flatFace}" x="${f.x}" y="${f.y}" width="${f.s}" height="${f.s}" preserveAspectRatio="none"/>`);
  }
  const hk = view === 'full' && !fo ? proportions(b).head : 1;
  const out = hk === 1 ? parts : parts.map((p, i) => (i === bodyAt ? p : `<g transform="translate(100 178) scale(${hk}) translate(-100 -178)">${p}</g>`));
  const vtop = Math.min(-26, 178 - 204 * hk);
  let vb: string;
  if (fo) vb = '0 0 200 200';
  else if (opt.viewBox) vb = opt.viewBox;
  else if (only && VIEWBOX[only]) vb = VIEWBOX[only]!;
  else if (only === 'hair') vb = '-14 -24 228 248';
  // Cadrages assez larges pour les coiffures volumineuses (afro, chignons, couettes)
  else if (view === 'full' || only === 'body') vb = `${-34 + (vtop + 26) / 2} ${vtop} ${268 - (vtop + 26)} ${bod.bottom + 6 - vtop}`;
  else if (view === 'head') vb = '-2 -14 204 210';
  else vb = '-16 -22 232 248';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="100%" height="100%">${out.join('')}</svg>`;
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

/** Constantes de forme exportées pour la Bouille 3D : [demi-largeur des joues, demi-largeur de la mâchoire, y du menton, rondeur]. */
export const FACE_SHAPES = FACES;
/** Position des yeux (repère 2D) pour placer les lunettes en 3D. */
export function eyeLayout(b: BouilleData): { y: number; dx: number; glassY: number; glassK: number } {
  const y = 112 + b.eyes.y * 2.5;
  return { y, dx: 23 + b.eyes.x * 1.6, glassY: y + b.glasses.y * 2, glassK: 1 + b.glasses.z * 0.09 };
}

/** Coiffures (calotte avant, volume arrière) pour la Bouille 3D. */

/** Contour du visage (chemin SVG, repère 2D) d'une forme. */
export function faceOutline(shape: number): string {
  return facePath(shape).d;
}
