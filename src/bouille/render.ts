import { hat2d, hatBox } from './hats';
import { fur2d, hair2d, hairBox } from './hair2d';
import { eyeSvg, eyeUsesColor } from './eyes';
import { NOSES, NOSE_BALL } from './noses';
import { INK as OUT, mix, shade, shadowTone } from './couleurs';
import { SHEET_Y, UNIT, faceOutline, layoutOf, type FaceOutline, type FeatureLayout } from './tetes';
import { EYE, GLASS, HAT, FLAT_HEAD_BOX, HAIR, LIP, PAINT_BOX, SKIN, colorOf, isSafePaint, pantsOf, shirtOf, type BouilleData, type Category, type Part } from './model';

export { shade } from './couleurs';

/**
 * Dessin d'une Bouille en SVG (chaîne) : la même Bouille que la 3D (v2.ts), vue de face. Repère : tête centrée en
 * (100, 100), 62 unités par demi-largeur de crâne ; formes de tête et traits (tetes.ts), coiffures et barbes
 * (hair2d.ts) viennent des mêmes modèles ; le corps suit les cotes du corps 3D (tools/bouille/corps.py).
 */

export type View = 'bust' | 'full' | 'head';

/** Parties dont le modèle 0 veut dire « aucun » */
const NONE_AT_0 = new Set<Category>(['beard', 'must', 'glasses', 'mark', 'hat']);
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
  /** Cadre sans l'accessoire de tête, qui dépasse au-dessus (place : la Bouille garde sa taille) */
  tight?: boolean;
  /** Étire le dessin pour remplir son cadre (fond des feuilles de peinture, qui ne sont pas à l'échelle) */
  stretch?: boolean;
  /** Ne pas afficher la peinture du visage (fond de l'éditeur de peinture) */
  noPaint?: boolean;
  /** Seulement les traits du visage, sur fond transparent, cadrés 0 0 200 200 (texture de la Bouille 3D) */
  featuresOnly?: boolean;
  /** Place des traits (texture du visage 3D, qui a sa propre échelle) ; sans : celle du dessin 2D */
  layout?: FeatureLayout;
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

const INK = '#3a2a25';
const MOUTH_IN = '#7a2a2a';

/** Feuille de peinture de la tête (repère 200 × 200 d'origine) → dessin 2D : même x, hauteur ramenée à l'échelle */
const sheetY = (y: number) => 100 + (y - 100) * SHEET_Y;
/** Cadre d'une feuille de la tête dans le dessin 2D */
export const sheetBox = (b: { x: number; y: number; s: number }) => ({ x: b.x, y: sheetY(b.y), w: b.s, h: b.s * SHEET_Y });
const sheetImage = (src: string, b: { x: number; y: number; s: number }, clip = '') => {
  const r = sheetBox(b);
  return `<image href="${src}" x="${r.x}" y="${r.y.toFixed(1)}" width="${r.w}" height="${r.h.toFixed(1)}" preserveAspectRatio="none"${clip} style="image-rendering:pixelated"/>`;
};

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

/** Nez `s` : la boule de la 3D vue de face (mêmes déformations), un peu plus rose que la peau. */
function nose(s: number, skin: string): string {
  const n = NOSES[s];
  if (!n) return '';
  const c = mix(skin, '#f58a6a', 0.35);
  const w = NOSE_BALL[0] * UNIT * n.k[0];
  const h = NOSE_BALL[1] * UNIT * n.k[1];
  const y = -(n.dy ?? 0) * UNIT;
  // Bout : tombant, retroussé, ou en pointe
  const tip = y - (n.up ?? 0) * 0.075 * UNIT * 0.6;
  const pw = w * (n.point ? 0.62 : 0.8);
  return `<ellipse cx="0" cy="${y.toFixed(1)}" rx="${w.toFixed(1)}" ry="${h.toFixed(1)}" fill="${c}"/>` +
    `<path d="M${(-w * 0.92).toFixed(1)} ${(tip + h * 0.25).toFixed(1)}Q0 ${(tip + h * 1.7).toFixed(1)} ${(w * 0.92).toFixed(1)} ${(tip + h * 0.25).toFixed(1)}Q0 ${(tip + h * 0.75).toFixed(1)} ${(-w * 0.92).toFixed(1)} ${(tip + h * 0.25).toFixed(1)}Z" fill="${shade(mix(skin, '#c4523a', 0.45), -0.12)}"/>` +
    `<ellipse cx="${(-pw * 0.32).toFixed(1)}" cy="${(tip - h * 0.32).toFixed(1)}" rx="${(pw * 0.34).toFixed(1)}" ry="${(Math.min(h, w) * 0.26).toFixed(1)}" fill="#fff" fill-opacity=".55"/>`;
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

// ---------- Barbe de trois jours ----------
// Les barbes et moustaches en relief sont dans hair2d.ts.

/** Barbe de trois jours : petits points sur la mâchoire, fondus vers le haut, sans la bouche. */
function stubble(s: number, color: string, face: string, my: number, id: string): string {
  const top = s === 1 ? 112 : 126;
  // Points semés au hasard (toujours les mêmes), pas en grille
  const N = s === 1 ? 26 : 15;
  let dots = '';
for (let i = 0; i < N; i++) {
    const r = (k: number) => Math.abs(Math.sin((i + 1) * k) * 43758.5453) % 1;
    dots += `<circle cx="${(r(12.9898) * 16).toFixed(1)}" cy="${(r(78.233) * 16).toFixed(1)}" r="${i % 3 ? 0.62 : 0.48}"/>`;
  }
  return `<pattern id="${id}st" width="16" height="16" patternUnits="userSpaceOnUse" fill="${shade(color, -0.1)}">${dots}</pattern>` +
    `<linearGradient id="${id}sg" gradientUnits="userSpaceOnUse" x1="0" y1="${top}" x2="0" y2="${top + 18}"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>` +
    `<mask id="${id}sm"><path d="${face}" fill="url(#${id}sg)"/><ellipse cx="100" cy="${my}" rx="14" ry="6" fill="#000"/></mask>` +
    `<g mask="url(#${id}sm)"><path d="${face}" fill="${color}" fill-opacity="${s === 1 ? 0.1 : 0.05}"/><rect x="30" y="96" width="140" height="100" fill="url(#${id}st)" opacity="${s === 1 ? 0.7 : 0.55}"/></g>`;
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
  const st = (w: number) => `fill="none" stroke="${color}" stroke-width="${(w * 1.15).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"`;
  const tint = g.tint ?? '#dfeaf2';
  const alpha = g.a ?? 0.22;
  const glint = (w: number) => `<path d="M${-w * 0.55} ${-w * 0.25}L${-w * 0.25} ${-w * 0.55}" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-opacity=".75"/>`;
  if (s === 12) {
    // Masque : un seul verre sur les deux yeux, sangle jusqu'aux tempes
    const W = dx + 16;
    const d = `M${-W} -10Q0 -15 ${W} -10Q${W + 3} 0 ${W - 1} 10Q${dx} 15 7 9Q0 5 -7 9Q${-dx} 15 ${-W + 1} 10Q${-W - 3} 0 ${-W} -10Z`;
    return `<path d="M${-edge} -3H${-W}M${W} -3H${edge}" ${st(5)}/>` +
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

/** Épaules et bas du cou, comme en 3D (v2.ts, bodyShape) : la Grandeur allonge sous les épaules, la Carrure élargit. */
const SHOULDER = 100 + 1.1 * UNIT;

/**
 * Pull, jean et baskets. Les membres sont des groupes à part (classes bl-bras, bl-jambe, tournés autour de l'épaule
 * et de la hanche) : la marche les anime en CSS (BouilleWalk).
 */
function body(b: BouilleData, skin: string, id: string): { svg: string; bottom: number } {
  const shirt = shirtOf(b), pants = pantsOf(b);
  const shirtS = shadowTone(shirt, 'cloth'), pantsS = shadowTone(pants, 'cloth'), skinS = shadowTone(skin, 'skin');
  const shoe = '#a5603e', white = '#fbf7ef', whiteS = shadowTone(white, 'white');
  const hf = 1 + b.body.h * 0.12, bw = 1 + b.body.w * 0.1;
  const n = (v: number) => v.toFixed(1);
  const st = (w = 2.2) => `stroke="${OUT}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const X = (v: number) => 100 + v * bw;
  const Y = (v: number) => (v > SHOULDER ? SHOULDER + (v - SHOULDER) * hf : v);

  const hem = Y(224);
  const hip = Y(216);
  // Jambes : 30 du haut à la cheville
  const legW = 11 * (1 + (bw - 1) * 0.6);
  const ankle = hip + 30 * hf;
  const ground = ankle + 14;
  const leg = (side: 1 | -1) => {
    const x = 100 + side * 13.4 * bw;
    const L = n(x - legW), R = n(x + legW);
    const f = x + side * 1.2;
    return `<g class="bl-jambe ${side < 0 ? 'bl-g' : 'bl-d'}" style="transform-origin:${n(x)}px ${n(hip)}px">` +
      // Basket : semelle, dessus, bout blanc, lacets
      `<path d="M${n(f - 10.6)} ${n(ground - 4)}Q${n(f - 11)} ${n(ankle - 1)} ${n(f)} ${n(ankle - 3)}Q${n(f + 11)} ${n(ankle - 1)} ${n(f + 10.6)} ${n(ground - 4)}Z" fill="${shoe}" ${st()}/>` +
      `<path d="M${n(f - 9.6)} ${n(ground - 3)}Q${n(f - 9)} ${n(ground - 9.4)} ${n(f)} ${n(ground - 9.6)}Q${n(f + 9)} ${n(ground - 9.4)} ${n(f + 9.6)} ${n(ground - 3)}Z" fill="${white}"/>` +
      `<path d="M${n(f - 11.4)} ${n(ground - 4.4)}H${n(f + 11.4)}V${n(ground - 2.4)}Q${n(f + 11.4)} ${n(ground)} ${n(f + 9)} ${n(ground)}H${n(f - 9)}Q${n(f - 11.4)} ${n(ground)} ${n(f - 11.4)} ${n(ground - 2.4)}Z" fill="${white}" ${st(1.9)}/>` +
      `<path d="M${n(f - 4)} ${n(ankle + 2.2)}H${n(f + 4)}M${n(f - 4.6)} ${n(ankle + 4.4)}H${n(f + 4.6)}" stroke="${whiteS}" stroke-width="1.3" stroke-linecap="round"/>` +
      `<path d="M${L} ${n(hip - 4)}L${L} ${n(ankle)}Q${n(x)} ${n(ankle + 2.4)} ${R} ${n(ankle)}L${R} ${n(hip - 4)}Z" fill="${pants}" ${st()}/>` +
      `<path d="M${n(x + legW * 0.28)} ${n(hip - 4)}L${n(x + legW * 0.42)} ${n(ankle + 0.4)}L${n(x + legW - 1)} ${n(ankle - 0.8)}V${n(hip - 4)}ZM${n(x - legW + 1)} ${n(hip - 3)}H${n(x + legW - 1)}V${n(hem + 3.4)}Q${n(x)} ${n(hem + 6)} ${n(x - legW + 1)} ${n(hem + 3.4)}Z" fill="${pantsS}"/>` +
      // Revers
      `<path d="M${n(x - legW - 0.6)} ${n(ankle - 4.4)}Q${n(x)} ${n(ankle - 2)} ${n(x + legW + 0.6)} ${n(ankle - 4.4)}V${n(ankle + 0.4)}Q${n(x)} ${n(ankle + 2.8)} ${n(x - legW - 0.6)} ${n(ankle + 0.4)}Z" fill="${pants}" ${st(1.7)}/></g>`;
  };

  // Bras : dessiné à la verticale depuis l'épaule, puis écarté du corps
  const kp = 1 + (bw - 1) * 0.5;
  const len = 34.5 * hf;
  const arm = (side: 1 | -1) => {
    const x = X(side * 20.5);
    const w = 9.4 * kp;
    const wr = len, hw = 6.9;
    const t = -side; // vers le corps
    return `<g class="bl-bras ${side < 0 ? 'bl-g' : 'bl-d'}" style="transform-origin:${n(x)}px ${SHOULDER}px"><g transform="translate(${n(x)} ${SHOULDER}) rotate(${side * -27})">` +
      // Main : paume, doigts repliés, pouce vers le corps
      `<path d="M${-hw + 1.4} ${n(wr)}C${-hw - 1} ${n(wr + 7)} ${-hw - 0.6} ${n(wr + 16)} 0 ${n(wr + 16.4)}C${hw + 0.6} ${n(wr + 16)} ${hw + 1} ${n(wr + 7)} ${hw - 1.4} ${n(wr)}Z" fill="${skin}" ${st()}/>` +
      `<path d="M${-t * (hw - 0.4)} ${n(wr + 5)}Q${-t * hw} ${n(wr + 14)} ${-t * 1} ${n(wr + 15.2)}Q${-t * 3.6} ${n(wr + 12)} ${-t * 3} ${n(wr + 4)}Z" fill="${skinS}"/>` +
      `<path d="M${t * 5.4} ${n(wr + 3)}C${t * 10.4} ${n(wr + 5.4)} ${t * 10.6} ${n(wr + 11.6)} ${t * 7.2} ${n(wr + 12)}C${t * 4.8} ${n(wr + 12)} ${t * 5} ${n(wr + 9.6)} ${t * 3.2} ${n(wr + 8.4)}" fill="${skin}" ${st(1.9)}/>` +
      // Manche et poignet
      `<path d="M${n(-w)} 0C${n(-w - 0.4)} ${n(len * 0.4)} ${n(-w - 0.2)} ${n(len * 0.7)} ${n(-w + 0.4)} ${n(len - 3)}H${n(w - 0.4)}C${n(w + 0.2)} ${n(len * 0.7)} ${n(w + 0.4)} ${n(len * 0.4)} ${n(w)} 0A${n(w)} ${n(w)} 0 0 0 ${n(-w)} 0Z" fill="${shirt}" ${st()}/>` +
      `<path d="M${n(side * w - side)} ${n(4)}V${n(len - 3.4)}H${n(side * w * 0.2)}Q${n(side * w * 0.55)} ${n(len * 0.45)} ${n(side * w - side)} 4Z" fill="${shirtS}"/>` +
      `<path d="M${n(-w * 0.94)} ${n(len - 4)}Q0 ${n(len - 2.4)} ${n(w * 0.94)} ${n(len - 4)}L${n(w * 0.9)} ${n(len + 1.4)}Q0 ${n(len + 3.4)} ${n(-w * 0.9)} ${n(len + 1.4)}Z" fill="${shirt}" ${st(1.8)}/></g></g>`;
  };

  // Pull : épaules rondes, bas resserré par le bord-côte
  const sh = 25 * bw, be = 27.4 * bw;
  const torso = `M100 157C${n(100 + sh * 0.55)} 157 ${n(100 + sh)} 160 ${n(100 + sh)} 172C${n(100 + sh)} ${n(Y(186))} ${n(100 + be)} ${n(Y(200))} ${n(100 + be)} ${n(hem - 7)}L${n(100 + be - 0.6)} ${n(hem - 1.6)}` +
    `Q100 ${n(hem + 3.4)} ${n(100 - be + 0.6)} ${n(hem - 1.6)}L${n(100 - be)} ${n(hem - 7)}C${n(100 - be)} ${n(Y(200))} ${n(100 - sh)} ${n(Y(186))} ${n(100 - sh)} 172C${n(100 - sh)} 160 ${n(100 - sh * 0.55)} 157 100 157Z`;
  const cover = (side: 1 | -1) => `<ellipse cx="${n(X(side * 18.6))}" cy="${n(SHOULDER + 1)}" rx="${n(7.6 * kp)}" ry="7.6" fill="${shirt}"/>`;
  const svg =
    leg(-1) + leg(1) + arm(-1) + arm(1) +
    `<rect x="89" y="140" width="22" height="24" fill="${skinS}"/>` +
    `<clipPath id="${id}t"><path d="${torso}"/></clipPath><path d="${torso}" fill="${shirt}" ${st()}/>${cover(-1)}${cover(1)}` +
    // Ombre de la tête sur le pull, flanc à l'ombre
    `<g clip-path="url(#${id}t)" fill="${shirtS}"><ellipse cx="106" cy="160" rx="${n(sh * 1.25)}" ry="23"/><path d="M${n(100 + be + 2)} 160V${n(hem + 6)}H${n(100 + be * 0.62)}Q${n(100 + be * 0.8)} ${n(Y(196))} ${n(100 + sh * 0.72)} 172Z"/></g>` +
    `<path d="M${n(100 - be)} ${n(hem - 7)}Q100 ${n(hem - 2)} ${n(100 + be)} ${n(hem - 7)}" fill="none" stroke="${shade(shirtS, -0.22)}" stroke-width="1.5"/>` +
    // Col
    `<path d="M86.5 158.5Q100 171.5 113.5 158.5L111 153.5Q100 163 89 153.5Z" fill="${shirt}" ${st(1.8)}/>`;
  return { svg, bottom: ground };
}

// ---------- Assemblage ----------

let counter = 0;

const VIEWBOX: Partial<Record<Category, string>> = {
  brows: '56 66 88 32', eyes: '52 90 96 36', nose: '82 107 36 32', mouth: '74 124 52 34', must: '54 104 92 52',
  glasses: '20 78 160 60', beard: '18 84 164 112', mark: '22 52 156 126', face: '18 26 164 156',
};

export function renderBouille(b: BouilleData, opt: RenderOptions = {}): string {
  const id = `bq${++counter}`;
  const view = opt.view ?? 'bust';
  const turn = Math.max(-1, Math.min(1, opt.turn ?? 0));
  const only = opt.only;
  const skin = colorOf(b.face, SKIN);
  const skinS = shadowTone(skin, 'skin');
  const hairC = colorOf(b.hair, HAIR);
  const shape = b.face.s;
  const face: FaceOutline = faceOutline(shape);
  const show = (c: Category) => !only || only === c;
  const ex = EXPR[opt.expr ?? 'neutral'] ?? EXPR.neutral;

  // Positions (en crans → pixels)
  const L = opt.layout ?? layoutOf(shape, UNIT);
  const eyeY = L.eyeY + b.eyes.y * 2.5 * L.eyeK;
  const eyeDx = L.eyeDx + b.eyes.x * 1.6 * L.eyeK;
  const browY = L.browY + b.brows.y * 2.5 * L.browK;
  const browDx = L.browDx + b.brows.x * 1.6 * L.browK;
  const mouthY = L.mouthY + b.mouth.y * 2.5 * L.mouthK;
  const k = (z: number) => 1 + z * 0.09;
  const tx = turn * 6;

  const pairOf = (inner: (side: 1 | -1) => string, dx: number, y: number, z: number, r: number, base = 1) =>
    ([-1, 1] as const)
      .map((side) => `<g transform="translate(${100 + side * dx} ${y}) scale(${side * k(z) * base} ${k(z) * base}) rotate(${-r * 5})">${inner(side)}</g>`)
      .join('');

  const fo = !!opt.featuresOnly;
  const parts: string[] = [];
  const clip = `<clipPath id="${id}f"><path d="${face.d}"/></clipPath>`;
  const inFace = (svg: string) => (svg ? `<g clip-path="url(#${id}f)">${svg}</g>` : '');
  const flip = b.hair.f ? 'translate(200 0) scale(-1 1)' : '';
  const hair = fo ? null : hair2d(b.hair.s, hairC, skin, shape);
  const hairOn = !only || only === 'hair';
  const layer = (svg: string, dx: number) => (svg ? `<g transform="translate(${(turn * dx).toFixed(1)} 0) ${flip}">${svg}</g>` : '');
  let bottom = 262;

  if (hair) {
    // Cheveux de derrière (longs, queues, chignons) : derrière le corps
    if (hairOn) parts.push(layer(hair.back, -3));
    if (!only || only === 'body') {
      const bod = body(b, skin, id);
      bottom = bod.bottom;
      parts.push(bod.svg);
    }
    // Tout ce qui suit est la tête : un groupe à part, qui se balance pendant la marche
    parts.push('<g class="bl-tete">');
  }
  if (hair && (hairOn || only === 'face' || only === 'beard' || only === 'mark')) {
    // Oreilles, visage
    const earY = 114;
    const earX = face.half(earY) + 5;
    const ear = (side: 1 | -1) =>
      `<g transform="translate(${(100 + side * earX - turn * 4).toFixed(1)} ${earY}) rotate(${side * 8})"><ellipse rx="10" ry="14.5" fill="${skin}" stroke="${OUT}" stroke-width="2.2"/>` +
      `<path d="M${side * 7} -6.4Q${side * 1} -11 ${side * -2} -3Q${side * 2.6} -1 ${side * -0.6} 6Q${side * 7} 7 ${side * 7} -6.4Z" fill="${skinS}"/></g>`;
    parts.push(
      ear(-1) + ear(1) + clip +
        // Visage : aplat à l'ombre, puis la lumière décalée vers la gauche (la lumière vient de là, comme en 3D)
        `<path d="${face.d}" fill="${skinS}" stroke="${OUT}" stroke-width="2.3"/>` + inFace(`<path d="${face.d}" transform="translate(-5 -8)" fill="${skin}"/>`),
    );
    if (hairOn || only === 'face') parts.push(inFace(layer((only === 'face' && !hair.front ? hair.scalp : only === 'face' ? '' : hair.scalp + hair.shadow), 3)));
    if (b.paint && isSafePaint(b.paint) && !opt.noPaint && (!only || only === 'face')) {
      // La peinture du visage couvre aussi les oreilles
      const ears = ([-1, 1] as const).map((sd) => `<ellipse cx="${(100 + sd * earX - turn * 4).toFixed(1)}" cy="${earY}" rx="10" ry="14.5"/>`).join('');
      parts.push(`<clipPath id="${id}p"><path d="${face.d}"/>${ears}</clipPath>` + sheetImage(b.paint, PAINT_BOX, ` clip-path="url(#${id}p)"`));
    }
  }

  const feats: string[] = [];
  if (hair && !only) {
    // Joues roses
    const cx = eyeDx - b.eyes.x * 1.6 * L.eyeK + 6;
    feats.push(
      `<radialGradient id="${id}j"><stop offset="0" stop-color="#f88c76" stop-opacity=".75"/><stop offset=".6" stop-color="#f88c76" stop-opacity=".5"/><stop offset="1" stop-color="#f88c76" stop-opacity="0"/></radialGradient>` +
        [-cx, cx].map((x) => `<ellipse cx="${(100 + x).toFixed(1)}" cy="${(L.eyeY + 16).toFixed(1)}" rx="10.5" ry="6" fill="url(#${id}j)"/>`).join(''),
    );
  }
  if (show('mark') && only !== 'face') {
    // Marques : dessinées dans le repère des feuilles, ramenées dans celui de l'image
    const [fx, fy] = L.frame;
    // Bas de l'œil (demi-hauteur du blanc), à la taille où l'œil est dessiné : cernes et grain près de l'œil juste dessous
    const er = 10.5 * L.eyeK * k(b.eyes.z);
    const m = mark(b.mark, skin, 100 + (eyeY - 100) / fy, eyeDx / fx, (er + 1) / fy, (er * 0.7) / fx);
    if (m) feats.push(`<g transform="translate(100 100) scale(${fx} ${fy}) translate(-100 -100)">${m}</g>`);
  }
  if (hair && show('beard') && only !== 'face' && b.beard.s > 0) {
    const c = b.beard.k ?? hairC;
    feats.push(b.beard.s <= 2 ? stubble(b.beard.s, c, face.d, mouthY, id) : fur2d('beard', b.beard.s, c, shape));
  }
  if (show('eyes') && b.eyes.s >= 0) {
    feats.push(pairOf((side) => {
      if (opt.expr === 'wink' && side === 1) return `<path d="M-9 2Q0 -8 9 2" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
      const inner = eyeSvg(b.eyes.s, colorOf(b.eyes, EYE), `${id}e${side}`);
      return ex.eyeY === 1 && ex.eyeK === 1 ? inner : `<g transform="scale(${ex.eyeK} ${ex.eyeY * ex.eyeK})">${inner}</g>`;
    }, eyeDx, eyeY, b.eyes.z, b.eyes.r, L.eyeK));
  }
  if (show('brows') && b.brows.s >= 0) feats.push(pairOf(() => brow(b.brows.s, colorOf(b.brows, HAIR)), browDx, browY + ex.browY * L.browK, b.brows.z, b.brows.r + ex.browR, L.browK));
  if (hair && show('nose') && b.nose.s >= 0) feats.push(`<g transform="translate(${100 + turn * 3} ${(L.noseY + b.nose.y * 2.1).toFixed(1)}) scale(${k(b.nose.z)})">${nose(b.nose.s, skin)}</g>`);
  if (show('mouth') && b.mouth.s >= 0) feats.push(`<g transform="translate(100 ${mouthY}) scale(${k(b.mouth.z) * L.mouthK})">${mouth(ex.mouth ?? b.mouth.s, colorOf(b.mouth, LIP))}</g>`);
  if (hair && show('must') && b.must.s > 0) {
    // Moustache : suit la bouche de la forme ; réglages de taille et de hauteur autour d'elle
    const z = 1 + b.must.z * 0.07;
    const dy = L.mouthY - layoutOf(0, UNIT).mouthY + b.must.y * 1.86;
    feats.push(`<g transform="translate(0 ${dy.toFixed(1)}) translate(100 ${L.mouthY.toFixed(1)}) scale(${z}) translate(-100 ${(-L.mouthY).toFixed(1)})">${fur2d('must', b.must.s, b.must.k ?? hairC, 0)}</g>`);
  }
  if (feats.length) parts.push(`<g transform="translate(${tx} 0)">${feats.join('')}</g>`);
  if (hair && hairOn) parts.push(layer(hair.front, 3));
  if (hair && show('glasses') && b.glasses.s > 0) {
    // Branches jusqu'au bord du visage (demi-largeur au niveau des yeux) ; verres à la taille des yeux de la forme
    const z = (1 + b.glasses.z * 0.06) * (L.eyeDx / 20.5);
    const gy = L.eyeY + b.glasses.y * 1.7;
    parts.push(`<g transform="translate(${100 + tx} ${gy.toFixed(1)}) scale(${z.toFixed(3)})">${glasses(b.glasses.s, colorOf(b.glasses, GLASS), L.eyeDx / z, (face.half(gy) + 1) / z)}</g>`);
  }

  // Accessoire de tête : par-dessus la coiffure et les lunettes
  if (hair && show('hat') && b.hat.s > 0) {
    const z = 1 + b.hat.z * 0.05;
    parts.push(`<g class="bl-chapeau" transform="translate(${(turn * 3).toFixed(1)} ${b.hat.y * 2}) translate(100 60) scale(${z}) translate(-100 -60)">${hat2d(b.hat.s, colorOf(b.hat, HAT), b.hair.s, b.hair.f)}</g>`);
  }
  // Calque plat du visage : posé par-dessus tout, il peut dépasser de la tête
  if (hair && b.flatFace && isSafePaint(b.flatFace) && (!only || only === 'face')) parts.push(sheetImage(b.flatFace, FLAT_HEAD_BOX));
  if (hair) parts.push('</g>');
  const wrap = (vb: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="100%" height="100%"${opt.stretch ? ' preserveAspectRatio="none"' : ''}>${parts.join('')}</svg>`;
  let vb: string;
  if (fo) vb = '0 0 200 200';
  else if (opt.viewBox) vb = opt.viewBox;
  else if (only && VIEWBOX[only]) vb = VIEWBOX[only]!;
  else {
    // Cadre assez large et assez haut pour la coiffure (couettes, afro, chignons) : il s'élargit, sans rien couper
    const box = hairBox(b.hair.s);
    const hat = (!only && !opt.tight) || only === 'hat' ? hatBox(b.hat.s, b.hair.s, b.hair.f) : null;
    const half = Math.max(view === 'head' ? 82 : 88, box.w + 7, hat ? hat.w + 5 : 0);
    const top = Math.min(20, box.t - 9, hat ? hat.t - 6 + Math.min(0, b.hat.y * 2) : 20);
    if (only === 'hat' && hat) return wrap(`${(100 - hat.w - 6).toFixed(1)} ${(hat.t - 6).toFixed(1)} ${(hat.w * 2 + 12).toFixed(1)} ${(74 - hat.t).toFixed(1)}`);
    const h = only === 'hair' ? 218 - top : view === 'full' || only === 'body' ? bottom + 8 - top : view === 'head' ? 190 - top : 206 - top;
    vb = `${100 - half} ${top} ${half * 2} ${h.toFixed(1)}`;
  }
  return wrap(vb);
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
