import B3 from './bouille3.json';
import TRACE from './decalque.json';

/**
 * Formes de tête, communes au dessin 2D et à la Bouille 3D : place des traits (planches 3D), contour vu de face,
 * et ajustement des coiffures et des barbes 2D à chaque forme.
 */

/** Échelle du dessin 2D : x = 100 + 62·X, y = 100 − 62·Y (X, Y : repère de la 3D, demi-largeur du crâne = 1) */
export const UNIT = 62;
/**
 * Les feuilles de peinture de la tête sont plus hautes que larges (62 en x, 74 en y : cadre d'origine, gardé pour que
 * les peintures déjà faites restent à leur place) : hauteur du dessin 2D par rapport à celle de la feuille.
 */
export const SHEET_Y = 62 / 74;

/** Place et taille des traits du visage dans un repère de 200 × 200 centré sur la tête. */
export interface FeatureLayout {
  eyeY: number; eyeDx: number; eyeK: number;
  browY: number; browDx: number; browK: number;
  noseY: number; noseK: number;
  mouthY: number; mouthK: number;
  /** Échelle (x, y) du repère des feuilles de peinture vers ce repère : pour les marques (taches, grains de beauté…) */
  frame: [number, number];
}

const SHAPES = B3.heads.shapes;
export type HeadShape = (typeof SHAPES)[number];

/** Yeux d'une forme : écart, hauteur, rayon moyens */
export function eyesOf(s: HeadShape) {
  const [a, b] = s.eyes;
  return { x: (Math.abs(a[0]) + Math.abs(b[0])) / 2, y: (a[1] + b[1]) / 2, r: (a[2] + b[2]) / 2 };
}

/** Place des traits sur la forme de tête `k`, à l'échelle `T` (62 : dessin 2D ; texture 3D : voir v2.ts). */
export function layoutOf(k: number, T: number): FeatureLayout {
  const s = SHAPES[k] ?? SHAPES[0];
  const e = eyesOf(s);
  const [bl, br] = s.brows;
  const u = T / 76.92; // les épaisseurs ont été réglées sur la texture 3D
  return {
    eyeDx: e.x * T, eyeY: 100 - e.y * T, eyeK: (e.r * T) / 11.5,
    browDx: ((Math.abs(bl[0]) + Math.abs(br[0])) / 2) * T, browY: 100 - ((bl[1] + br[1]) / 2) * T, browK: 1.55 * u,
    noseY: 100 - s.nose[1] * T, noseK: 1.5 * u,
    mouthY: 100 - s.mouth[1] * T, mouthK: Math.max(1.3 * u, Math.min(1.9 * u, (s.mouth[2] * T) / 24)),
    frame: [T / 62, T / 74],
  };
}

// ---------- Contour vu de face ----------

const HEADS = TRACE.heads;
const RAYS = 72;
/** Rayon (unités du dessin) de la tête `k` dans la direction `a` (radians, 0 = droite, sens direct) */
function ray(k: number, a: number): number {
  const h = HEADS[k] ?? HEADS[0];
  const t = ((a / (2 * Math.PI)) * RAYS + RAYS) % RAYS;
  const i = Math.floor(t);
  return (h[i % RAYS] + (h[(i + 1) % RAYS] - h[i % RAYS]) * (t - i)) / 4;
}

export interface FaceOutline {
  d: string;
  /** Bas du menton (y) */
  chin: number;
  /** Demi-largeur du visage à la hauteur y */
  half: (y: number) => number;
}
const f1 = (v: number) => String(Math.round(v * 10) / 10);

const outlines = new Map<number, FaceOutline>();
/** Contour du visage : courbe lisse passant par les rayons de la forme. */
export function faceOutline(k: number): FaceOutline {
  let o = outlines.get(k);
  if (o) return o;
  const n = 36;
  const P = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI;
    const r = ray(k, a);
    return [100 + r * Math.cos(a), 100 - r * Math.sin(a)];
  });
  const at = (i: number) => P[(i + n) % n];
  let d = `M${f1(P[0][0])} ${f1(P[0][1])}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  const right = P.slice(0, 10).reverse().concat(P.slice(27).reverse()); // de haut en bas, côté droit
  o = {
    d: d + 'Z',
    chin: Math.max(...P.map((p) => p[1])),
    half: (y) => {
      for (let i = 1; i < right.length; i++) {
        const [a, b] = [right[i - 1], right[i]];
        if (y <= b[1]) return a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1] || 1))) - 100;
      }
      return 0;
    },
  };
  outlines.set(k, o);
  return o;
}

// ---------- Tracés du décalque ----------

const fitted = new Map<string, string>();
/**
 * Relit un tracé de decalque.json (écarts en quarts d'unité, fait sur la forme n° 0) et l'ajuste à la forme `k` :
 * chaque point glisse le long de son rayon, comme les pièces 3D. `key` : nom du tracé, pour le cache.
 */
export function fitTrace(src: string | undefined, k: number, key: string): string {
  if (!src) return '';
  const id = `${key}/${k}`;
  let d = fitted.get(id);
  if (d !== undefined) return d;
  const move = (x: number, y: number): string => {
    x = x / 4 - 100;
    y = y / 4 - 100;
    if (k) {
      const a = Math.atan2(-y, x);
      const r = Math.hypot(x, y) || 1;
      const from = ray(0, a);
      const s = 1 + ((ray(k, a) - from) / from) * Math.min(1, from / r);
      x *= s;
      y *= s;
    }
    return `${f1(100 + x)} ${f1(100 + y)}`;
  };
  d = '';
  for (const contour of src.split(';')) {
    const n = contour.match(/-?\d+/g)!.map(Number);
    let [x, y] = n;
    d += `M${move(x, y)}`;
    for (let i = 2; i + 5 < n.length; i += 6) {
      d += `C${move(x + n[i], y + n[i + 1])} ${move(x + n[i + 2], y + n[i + 3])} `;
      x += n[i + 4];
      y += n[i + 5];
      d += move(x, y);
    }
    d += 'Z';
  }
  fitted.set(id, d);
  if (fitted.size > 600) fitted.delete(fitted.keys().next().value!);
  return d;
}

/** Zone du crâne au-dessus de la lisière des cheveux (à découper sur le visage) ; `up` : degrés au-dessus. */
export function scalpPath(hl: number[], up = 0): string {
  const pts: string[] = [];
  for (let deg = -100; deg <= 100; deg += 5) {
    const p = Math.abs(deg);
    const t = Math.max(0, Math.min(1, (p - 25) / 70));
    const th = (hl[0] + t * t * (3 - 2 * t) * (hl[1] - hl[0]) - up) * (Math.PI / 180);
    const a = (Math.min(90, p) * Math.sign(deg) * Math.PI) / 180;
    pts.push(`${f1(100 + 1.05 * UNIT * Math.sin(th) * Math.sin(a))} ${f1(100 - 1.05 * UNIT * Math.cos(th))}`);
  }
  return `M20 ${pts[0].split(' ')[1]}L${pts.join('L')}L180 ${pts[pts.length - 1].split(' ')[1]}V10H20Z`;
}
