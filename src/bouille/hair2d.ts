/**
 * Coiffures 2D de la Bouille, dessinées d'après les planches de docs/bouille-refs (03 à 06) :
 * contour brun foncé, aplats, mèches rondes en bord de frange, silhouette légèrement bosselée,
 * traits de séparation des mèches, reflets, ombre de la frange sur le front, couche arrière plus sombre.
 * Repère du dessin 2D : tête centrée en (100, 100), crâne de 38 à 162 en x, sommet en y = 26, oreilles en y ≈ 114.
 * Numéros identiques à l'app : 0 chauve, 1 à 12 courtes (planche A), 13 à 24 longues (planche B).
 */

type P = [number, number];

// ---------- Couleurs ----------

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function toHex([r, g, b]: number[]): string {
  return `#${((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1)}`;
}
function mixC(a: string, b: string, k: number): string {
  const x = hex(a);
  const y = hex(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * k));
}
function shadeC(c: string, k: number): string {
  return toHex(hex(c).map((v) => (k < 0 ? v * (1 + k) : v + (255 - v) * k)));
}
const INK = '#2e1f1a';

// ---------- Tracés ----------

const f1 = (v: number) => (Math.round(v * 10) / 10).toString();
const pt = (p: P) => `${f1(p[0])} ${f1(p[1])}`;
const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Segment de tracé : ligne, courbe, ou `n` mèches rondes qui bombent loin du point `away` (profondeur `d`). */
interface Seg {
  to: P;
  n?: number;
  d?: number;
  away?: P;
  q?: P;
  /** Pointes au lieu de mèches rondes (hérissé) */
  spike?: boolean;
}

/** Mèches rondes de a à b : une demi-bosse par mèche, creux nets entre les mèches (là où naissent les traits). */
function lobesPath(a: P, b: P, n: number, d: number, away: P, spike = false): string {
  let s = '';
  for (let i = 0; i < n; i++) {
    const p0 = lerp(a, b, i / n);
    const p1 = lerp(a, b, (i + 1) / n);
    const mid = lerp(p0, p1, 0.5);
    let nx = -(p1[1] - p0[1]);
    let ny = p1[0] - p0[0];
    const l = Math.hypot(nx, ny) || 1;
    nx /= l;
    ny /= l;
    if (nx * (mid[0] - away[0]) + ny * (mid[1] - away[1]) < 0) (nx = -nx), (ny = -ny);
    // Pas de mèche plus profonde que large (évite les boucles sur les tronçons courts)
    const dd = Math.min(d, Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) * (spike ? 0.6 : 0.42));
    if (spike) {
      const tip: P = [mid[0] + nx * dd * 2.2, mid[1] + ny * dd * 2.2];
      s += `Q${pt(lerp(p0, tip, 0.55))} ${pt(tip)}Q${pt(lerp(p1, tip, 0.45))} ${pt(p1)}`;
    } else {
      const k = dd * 1.33;
      s += `C${pt([p0[0] + nx * k, p0[1] + ny * k])} ${pt([p1[0] + nx * k, p1[1] + ny * k])} ${pt(p1)}`;
    }
  }
  return s;
}

function trace(start: P, segs: Seg[]): { d: string; cusps: P[] } {
  let d = `M${pt(start)}`;
  let cur = start;
  const cusps: P[] = [];
  for (const s of segs) {
    if (s.n && s.away) {
      d += lobesPath(cur, s.to, s.n, s.d ?? 4, s.away, s.spike);
      for (let i = 1; i < s.n; i++) cusps.push(lerp(cur, s.to, i / s.n));
    } else if (s.q) d += `Q${pt(s.q)} ${pt(s.to)}`;
    else d += `L${pt(s.to)}`;
    cur = s.to;
  }
  return { d: d + 'Z', cusps };
}

/** Points d'un arc d'ellipse (angles en degrés, 180 = gauche, 270 = haut, 360 = droite). */
function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number): P[] {
  const out: P[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return out;
}
/** Suite de segments à une mèche chacun le long de points (silhouette bosselée). */
const bumpy = (pts: P[], d: number, away: P, spike = false): Seg[] => pts.slice(1).map((to) => ({ to, n: 1, d, away, spike }));
/** Frange : mèches rondes le long d'une ligne brisée, `per` mèches par tronçon. */
const fringe = (pts: P[], per: number, d: number, away: P = [100, 40]): Seg[] => pts.slice(1).map((to) => ({ to, n: per, d, away }));

// ---------- Description d'une coiffure ----------

interface Style {
  /** Masse principale devant le visage (frange, dessus, côtés) */
  front?: { start: P; segs: Seg[] };
  /** Cheveux derrière la tête (longs, queues, chignons) */
  back?: { start: P; segs: Seg[] }[];
  /** Boules (chignons, couettes rondes, boucles du dessus) : cx, cy, r, devant (1) ou derrière (0) */
  balls?: [number, number, number, 0 | 1][];
  /** Traits de mèches : des creux de la frange vers ce point (raie, sommet) */
  flow?: P;
  /** Longueur des traits (0..1 de la distance au point de départ) */
  flowLen?: number;
  /** Petites boucles dessinées à l'intérieur (bouclés) */
  curls?: P[];
  /** Cheveux rasés : la peau transparaît */
  shaved?: boolean;
  /** Élastiques */
  ties?: P[];
}

/** Dessus de tête bosselé, de la tempe gauche (180°) à la tempe droite (360°). */
const TOP = (cy = 94, rx = 78, ry = 90, n = 9, d = 2.6, spike = false): Seg[] => bumpy(arc(100, cy, rx, ry, 180, 360, n), d, [100, cy], spike);
const C: P = [100, 60];

/** Masse courte : dessus + côté droit jusqu'à `sideY` + frange (droite → gauche) + côté gauche. */
function shortCap(fr: P[], per: number, depth: number, sideY = 106, top: Seg[] = TOP(), sideX = 22): { start: P; segs: Seg[] } {
  const L: P = [sideX, 94];
  const R: P = [200 - sideX, 94];
  return {
    start: L,
    segs: [
      ...top,
      { to: [R[0] - 1, sideY], n: 1, d: 3, away: C },
      { to: fr[0], q: [fr[0][0] + 4, sideY - 4] },
      ...fringe(fr, per, depth),
      { to: [L[0] + 1, sideY], q: [fr[fr.length - 1][0] - 4, sideY - 4] },
      { to: L, n: 1, d: 3, away: C },
    ],
  };
}

/** Masse longue devant : dessus + mèches qui tombent de chaque côté du visage jusqu'à `len`. */
function longCap(fr: P[], per: number, depth: number, len: number, opts: { top?: Seg[]; outX?: number; inX?: number; bottomN?: number; bottomD?: number } = {}): { start: P; segs: Seg[] } {
  const outX = opts.outX ?? 24;
  const inX = opts.inX ?? 46;
  const bn = opts.bottomN ?? 3;
  const bd = opts.bottomD ?? 5;
  const first = fr[0];
  const last = fr[fr.length - 1];
  return {
    start: [outX - 2, 92],
    segs: [
      ...(opts.top ?? TOP(92, 78, 90, 9, 2.4)),
      // Côté droit : descend jusqu'aux pointes, remonte le long de la joue
      { to: [206 - outX, len - 10], q: [204 - outX, len * 0.6] },
      { to: [200 - inX, len], n: bn, d: bd, away: [200 - (outX + inX) / 2, len - 40] },
      { to: [200 - inX + 2, 120], q: [200 - inX - 4, len * 0.65] },
      { to: first, q: [first[0] + 2, 104] },
      ...fringe(fr, per, depth),
      { to: [inX - 2, 120], q: [last[0] - 2, 104] },
      { to: [inX, len], q: [inX + 4, len * 0.65] },
      { to: [outX - 6, len - 10], n: bn, d: bd, away: [(outX + inX) / 2, len - 40] },
      { to: [outX - 2, 92], q: [outX - 6, len * 0.6] },
    ],
  };
}
/** Couche arrière des cheveux longs (derrière la tête et le cou). */
function longBack(len: number, outX = 22, n = 5, d = 5): { start: P; segs: Seg[] } {
  return {
    start: [outX - 4, 92],
    segs: [...TOP(92, 82, 94, 7, 1.5), { to: [204 - outX, len], q: [208 - outX, len * 0.6] }, { to: [outX - 4, len], n, d, away: [100, len - 60] }, { to: [outX - 4, 92], q: [outX - 8, len * 0.6] }],
  };
}

const BOWL: P[] = [[160, 98], [134, 84], [100, 81], [66, 84], [40, 98]];
const BANGS: P[] = [[156, 98], [156, 90], [100, 88], [44, 90], [44, 98]];
const CURTAIN: P[] = [[160, 100], [146, 88], [124, 66], [100, 48], [76, 66], [54, 88], [40, 100]];
const SIDE_PART: P[] = [[160, 98], [138, 76], [106, 60], [74, 52], [60, 62], [46, 80], [40, 98]];
const SWEPT: P[] = [[160, 100], [146, 92], [118, 82], [88, 70], [62, 62], [48, 76], [40, 98]];

const STYLES: Style[] = [
  // 0 — chauve
  {},
  // 1 — rasé
  { front: { start: [37, 100], segs: [...TOP(94, 64, 70, 6, 0.6), { to: [163, 100] }, { to: [150, 70], q: [160, 74] }, { to: [50, 70], q: [100, 50] }, { to: [37, 100], q: [40, 74] }] }, shaved: true },
  // 2 — bol
  { front: shortCap(BOWL, 2, 4.6), flow: [100, 26], flowLen: 0.42 },
  // 3 — mèche sur le côté (épi sur le dessus)
  { front: shortCap(SWEPT, 2, 5, 104, [...TOP(92, 78, 90, 6, 2.6).slice(0, 4), { to: [120, 6], n: 1, d: 8, away: [100, 60] }, { to: [140, 20], n: 1, d: 3, away: [100, 92] }, { to: [172, 92], n: 2, d: 3, away: [100, 92] }]), flow: [150, 24], flowLen: 0.45 },
  // 4 — raie sur le côté
  { front: shortCap(SIDE_PART, 2, 4, 104, TOP(90, 78, 92, 8, 2.2)), flow: [70, 40], flowLen: 0.5 },
  // 5 — hérissé
  { front: shortCap([[160, 98], [140, 80], [100, 76], [60, 80], [40, 98]], 2, 4, 104, TOP(94, 76, 86, 11, 5.5, true)), flow: [100, 30], flowLen: 0.35 },
  // 6 — plaqué en arrière (banane)
  { front: { start: [32, 96], segs: [...TOP(88, 76, 94, 7, 2.2), { to: [167, 98], n: 1, d: 2, away: C }, { to: [150, 70], q: [162, 78] }, { to: [100, 56], n: 2, d: 3, away: [100, 100] }, { to: [50, 70], n: 2, d: 3, away: [100, 100] }, { to: [33, 98], q: [38, 78] }] }, flow: [100, 16], flowLen: 0.55 },
  // 7 — rideau
  { front: shortCap(CURTAIN, 1, 4.5), flow: [100, 40], flowLen: 0.5 },
  // 8 — frange droite
  { front: shortCap(BANGS, 3, 2.6, 106), flow: [100, 26], flowLen: 0.5 },
  // 9 — iroquois : côtés rasés + crête
  {
    front: { start: [37, 100], segs: [...TOP(94, 64, 70, 6, 0.6), { to: [163, 100] }, { to: [150, 70], q: [160, 74] }, { to: [50, 70], q: [100, 52] }, { to: [37, 100], q: [40, 74] }] },
    shaved: true,
  },
  // 10 — bouclé court
  { front: shortCap([[160, 100], [100, 80], [40, 100]], 3, 7, 108, TOP(90, 82, 92, 11, 6)), curls: [[76, 40], [112, 30], [140, 52], [60, 64], [100, 58]] },
  // 11 — bol + carré
  { front: longCap(BOWL, 2, 4.6, 166, { outX: 28, inX: 44, bottomN: 2, bottomD: 6 }), flow: [100, 26], flowLen: 0.4 },
  // 12 — carré avec raie
  { front: longCap(SIDE_PART, 2, 4, 166, { outX: 26, inX: 44, bottomN: 2, bottomD: 6 }), flow: [70, 40], flowLen: 0.45 },
  // 13 — mi-longs rideau
  { front: longCap(CURTAIN, 1, 4.5, 196, { outX: 24, inX: 46 }), back: [longBack(194)], flow: [100, 40], flowLen: 0.5 },
  // 14 — longs raie sur le côté
  { front: longCap(SIDE_PART, 2, 4, 224, { outX: 24, inX: 46, bottomN: 3, bottomD: 4 }), back: [longBack(222)], flow: [70, 40], flowLen: 0.5 },
  // 15 — longs frange droite
  { front: longCap(BANGS, 3, 2.6, 224, { outX: 26, inX: 44, bottomN: 3, bottomD: 3 }), back: [longBack(222)], flow: [100, 26], flowLen: 0.5 },
  // 16 — longs sur le côté (grosse mèche ondulée d'un côté)
  {
    front: { start: [28, 92], segs: [...TOP(92, 78, 90, 9, 2.4), { to: [180, 150], q: [184, 110] }, { to: [176, 214], n: 2, d: 7, away: [120, 180] }, { to: [150, 222], n: 1, d: 6, away: [160, 180] }, { to: [146, 130], q: [134, 176] }, { to: [150, 100], q: [150, 112] }, ...fringe(SWEPT.slice(1), 2, 5), { to: [44, 122], q: [36, 108] }, { to: [30, 160], q: [40, 140] }, { to: [26, 92], q: [20, 130] }] },
    back: [longBack(214)],
    flow: [150, 24],
    flowLen: 0.45,
  },
  // 17 — chignon sur le dessus
  { front: shortCap([[160, 98], [130, 70], [100, 62], [70, 70], [40, 98]], 1, 3, 104, TOP(92, 76, 88, 8, 1.6)), balls: [[100, 6, 24, 0]], flow: [100, 8], flowLen: 0.5 },
  // 18 — deux chignons
  { front: shortCap(SIDE_PART, 2, 4, 104, TOP(92, 76, 88, 8, 2)), balls: [[40, 24, 25, 0], [160, 24, 25, 0]], flow: [70, 40], flowLen: 0.45 },
  // 19 — couettes + frange droite
  {
    front: shortCap(BANGS, 3, 2.6, 108),
    back: [
      { start: [36, 104], segs: [{ to: [8, 124], q: [10, 100] }, { to: [10, 160], n: 2, d: 6, away: [30, 140] }, { to: [30, 168], n: 1, d: 5, away: [20, 150] }, { to: [40, 112], q: [44, 140] }] },
      { start: [164, 104], segs: [{ to: [192, 124], q: [190, 100] }, { to: [190, 160], n: 2, d: 6, away: [170, 140] }, { to: [170, 168], n: 1, d: 5, away: [180, 150] }, { to: [160, 112], q: [156, 140] }] },
    ],
    ties: [[36, 106], [164, 106]],
    flow: [100, 26],
    flowLen: 0.5,
  },
  // 20 — queue de cheval, mèche sur le côté
  {
    front: shortCap(SWEPT, 2, 5),
    back: [{ start: [140, 26], segs: [{ to: [186, 60], q: [178, 24] }, { to: [192, 140], n: 3, d: 6, away: [160, 100] }, { to: [176, 170], n: 1, d: 5, away: [170, 140] }, { to: [164, 66], q: [176, 110] }] }],
    ties: [[152, 30]],
    flow: [150, 24],
    flowLen: 0.45,
  },
  // 21 — afro
  { front: { start: [100, 66], segs: [{ to: [52, 84], n: 3, d: 6, away: [100, 30] }, { to: [40, 120], n: 2, d: 5, away: [100, 100] }, ...bumpy(arc(100, 84, 94, 90, 150, 390, 18), 8, [100, 84]), { to: [158, 84], n: 2, d: 5, away: [100, 100] }, { to: [100, 66], n: 3, d: 6, away: [100, 30] }] }, curls: [[60, 30], [100, 16], [140, 30], [30, 70], [170, 70], [24, 110], [176, 110]] },
  // 22 — longs bouclés
  {
    front: { start: [100, 64], segs: [{ to: [52, 86], n: 3, d: 6, away: [100, 30] }, { to: [46, 150], n: 3, d: 6, away: [100, 120] }, { to: [40, 214], n: 3, d: 6, away: [100, 180] }, ...bumpy([[40, 214], [20, 200], [12, 160], [14, 120], [20, 80], [34, 46], [60, 22], [100, 12], [140, 22], [166, 46], [180, 80], [186, 120], [188, 160], [180, 200], [160, 214]], 7, [100, 110]), { to: [154, 150], n: 3, d: 6, away: [100, 120] }, { to: [148, 86], n: 3, d: 6, away: [100, 120] }, { to: [100, 64], n: 3, d: 6, away: [100, 30] }] },
    back: [longBack(214, 18, 6, 7)],
    curls: [[70, 34], [130, 34], [28, 120], [172, 120], [26, 180], [174, 180]],
  },
  // 23 — carré rideau
  { front: longCap(CURTAIN, 1, 4.5, 166, { outX: 26, inX: 44, bottomN: 2, bottomD: 6 }), flow: [100, 40], flowLen: 0.45 },
  // 24 — courts ondulés : volume bouclé qui s'arrête à la mâchoire
  {
    front: { start: [100, 62], segs: [{ to: [52, 86], n: 3, d: 6, away: [100, 30] }, { to: [46, 146], n: 2, d: 6, away: [100, 120] }, ...bumpy([[46, 146], [26, 160], [14, 130], [16, 92], [28, 56], [56, 26], [100, 14], [144, 26], [172, 56], [184, 92], [186, 130], [174, 160], [154, 146]], 7, [100, 100]), { to: [148, 86], n: 2, d: 6, away: [100, 120] }, { to: [100, 62], n: 3, d: 6, away: [100, 30] }] },
    back: [longBack(160, 20, 4, 6)],
    curls: [[66, 34], [134, 34], [100, 24], [26, 110], [174, 110], [30, 148], [170, 148]],
  },
];

export const HAIR2D_COUNT = STYLES.length;

/**
 * Couches de la coiffure n° `s` : `back` (derrière la tête), `front` (par-dessus le visage),
 * `shadow` (ombre de la frange, à découper sur le visage).
 */
export function hair2d(s: number, color: string, skin: string, id: string): { back: string; front: string; shadow: string } {
  const st = STYLES[s] ?? STYLES[0];
  if (!st.front && !st.back) return { back: '', front: '', shadow: '' };
  const fill = st.shaved ? mixC(color, skin, 0.42) : color;
  const line = st.shaved ? mixC(shadeC(fill, -0.45), INK, 0.3) : mixC(shadeC(color, -0.6), INK, 0.55);
  const dark = shadeC(color, -0.22);
  const light = shadeC(color, 0.32);
  const stroke = `stroke="${line}" stroke-width="2.3" stroke-linejoin="round"`;

  let back = '';
  for (const b of st.back ?? []) back += `<path d="${trace(b.start, b.segs).d}" fill="${dark}" ${stroke}/>`;
  for (const [cx, cy, r, front] of st.balls ?? []) if (!front) back += ballSvg(cx, cy, r, fill, line, dark);
  for (const [x, y] of st.ties ?? []) back += `<ellipse cx="${x}" cy="${y}" rx="6" ry="8" fill="${shadeC(color, -0.45)}" stroke="${line}" stroke-width="1.6"/>`;

  let front = '';
  let shadow = '';
  if (st.front) {
    const { d, cusps } = trace(st.front.start, st.front.segs);
    // Ombre de la frange : seulement sur le front
    shadow = `<clipPath id="${id}fs"><rect x="-60" y="-60" width="320" height="164"/></clipPath><path d="${d}" transform="translate(0 5)" fill="#000" fill-opacity=".1" clip-path="url(#${id}fs)"/>`;
    front += `<path d="${d}" fill="${fill}" ${stroke}/>`;
    // Traits de mèches : des creux de la frange vers la raie / le sommet
    if (st.flow) {
      const [fx, fy] = st.flow;
      const k = st.flowLen ?? 0.45;
      let lines = '';
      for (const c of cusps) {
        if (c[1] < 40 || c[1] > 104) continue;
        const end: P = [c[0] + (fx - c[0]) * k, c[1] + (fy - c[1]) * k];
        const ctrl: P = [c[0] + (fx - c[0]) * k * 0.4 + (c[0] < 100 ? -3 : 3), c[1] + (fy - c[1]) * k * 0.5];
        lines += `M${pt(c)}Q${pt(ctrl)} ${pt(end)}`;
      }
      front += `<path d="${lines}" fill="none" stroke="${line}" stroke-width="1.7" stroke-linecap="round" stroke-opacity=".85"/>`;
    }
    if (st.curls) {
      let c2 = '';
      for (const [x, y] of st.curls) c2 += `M${x - 7} ${y + 2}Q${x - 6} ${y - 7} ${x + 1} ${y - 6}Q${x + 7} ${y - 4} ${x + 5} ${y + 3}`;
      front += `<path d="${c2}" fill="none" stroke="${line}" stroke-width="1.7" stroke-linecap="round"/>`;
    }
    if (st.shaved) {
      // Crête de l'iroquois
      if (s === 9) {
        const crest = trace([82, 68], [{ to: [74, 40], q: [74, 56] }, ...bumpy([[74, 40], [70, 14], [84, -4], [100, -14], [118, -8], [128, 10], [126, 36]], 5, [100, 36]), { to: [118, 68], q: [128, 56] }, { to: [82, 68], q: [100, 62] }]);
        front += `<path d="${crest.d}" fill="${color}" ${stroke}/>`;
        front += `<path d="M90 60Q84 30 92 6M104 58Q104 30 112 -2M114 58Q120 36 122 16" fill="none" stroke="${line}" stroke-width="1.6" stroke-linecap="round"/>`;
        front += `<path d="M93 20Q98 8 106 4" fill="none" stroke="${light}" stroke-width="3" stroke-linecap="round" stroke-opacity=".7"/>`;
      }
    } else {
      // Reflets
      front += `<path d="M66 24Q82 14 98 13M114 15Q124 16 132 22" fill="none" stroke="${light}" stroke-width="3" stroke-linecap="round" stroke-opacity=".45"/>`;
    }
  }
  for (const [cx, cy, r, f] of st.balls ?? []) if (f) front += ballSvg(cx, cy, r, fill, line, dark);
  return { back, front, shadow };
}

/** Chignon : boule avec spirale de mèches. */
function ballSvg(cx: number, cy: number, r: number, fill: string, line: string, dark: string): string {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${line}" stroke-width="2.3"/>` +
    `<path d="M${cx - r * 0.55} ${cy + r * 0.2}Q${cx - r * 0.5} ${cy - r * 0.6} ${cx + r * 0.1} ${cy - r * 0.55}Q${cx + r * 0.65} ${cy - r * 0.3} ${cx + r * 0.45} ${cy + r * 0.25}Q${cx + r * 0.2} ${cy + r * 0.6} ${cx - r * 0.15} ${cy + r * 0.35}" fill="none" stroke="${line}" stroke-width="1.6" stroke-linecap="round"/>` +
    `<path d="M${cx - r * 0.75} ${cy + r * 0.55}Q${cx} ${cy + r * 1.05} ${cx + r * 0.75} ${cy + r * 0.55}" fill="none" stroke="${dark}" stroke-width="3" stroke-opacity=".6"/>`;
}
