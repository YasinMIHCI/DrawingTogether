/**
 * Les 12 styles d'yeux (planche de référence docs/bouille-refs/yeux.webp), dessinés en vecteur.
 * Repère : œil droit à l'écran, centré en (0, 0), « rayon » ≈ 10 ; le coin extérieur est du côté +x
 * (l'œil gauche est le même dessin en miroir). Partagés par le rendu 2D (SVG) et la texture du visage 3D
 * (le visage 3D est dessiné à partir du même SVG).
 */

const INK = '#3a2a25';

interface EyeStyle {
  /** Nom (éditeur) */
  name: string;
  /** Contour du blanc ('' : pas de blanc) */
  white: string;
  /** Iris : centre y, rayon (0 : pas d'iris) */
  iy: number;
  ir: number;
  /** Traits par-dessus (paupières, cils…) : chemin, épaisseur ; fill = forme pleine */
  lines: { d: string; w: number; fill?: boolean }[];
  /** Reflets : 'round' (deux ronds), 'star' (étoile), 'none' */
  shine: 'round' | 'star' | 'none';
  /** Œil plein (ovale sombre, sans blanc) */
  bean?: boolean;
}

const ellipse = (rx: number, ry: number, cy = 0) => `M${-rx} ${cy}A${rx} ${ry} 0 1 1 ${rx} ${cy}A${rx} ${ry} 0 1 1 ${-rx} ${cy}Z`;
const topArc = (rx: number, ry: number, cy = 0) => `M${-rx} ${cy - 1}A${rx} ${ry} 0 0 1 ${rx} ${cy - 1}`;

export const EYE_STYLES: EyeStyle[] = [
  // 1. Grands yeux ronds brillants
  { name: 'Ronds brillants', white: ellipse(9.8, 10.4), iy: 0.5, ir: 8.5, lines: [{ d: topArc(9.8, 10.4), w: 2.7 }], shine: 'round' },
  // 2. Petits yeux ronds
  { name: 'Petits ronds', white: ellipse(7.6, 8.4), iy: 0.6, ir: 6.1, lines: [{ d: topArc(7.6, 8.4), w: 2.5 }], shine: 'round' },
  // 3. En amande, coin extérieur relevé
  {
    name: 'Amande', white: 'M-10 1.5Q-4 -8 6 -6Q9.5 -4.5 10.5 -1Q8 7.5 -1 7.5Q-8 7 -10 1.5Z', iy: 1, ir: 6.4,
    lines: [{ d: 'M-10.5 1.5Q-4 -8.6 6 -6.6Q10 -5.4 12.8 -7.4', w: 2.9 }], shine: 'round',
  },
  // 4. Mi-clos, endormis : paupière plate qui couvre le haut de l'iris
  {
    name: 'Endormis', white: 'M-10 -1H10Q9.5 7.5 0 7.5Q-9.5 7.5 -10 -1Z', iy: 2.4, ir: 6.4,
    lines: [{ d: 'M-11 -1.2Q0 -2.6 11 -1.2', w: 3.4 }, { d: 'M-8 -5Q0 -6.4 8 -5', w: 1.2 }], shine: 'round',
  },
  // 5. Étincelles : reflet en étoile
  { name: 'Étincelles', white: ellipse(9.8, 10.4), iy: 0.5, ir: 8.5, lines: [{ d: topArc(9.8, 10.4), w: 2.7 }], shine: 'star' },
  // 6. Fermés, heureux (^^)
  { name: 'Heureux', white: '', iy: 0, ir: 0, lines: [{ d: 'M-9.5 3.5Q0 -9 9.5 3.5', w: 3.4 }], shine: 'none' },
  // 7. Avec trois cils
  {
    name: 'Cils', white: ellipse(8.6, 9.6), iy: 0.7, ir: 7, shine: 'round',
    lines: [{ d: topArc(8.6, 9.6), w: 2.9 }, { d: 'M5.6 -7.4l3 -3.6M7.8 -5l4 -2.4M8.9 -2.2l4.4 -0.9', w: 1.9 }],
  },
  // 8. Grands yeux étonnés, petit iris
  { name: 'Étonnés', white: ellipse(9.4, 9.8), iy: 0.4, ir: 4, lines: [{ d: topArc(9.4, 9.8), w: 2.2 }], shine: 'round' },
  // 9. Paupière plate, plus étroits
  {
    name: 'Paupière plate', white: 'M-10 -2.5H10Q10 7.5 0 7.5Q-10 7.5 -10 -2.5Z', iy: 1.8, ir: 6.2,
    lines: [{ d: 'M-10.8 -2.5H10.4Q12 -2.6 12.8 -3.6', w: 3 }], shine: 'round',
  },
  // 10. Inquiets : paupière qui tombe vers l'extérieur
  {
    name: 'Inquiets', white: 'M-10 -4Q-4 -8.6 10 -1Q9 7.5 0 7.5Q-9.5 7 -10 -4Z', iy: 1.6, ir: 6.6,
    lines: [{ d: 'M-10.6 -4.2Q-4 -9.2 10.6 -1.2', w: 2.9 }], shine: 'round',
  },
  // 11. Eye-liner de chat
  {
    name: 'Eye-liner', white: 'M-10 1Q-3 -7.5 8 -4.5Q10 -3.2 10.5 -1Q7 7 -1 7Q-8 6.5 -10 1Z', iy: 1, ir: 6.2,
    lines: [{ d: 'M-10.6 1Q-3 -8.2 8 -5.2Q11 -4.4 15 -8.6', w: 3 }, { d: 'M8.6 -5.6L15.2 -9L11 -2.4Z', w: 1, fill: true }], shine: 'round',
  },
  // 12. Ovales sombres, tout simples
  { name: 'Ovales', white: '', iy: 0, ir: 0, lines: [], shine: 'none', bean: true },
];

export const EYE_COUNT = EYE_STYLES.length;
/** Le style a-t-il une couleur (iris ou ovale) ? Les yeux fermés n'en ont pas. */
export const eyeUsesColor = (s: number) => !!EYE_STYLES[s] && (!!EYE_STYLES[s].white || !!EYE_STYLES[s].bean);

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(c: string, k: number): string {
  const [r, g, b] = hex(c).map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
const f = (v: number) => (Math.round(v * 100) / 100).toString();

/** Étoile à quatre branches (reflet « étincelle ») */
function star(x: number, y: number, s: number): string {
  const k = s * 0.18;
  return `M${f(x)} ${f(y - s)}Q${f(x + k)} ${f(y - k)} ${f(x + s)} ${f(y)}Q${f(x + k)} ${f(y + k)} ${f(x)} ${f(y + s)}Q${f(x - k)} ${f(y + k)} ${f(x - s)} ${f(y)}Q${f(x - k)} ${f(y - k)} ${f(x)} ${f(y - s)}Z`;
}

/** Œil en SVG (fragment), style `s` (0 à 11), couleur d'iris `color` ; `id` : identifiant unique (découpe, dégradé). */
export function eyeSvg(s: number, color: string, id: string): string {
  const e = EYE_STYLES[s] ?? EYE_STYLES[0];
  const line = (l: { d: string; w: number; fill?: boolean }) =>
    l.fill
      ? `<path d="${l.d}" fill="${INK}" stroke="${INK}" stroke-width="${l.w}" stroke-linejoin="round"/>`
      : `<path d="${l.d}" fill="none" stroke="${INK}" stroke-width="${l.w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (e.bean) {
    return `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(color, -0.72)}"/><stop offset="1" stop-color="${shade(color, -0.45)}"/></linearGradient>` +
      `<ellipse cx="0" cy="0.5" rx="4.8" ry="6.8" fill="url(#${id}g)"/>`;
  }
  if (!e.white) return e.lines.map(line).join('');
  const r = e.ir;
  const cy = e.iy;
  let shine = '';
  if (e.shine === 'round') {
    shine = `<circle cx="${f(-r * 0.36)}" cy="${f(cy - r * 0.38)}" r="${f(r * 0.34)}" fill="#fff"/>` +
      `<circle cx="${f(r * 0.4)}" cy="${f(cy + r * 0.42)}" r="${f(r * 0.17)}" fill="#fff" fill-opacity=".95"/>`;
  } else if (e.shine === 'star') {
    shine = `<path d="${star(-r * 0.3, cy - r * 0.3, r * 0.5)}" fill="#fff"/>` +
      `<circle cx="${f(r * 0.42)}" cy="${f(cy + r * 0.4)}" r="${f(r * 0.13)}" fill="#fff"/>` +
      `<circle cx="${f(r * 0.5)}" cy="${f(cy - r * 0.45)}" r="${f(r * 0.08)}" fill="#fff"/>`;
  }
  return `<clipPath id="${id}c"><path d="${e.white}"/></clipPath>` +
    `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(color, -0.55)}"/><stop offset=".5" stop-color="${color}"/><stop offset="1" stop-color="${shade(color, 0.32)}"/></linearGradient>` +
    // Contour du bas à peine marqué : seule la paupière du haut est dessinée franchement
    `<path d="${e.white}" fill="#fffdfa" stroke="${INK}" stroke-opacity=".5" stroke-width=".9"/>` +
    `<g clip-path="url(#${id}c)">` +
    `<circle cx="0" cy="${f(cy)}" r="${f(r)}" fill="url(#${id}g)" stroke="${shade(color, -0.62)}" stroke-width="${f(Math.max(0.6, r * 0.11))}"/>` +
    `<circle cx="0" cy="${f(cy - r * 0.04)}" r="${f(r * 0.48)}" fill="#1b1512"/>` +
    // Lumière qui traverse l'iris, en bas
    `<ellipse cx="0" cy="${f(cy + r * 0.62)}" rx="${f(r * 0.5)}" ry="${f(r * 0.2)}" fill="${shade(color, 0.55)}" fill-opacity=".55"/>` + shine +
    // ombre de la paupière sur le haut du blanc
    `<path d="M-16 -16H16V-3.4Q0 -8.6 -16 -3.4Z" fill="#3a1f2a" fill-opacity=".16"/></g>` +
    e.lines.map(line).join('');
}

/** Ancien style d'yeux (20 styles, BouilleData v1) -> nouveau style (12). */
export const EYES_FROM_V1 = [0, 1, 2, 9, 10, 3, 4, 8, 5, 11, 7, 2, 6, 6, 10, 9, 10, 6, 6, 10];
