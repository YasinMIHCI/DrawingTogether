import type { Point, Rect } from '../geometry';

/** Formes : celles de Paint (23) ; `polygon` se trace sommet par sommet, `curve` se courbe en deux temps. */
export type ShapeKind =
  | 'line'
  | 'curve'
  | 'ellipse'
  | 'rect'
  | 'roundRect'
  | 'polygon'
  | 'triangle'
  | 'rightTriangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'arrowRight'
  | 'arrowLeft'
  | 'arrowUp'
  | 'arrowDown'
  | 'star4'
  | 'star5'
  | 'star6'
  | 'calloutRect'
  | 'calloutOval'
  | 'calloutCloud'
  | 'heart'
  | 'lightning';

/** Dans l'ordre de la galerie de formes de Paint. */
export const SHAPE_KINDS: ShapeKind[] = [
  'line', 'curve', 'ellipse', 'rect', 'roundRect', 'polygon', 'triangle', 'rightTriangle', 'diamond', 'pentagon', 'hexagon',
  'arrowRight', 'arrowLeft', 'arrowUp', 'arrowDown', 'star4', 'star5', 'star6', 'calloutRect', 'calloutOval', 'calloutCloud',
  'heart', 'lightning',
];

/** Formes ouvertes : jamais remplies. */
export const OPEN_SHAPES: ShapeKind[] = ['line', 'curve'];

export interface ShapeOptions {
  kind: ShapeKind;
  /** true = forme pleine (couleur 1, sans contour), false = contour */
  fill: boolean;
  /** Épaisseur du contour en pixels du document. */
  width: number;
  /** Contour (couleur 1) + fond (couleur 2), comme dans Paint. Prioritaire sur `fill`. */
  both?: boolean;
  /**
   * Texture du contour : '' = uni, 'current' = pinceau actuel (« Contour : pinceau » de Krita),
   * sinon l'id d'un pinceau intégré (crayon gras, marqueur, huile… comme dans Paint).
   */
  outlineBrush?: string;
  /** Texture du fond, mêmes valeurs : le fond est hachuré avec ce pinceau. */
  fillBrush?: string;
}

/** Textures de contour et de fond proposées (celles de Paint, plus le pinceau actuel). */
export const SHAPE_TEXTURES = ['', 'wax-crayon', 'marker-square', 'oil', 'natural-pencil', 'watercolor-paint', 'current'];

/** Une partie du contour, déjà découpée en segments. */
export interface ShapePath {
  pts: Point[];
  closed: boolean;
}

/** Contrainte Maj : ligne à 45°, carré, cercle. */
export function constrain(kind: ShapeKind, a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (kind === 'line' || kind === 'curve' || kind === 'polygon') {
    const step = Math.PI / 4;
    const ang = Math.round(Math.atan2(dy, dx) / step) * step;
    const len = Math.hypot(dx, dy);
    return { x: a.x + Math.cos(ang) * len, y: a.y + Math.sin(ang) * len };
  }
  const s = Math.max(Math.abs(dx), Math.abs(dy));
  return { x: a.x + Math.sign(dx || 1) * s, y: a.y + Math.sign(dy || 1) * s };
}

export function shapeBounds(points: Point[], width: number): Rect {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const pad = width / 2 + 2;
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
}

// --- Construction des contours ---

/** Nombre de segments pour une courbe d'environ `len` pixels (un tous les ~2 px). */
function segments(len: number): number {
  return Math.max(8, Math.min(360, Math.ceil(len / 2)));
}

/** Trace en coordonnées « boîte » (0..1) puis place dans le rectangle de la forme. */
class PathBuilder {
  paths: ShapePath[] = [];
  private cur: Point[] | null = null;
  constructor(private readonly x: number, private readonly y: number, private readonly w: number, private readonly h: number) {}

  private map(u: number, v: number): Point {
    return { x: this.x + u * this.w, y: this.y + v * this.h };
  }
  private get scale(): number {
    return Math.max(Math.abs(this.w), Math.abs(this.h), 1);
  }
  private get last(): [number, number] {
    const p = this.cur![this.cur!.length - 1];
    return [(p.x - this.x) / (this.w || 1), (p.y - this.y) / (this.h || 1)];
  }
  move(u: number, v: number): this {
    this.end(false);
    this.cur = [this.map(u, v)];
    return this;
  }
  line(u: number, v: number): this {
    this.cur!.push(this.map(u, v));
    return this;
  }
  poly(uv: number[][], closed = true): this {
    this.move(uv[0][0], uv[0][1]);
    for (const [u, v] of uv.slice(1)) this.line(u, v);
    return this.end(closed);
  }
  cubic(u1: number, v1: number, u2: number, v2: number, u: number, v: number): this {
    const [u0, v0] = this.last;
    const n = segments(this.scale * (Math.hypot(u1 - u0, v1 - v0) + Math.hypot(u2 - u1, v2 - v1) + Math.hypot(u - u2, v - v2)));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const s = 1 - t;
      const a = s * s * s;
      const b = 3 * s * s * t;
      const c = 3 * s * t * t;
      const d = t * t * t;
      this.cur!.push(this.map(a * u0 + b * u1 + c * u2 + d * u, a * v0 + b * v1 + c * v2 + d * v));
    }
    return this;
  }
  quad(u1: number, v1: number, u: number, v: number): this {
    const [u0, v0] = this.last;
    return this.cubic(u0 + (2 / 3) * (u1 - u0), v0 + (2 / 3) * (v1 - v0), u + (2 / 3) * (u1 - u), v + (2 / 3) * (v1 - v), u, v);
  }
  /** Arc d'ellipse (angles en radians, sens horaire à l'écran) ; `join` relie au point courant. */
  arc(cu: number, cv: number, ru: number, rv: number, from: number, to: number, join = true): this {
    const span = to - from;
    const n = Math.max(4, Math.ceil(segments(this.scale * Math.max(ru, rv) * Math.abs(span))));
    for (let i = 0; i <= n; i++) {
      const a = from + (span * i) / n;
      const p = this.map(cu + Math.cos(a) * ru, cv + Math.sin(a) * rv);
      if (i === 0 && (!join || !this.cur)) {
        this.end(false);
        this.cur = [p];
      } else this.cur!.push(p);
    }
    return this;
  }
  end(closed: boolean): this {
    if (this.cur && this.cur.length > 1) this.paths.push({ pts: this.cur, closed });
    this.cur = null;
    return this;
  }
}

/** Polygone régulier ou étoile, étiré pour remplir exactement la boîte. */
function regular(n: number, inner: number | null, start: number): number[][] {
  const pts: number[][] = [];
  const count = inner === null ? n : n * 2;
  for (let i = 0; i < count; i++) {
    const r = inner !== null && i % 2 ? inner : 1;
    const a = start + (i * Math.PI * 2) / count;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const us = pts.map((p) => p[0]);
  const vs = pts.map((p) => p[1]);
  const u0 = Math.min(...us);
  const v0 = Math.min(...vs);
  const du = Math.max(...us) - u0 || 1;
  const dv = Math.max(...vs) - v0 || 1;
  return pts.map(([u, v]) => [(u - u0) / du, (v - v0) / dv]);
}

const ARROW_RIGHT = [[0, 0.25], [0.6, 0.25], [0.6, 0], [1, 0.5], [0.6, 1], [0.6, 0.75], [0, 0.75]];
const LIGHTNING = [
  [0.3916, 0], [0, 0.1816], [0.3502, 0.3896], [0.2312, 0.45], [0.5647, 0.6437], [0.4624, 0.6914], [1, 1],
  [0.6837, 0.5977], [0.7666, 0.5563], [0.5106, 0.3167], [0.594, 0.2833],
];

/** Rectangle arrondi ; `tail` = pointe de bulle (callout) qui part du bas. */
function roundRect(b: PathBuilder, h: number, r: number, rv: number, tail: boolean): void {
  b.move(r, 0).line(1 - r, 0)
    .arc(1 - r, rv, r, rv, -Math.PI / 2, 0)
    .line(1, h - rv)
    .arc(1 - r, h - rv, r, rv, 0, Math.PI / 2);
  if (tail) b.line(0.42, h).line(0.15, 1).line(0.25, h);
  b.line(r, h)
    .arc(r, h - rv, r, rv, Math.PI / 2, Math.PI)
    .line(0, rv)
    .arc(r, rv, r, rv, Math.PI, Math.PI * 1.5);
  b.end(true);
}

/**
 * Contour de la forme : `points` = [a, b] (coins de la boîte), [a, b, c1, c2] pour la courbe,
 * ou les sommets du polygone. `closed` ne sert qu'au polygone en cours de tracé.
 */
export function shapePaths(kind: ShapeKind, points: Point[], closed = true): ShapePath[] {
  if (points.length < 2) return [];
  const [a, b] = points;
  if (kind === 'line') return [{ pts: [a, b], closed: false }];
  if (kind === 'polygon') return [{ pts: points, closed }];
  if (kind === 'curve') {
    const [c1, c2] = [points[2] ?? a, points[3] ?? points[2] ?? b];
    const p = new PathBuilder(0, 0, 1, 1);
    p.move(a.x, a.y).cubic(c1.x, c1.y, c2.x, c2.y, b.x, b.y).end(false);
    return p.paths;
  }
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const w = Math.abs(b.x - a.x);
  const h = Math.abs(b.y - a.y);
  const p = new PathBuilder(x, y, w, h);
  // Rayon des coins : même rayon en pixels sur les deux axes
  const corner = (k: number, hh = 1) => {
    const rPx = Math.min(w, h * hh) * k;
    return [w ? rPx / w : 0, h ? rPx / h : 0];
  };
  switch (kind) {
    case 'ellipse':
      p.arc(0.5, 0.5, 0.5, 0.5, 0, Math.PI * 2, false).end(true);
      break;
    case 'rect':
      p.poly([[0, 0], [1, 0], [1, 1], [0, 1]]);
      break;
    case 'roundRect': {
      const [r, rv] = corner(0.16);
      roundRect(p, 1, r, rv, false);
      break;
    }
    case 'triangle':
      p.poly([[0.5, 0], [1, 1], [0, 1]]);
      break;
    case 'rightTriangle':
      p.poly([[0, 0], [1, 1], [0, 1]]);
      break;
    case 'diamond':
      p.poly([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]);
      break;
    case 'pentagon':
      p.poly(regular(5, null, -Math.PI / 2));
      break;
    case 'hexagon':
      p.poly(regular(6, null, 0));
      break;
    case 'arrowRight':
      p.poly(ARROW_RIGHT);
      break;
    case 'arrowLeft':
      p.poly(ARROW_RIGHT.map(([u, v]) => [1 - u, v]));
      break;
    case 'arrowUp':
      p.poly(ARROW_RIGHT.map(([u, v]) => [v, 1 - u]));
      break;
    case 'arrowDown':
      p.poly(ARROW_RIGHT.map(([u, v]) => [v, u]));
      break;
    case 'star4':
      p.poly(regular(4, 0.38, -Math.PI / 2));
      break;
    case 'star5':
      p.poly(regular(5, 0.382, -Math.PI / 2));
      break;
    case 'star6':
      p.poly(regular(6, 0.55, -Math.PI / 2));
      break;
    case 'calloutRect': {
      const [r, rv] = corner(0.12, 0.8);
      roundRect(p, 0.8, r, rv, true);
      break;
    }
    case 'calloutOval': {
      // Ellipse ouverte en bas à gauche pour laisser passer la pointe
      const from = (128 * Math.PI) / 180;
      const to = (103 * Math.PI) / 180 + Math.PI * 2;
      p.arc(0.5, 0.4, 0.5, 0.4, from, to, false).line(0.12, 1).end(true);
      break;
    }
    case 'calloutCloud': {
      // Bosses autour d'une ellipse, puis deux petites bulles en guise de pointe
      const n = 9;
      const ang = (i: number) => -Math.PI / 2 + (i * Math.PI * 2) / n;
      const at = (i: number, k = 1): [number, number] => [0.5 + Math.cos(ang(i)) * 0.4 * k, 0.4 + Math.sin(ang(i)) * 0.3 * k];
      p.move(...at(0));
      for (let i = 0; i < n; i++) {
        const mid = (ang(i) + ang(i + 1)) / 2;
        p.quad(0.5 + Math.cos(mid) * 0.4 * 1.45, 0.4 + Math.sin(mid) * 0.3 * 1.45, ...at(i + 1));
      }
      p.end(true);
      p.arc(0.24, 0.84, 0.06, 0.05, 0, Math.PI * 2, false).end(true);
      p.arc(0.13, 0.95, 0.035, 0.03, 0, Math.PI * 2, false).end(true);
      break;
    }
    case 'heart':
      p.move(0.5, 0.3)
        .cubic(0.5, 0.27, 0.45, 0, 0.25, 0)
        .cubic(0, 0, 0, 0.3, 0, 0.3)
        .cubic(0, 0.55, 0.3, 0.77, 0.5, 1)
        .cubic(0.7, 0.77, 1, 0.55, 1, 0.3)
        .cubic(1, 0.3, 1, 0, 0.75, 0)
        .cubic(0.55, 0, 0.5, 0.27, 0.5, 0.3)
        .end(true);
      break;
    case 'lightning':
      p.poly(LIGHTNING);
      break;
  }
  return p.paths;
}

/** Remplit et/ou trace le contour. `fill` / `stroke` = couleur, ou null pour s'en passer. */
export function paintPaths(ctx: CanvasRenderingContext2D, paths: ShapePath[], fill: string | null, stroke: string | null, width: number): void {
  ctx.beginPath();
  for (const { pts, closed } of paths) {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    if (closed) ctx.closePath();
  }
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

/** Points qui contiennent la forme (pour calculer la zone touchée). */
export function shapeHull(kind: ShapeKind, points: Point[]): Point[] {
  return kind === 'curve' || kind === 'polygon' || kind === 'line' ? points : points.slice(0, 2);
}

/**
 * Trace la forme (points : 2 pour la plupart, 4 pour la courbe, n pour le polygone).
 * `color2` : couleur du fond quand `both` est coché.
 */
export function drawShape(
  ctx: CanvasRenderingContext2D,
  opts: ShapeOptions,
  points: Point[],
  color: string,
  closed = true,
  color2: string = color,
): void {
  const paths = shapePaths(opts.kind, points, closed);
  if (!paths.length) return;
  const parts = shapeParts(opts, closed);
  paintPaths(ctx, paths, parts.fill === 'color' ? color : parts.fill === 'color2' ? color2 : null, parts.outline ? color : null, opts.width);
}

/** Ce qu'il faut peindre : contour (couleur 1) et/ou fond (couleur 1, ou couleur 2 avec `both`). */
export function shapeParts(opts: ShapeOptions, closed = true): { outline: boolean; fill: 'color' | 'color2' | null } {
  const open = OPEN_SHAPES.includes(opts.kind) || !closed;
  if (open) return { outline: true, fill: null };
  if (opts.both) return { outline: true, fill: 'color2' };
  return opts.fill ? { outline: false, fill: 'color' } : { outline: true, fill: null };
}

/** Bandes en diagonale qui couvrent le rectangle, en un seul trait aller-retour (fond au pinceau). */
export function hatchPath(r: Rect, gap: number): Point[] {
  const pts: Point[] = [];
  const step = Math.max(1, gap) * Math.SQRT2;
  let flip = false;
  // Droites x + y = c, du coin haut-gauche au coin bas-droit
  for (let c = r.x + r.y; c <= r.x + r.w + r.y + r.h + step / 2; c += step) {
    const x0 = Math.max(r.x, c - (r.y + r.h));
    const x1 = Math.min(r.x + r.w, c - r.y);
    const a = { x: x0, y: c - x0 };
    const b = { x: x1, y: c - x1 };
    if (flip) pts.push(b, a);
    else pts.push(a, b);
    flip = !flip;
  }
  return pts;
}
