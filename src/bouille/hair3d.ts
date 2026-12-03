import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FACE_SHAPES } from './render';

/**
 * Coiffures 3D de la Bouille, d'après les planches de docs/bouille-refs (03 à 06) :
 * une masse épaisse et gonflée, bord arrondi qui rentre sous la mèche, lisière en grosses mèches rondes,
 * relief de mèches avec sillons assombris (couleurs de sommets), et des volumes (pointes, crête, chignons,
 * queues, boucles). Une coiffure par numéro (même ordre que les planches : 1 à 12 courtes, 13 à 23 longues).
 * Repère identique à three3d.ts : 1 unité = 62 px du dessin 2D, y = (100 − ySvg) / 62, visage vers +z.
 */

const S = 62;
const TOP = 26;
const HANG = 112; // sous cette hauteur, les cheveux tombent droit au lieu de suivre la mâchoire
const FRONT_DEPTH = 0.8;
const BACK_DEPTH = 0.93;
const D = Math.PI / 180;
const toY = (ySvg: number) => (100 - ySvg) / S;

const sm = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const gauss = (x: number, w: number) => Math.exp(-(x * x) / (2 * w * w));
const frac = (x: number) => x - Math.floor(x);
/** Profil d'une mèche ronde : 0 entre deux mèches, 1 au milieu (demi-cercle). */
const round01 = (x: number) => Math.sqrt(Math.max(0, 1 - (2 * frac(x) - 1) ** 2));

function headHalfWidth(ySvg: number, shape: number): number {
  const [cw] = FACE_SHAPES[shape] ?? FACE_SHAPES[0];
  if (ySvg <= 92) return 62 * Math.sqrt(Math.max(0, 1 - ((92 - ySvg) / 66) ** 2));
  const t = Math.min(1, (ySvg - 92) / 36);
  return 62 + (cw - 62) * t * t * (3 - 2 * t);
}

/** Demi-largeur de la tête jusqu'au menton (même forme que la coque de three3d.ts). */
function fullHalfWidth(ySvg: number, shape: number): number {
  const [cw, jw, cy, round] = FACE_SHAPES[shape] ?? FACE_SHAPES[0];
  if (ySvg <= 128) return headHalfWidth(ySvg, shape);
  const s = Math.min(1, (ySvg - 128) / (cy - 128));
  const base = cw + (jw - cw) * s ** 1.3;
  const close = Math.max(0, 1 - s ** (2 + round * 4)) ** (0.5 + 0.3 * round);
  return base * close;
}

/** Surface du crâne : le suit puis tombe droit (légèrement évasée) sous HANG. */
export class Scalp {
  /** `hug` : suit l'arrondi de la tête jusqu'à la nuque (cheveux courts) au lieu de tomber droit sous l'oreille */
  constructor(private shape: number, private hug = false) {}
  hugging(): Scalp {
    return new Scalp(this.shape, true);
  }
  radius(ySvg: number): number {
    const y = Math.max(TOP + 0.6, ySvg);
    if (this.hug && y > HANG) return Math.max(0.15, fullHalfWidth(y, this.shape) / S);
    if (y <= HANG) return headHalfWidth(y, this.shape) / S;
    return (headHalfWidth(HANG, this.shape) / S) * (1 + (y - HANG) / 700);
  }
  /** Point à l'angle θ (0 = face, ±π/2 = côtés, π = dos), hauteur ySvg, décollé de `lift` (fraction du rayon). */
  point(th: number, ySvg: number, lift: number): THREE.Vector3 {
    const r = this.radius(ySvg) * (1 + lift);
    const c = Math.cos(th);
    const d = c >= 0 ? FRONT_DEPTH : BACK_DEPTH;
    const top = Math.max(0, (80 - ySvg) / 54);
    const depth = d + (1 - d) * top * 0.5 + lift * 0.4 * (1 - top);
    return new THREE.Vector3(r * Math.sin(th), toY(ySvg) + lift * 0.55 * top, r * c * depth);
  }
  normal(th: number, ySvg: number): THREE.Vector3 {
    const e = 0.01;
    const a = this.point(th + e, ySvg, 0).sub(this.point(th - e, ySvg, 0));
    const b = this.point(th, ySvg + 1, 0).sub(this.point(th, ySvg - 1, 0));
    const n = new THREE.Vector3().crossVectors(b, a).normalize();
    const p = this.point(th, ySvg, 0);
    if (n.dot(new THREE.Vector3(p.x, Math.max(0, p.y - 0.2), p.z)) < 0) n.negate();
    return n;
  }
}

// ---------- Masse de cheveux ----------

/** Relief en un point : hauteur ajoutée (fraction du rayon) et creux (0 sur une mèche, 1 dans un sillon). */
type Relief = (deg: number, y: number) => { h: number; g: number };

interface MassSpec {
  /** Lisière (ySvg) selon l'angle en degrés (−180..180, 0 = face) */
  edge: (deg: number) => number;
  /** Épaisseur de la masse (fraction du rayon) selon l'angle et la hauteur */
  vol: (deg: number, y: number) => number;
  relief?: Relief;
  /** Décollement de la face intérieure (posée sur le crâne) */
  inner?: number;
  /** Part de la hauteur où le bord s'arrondit vers l'intérieur */
  rim?: number;
  /** Assombrit (< 1) la masse (fond sous les boucles) */
  tint?: number;
  /** Cheveux rasés : part de la couleur de peau mélangée à celle des cheveux (appliquée par three3d.ts) */
  skin?: number;
}

/** Masse de cheveux : face extérieure gonflée + face intérieure, réunies par un bord arrondi. */
function mass(sc: Scalp, spec: MassSpec): THREE.BufferGeometry {
  const R = 84;
  const C = 216;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const inner = spec.inner ?? 0.015;
  const rim = spec.rim ?? 0.16;
  for (const layer of [0, 1]) {
    for (let i = 0; i <= R; i++) {
      const t = i / R;
      for (let j = 0; j < C; j++) {
        const deg = -180 + (360 * j) / C;
        const th = deg * D;
        const e = spec.edge(deg);
        const y = TOP + (e - TOP) * (1 - Math.cos((t * Math.PI) / 2));
        const rl = spec.relief ? spec.relief(deg, y) : { h: 0, g: 0 };
        // Bord arrondi : l'extérieur rejoint l'intérieur en quart de cercle
        const k = Math.max(0, (t - (1 - rim)) / rim);
        const out = spec.vol(deg, y) + rl.h * (1 - k * 0.6);
        const l = layer ? inner : inner + (out - inner) * Math.sqrt(Math.max(0, 1 - k * k));
        const p = sc.point(th, y, l);
        pos.push(p.x, p.y, p.z);
        const shadeK = layer ? 0.62 : (spec.tint ?? 1) * (1 - 0.32 * Math.pow(rl.g, 1.6) - 0.12 * k * k);
        col.push(shadeK, shadeK, shadeK);
      }
    }
  }
  const at = (layer: number, i: number, j: number) => layer * (R + 1) * C + i * C + ((j + C) % C);
  for (let i = 0; i < R; i++) {
    for (let j = 0; j < C; j++) {
      idx.push(at(0, i, j), at(0, i + 1, j), at(0, i, j + 1), at(0, i, j + 1), at(0, i + 1, j), at(0, i + 1, j + 1));
      idx.push(at(1, i, j), at(1, i, j + 1), at(1, i + 1, j), at(1, i, j + 1), at(1, i + 1, j + 1), at(1, i + 1, j));
    }
  }
  for (let j = 0; j < C; j++) idx.push(at(0, R, j), at(1, R, j), at(0, R, j + 1), at(0, R, j + 1), at(1, R, j), at(1, R, j + 1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (spec.skin) g.userData.skin = spec.skin;
  return g;
}

// ---------- Lisières et reliefs ----------

/**
 * Lisière : devant (`front(deg)`), puis tempes / côtés (`side`), puis dos (`back`).
 * `frontW` : demi-largeur (degrés) de la partie avant ; `sideW` : où commence le dos.
 */
function edgeOf(front: (deg: number) => number, side: number, back: number, frontW = 48, sideW = 105, soft = 22): (deg: number) => number {
  return (deg) => {
    const a = Math.abs(deg);
    const v = mix(front(deg), side, sm(frontW, frontW + soft, a));
    return mix(v, back, sm(sideW, sideW + 35, a));
  };
}
/** Grosses mèches rondes au bord : `amp` px, une mèche tous les `period` degrés. */
const lobes = (deg: number, period: number, amp: number, phase = 0) => amp * 1.7 * round01((deg + phase) / period);

/** Mèches rondes dans le sens de `flow` (une mèche par unité de u) ; `fade(y)` : où le relief existe. */
function clumps(flow: (deg: number, y: number) => number, amp: number, fade: (y: number) => number = () => 1): Relief {
  return (deg, y) => {
    const r = round01(flow(deg, y));
    const b = Math.pow(r, 0.55);
    const f = fade(y);
    return { h: amp * 1.7 * b * f, g: Math.pow(1 - r, 0.9) * f };
  };
}
/** Boucles : bosses rondes en quinconce, de `size` px. */
function curls(size: number, amp: number, fade: (y: number) => number = () => 1): Relief {
  return (deg, y) => {
    const X = (deg * 1.15) / size;
    const Y = y / (size * 0.86);
    let best = 9;
    const r0 = Math.round(Y);
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      const sh = r % 2 ? 0.5 : 0;
      const c = Math.round(X - sh) + sh;
      best = Math.min(best, Math.hypot(X - c, (Y - r) * 0.95));
    }
    const b = Math.sqrt(Math.max(0, 1 - (best / 0.62) ** 2));
    const f = fade(y);
    return { h: amp * b * f, g: Math.min(1, Math.pow(1 - b, 1.2) * 1.2) * f };
  };
}
const add = (...rs: Relief[]): Relief => (deg, y) => {
  let h = 0;
  let g = 0;
  for (const r of rs) {
    const v = r(deg, y);
    h += v.h;
    g = Math.max(g, v.g);
  }
  return { h, g };
};
/** Volume habituel : gonflé sur le dessus, un peu moins sur les côtés. */
const puff = (base: number, top = 0.06) => (_deg: number, y: number) => base + (top + 0.04) * gauss(y - 36, 24);

// ---------- Pièces en volume ----------

function withColor(g: THREE.BufferGeometry, shadeK = 1): THREE.BufferGeometry {
  const n = g.getAttribute('position').count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(shadeK), 3));
  return g;
}

/** Tube effilé le long d'un chemin (mèches libres, pointes, queues). */
function tube(points: THREE.Vector3[], up: THREE.Vector3, width: (t: number) => number, thick: (t: number) => number, seg = 14): THREE.BufferGeometry {
  const n = points.length;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const dir = points[Math.min(n - 1, i + 1)].clone().sub(points[Math.max(0, i - 1)]).normalize();
    const nrm = up.clone().sub(dir.clone().multiplyScalar(up.dot(dir))).normalize();
    const side = new THREE.Vector3().crossVectors(nrm, dir).normalize();
    const w = width(t);
    const h = thick(t);
    for (let k = 0; k < seg; k++) {
      const a = (2 * Math.PI * k) / seg;
      const p = points[i].clone().addScaledVector(side, Math.cos(a) * w).addScaledVector(nrm, Math.sin(a) * h);
      pos.push(p.x, p.y, p.z);
      // Sillon sombre le long du milieu des grosses mèches (effet de deux mèches serrées)
      const s = 1 - 0.18 * Math.pow(Math.abs(Math.cos(a)), 6);
      col.push(s, s, s);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < seg; k++) {
      const a = i * seg + k;
      const b = i * seg + ((k + 1) % seg);
      idx.push(a, b, a + seg, b, b + seg, a + seg);
    }
  }
  const c0 = pos.length / 3;
  pos.push(points[0].x, points[0].y, points[0].z, points[n - 1].x, points[n - 1].y, points[n - 1].z);
  col.push(1, 1, 1, 1, 1, 1);
  for (let k = 0; k < seg; k++) {
    idx.push(c0, k, (k + 1) % seg);
    const l = (n - 1) * seg;
    idx.push(c0 + 1, l + ((k + 1) % seg), l + k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Mèche épaisse le long d'une courbe passant par `pts` : ronde au départ, effilée (ou arrondie) au bout. */
function lock(pts: THREE.Vector3[], w: number, h: number, up: THREE.Vector3, tip = 0.15, N = 30): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const p = curve.getSpacedPoints(N - 1);
  const shape = (t: number) => Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)))) * (1 - t * (1 - tip));
  return tube(p, up, (t) => w * shape(t), (t) => h * shape(t));
}
/** Boule de cheveux (chignon, boucle, couette ronde), avec un relief de mèches en spirale. */
function ball(c: THREE.Vector3, r: number, swirl = true): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, 40, 28);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const col: number[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const lon = Math.atan2(v.z, v.x);
    const lat = Math.asin(Math.max(-1, Math.min(1, v.y / r)));
    const u = swirl ? (lon / (2 * Math.PI)) * 5 + lat * 1.2 : 0;
    const b = swirl ? Math.pow(round01(u), 0.55) : 1;
    v.multiplyScalar(1 + 0.07 * b);
    pos.setXYZ(i, v.x + c.x, v.y + c.y, v.z + c.z);
    const s = 1 - 0.4 * Math.pow(1 - b, 2.2);
    col.push(s, s, s);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
/**
 * Nuage de boucles (bouclés, afro) : des boules posées sur le crâne au-dessus de la lisière, fusionnées en une pièce.
 * Chaque boule a son propre contour : la silhouette devient bosselée comme sur les planches.
 * `lift(deg, y)` : décollement des centres ; `r(deg, y)` : rayon des boules.
 */
function curlCloud(sc: Scalp, edge: (deg: number) => number, lift: (deg: number, y: number) => number, r: (deg: number, y: number) => number, step = 15): THREE.BufferGeometry {
  const balls: THREE.BufferGeometry[] = [];
  let row = 0;
  for (let y = TOP + 2; y < 240; y += step * 0.8, row++) {
    const circ = 2 * Math.PI * sc.radius(y) * S;
    const n = Math.max(1, Math.round(circ / (step * 1.05)));
    for (let k = 0; k < n; k++) {
      const deg = -180 + (360 * (k + (row % 2 ? 0.5 : 0))) / n;
      if (y > edge(deg) - 2) continue;
      const rr = r(deg, y);
      const c = sc.point(deg * D, y, lift(deg, y));
      const g = new THREE.SphereGeometry(rr * (0.92 + 0.16 * frac(Math.sin(k * 12.9898 + row * 78.233) * 43758.5)), 18, 12);
      g.translate(c.x, c.y, c.z);
      balls.push(withColor(g, 1));
    }
  }
  const merged = mergeGeometries(balls, false)!;
  balls.forEach((b) => b.dispose());
  return merged;
}

interface PetalSpec {
  /** Lisière (ySvg) : les pointes des pétales s'arrêtent là */
  edge: (deg: number) => number;
  /** Rangées : hauteur ySvg du centre, nombre de pétales sur le tour */
  rows: [number, number][];
  /** Longueur, largeur, épaisseur (unités) des pétales */
  len: number;
  wid: number;
  thick: number;
  /** Décollement du crâne (fraction du rayon) et inclinaison des pointes vers l'extérieur (radians) */
  lift?: number;
  tilt?: number;
  /** Désordre : rotation et décalage aléatoires (0..1) */
  mess?: number;
  /** Décalage angulaire de chaque rangée (degrés) */
  twist?: number;
}

/**
 * Pétales (comme la sculpture Meshy de la Bouille de référence) : des mèches ovales posées en couronnes,
 * du sommet vers la lisière, qui se chevauchent comme des tuiles. Chaque pétale s'ombre comme une petite boule
 * (clair dessus, foncé dessous) et a son propre contour.
 */
function petals(sc: Scalp, spec: PetalSpec): THREE.BufferGeometry {
  const unit = new THREE.SphereGeometry(1, 20, 14);
  const up = unit.getAttribute('position') as THREE.BufferAttribute;
  const idx = unit.getIndex()!;
  const pos: number[] = [];
  const index: number[] = [];
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const v = new THREE.Vector3();
  spec.rows.forEach(([y, n], ri) => {
    for (let k = 0; k < n; k++) {
      const mess = spec.mess ?? 0.5;
      const deg = -180 + (360 * (k + (ri % 2 ? 0.5 : 0))) / n + (spec.twist ?? 0) * ri + rnd() * 6 * mess;
      const th = deg * D;
      const L = spec.len * (1 + 0.12 * rnd() * mess);
      // Le pétale descend vers la lisière ; on le raccourcit pour que sa pointe s'arrête au bord
      const tipY = y + (L * 0.5 * S) / 1.1;
      const e = spec.edge(deg);
      if (y > e - 4) continue;
      const scaleL = tipY > e ? Math.max(0.45, (e - y) / (tipY - y)) : 1;
      const c = sc.point(th, y, spec.lift ?? 0.1);
      const t = sc.point(th, y + 1.5, 0).sub(sc.point(th, y - 1.5, 0)).normalize();
      const nrm = sc.normal(th, y);
      // Rotation (désordre) autour de la normale, puis pointe un peu relevée vers l'extérieur
      const twist = rnd() * 0.35 * mess;
      const b0 = new THREE.Vector3().crossVectors(nrm, t).normalize();
      const T = t.clone().multiplyScalar(Math.cos(twist)).addScaledVector(b0, Math.sin(twist));
      // Moins relevées vers la nuque : elles épousent l'arrière de la tête
      const tilt = (spec.tilt ?? 0.2) * (0.8 + 0.4 * Math.max(0, rnd())) * (1 - 0.8 * sm(96, 136, y));
      const Tt = T.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(nrm, Math.sin(tilt)).normalize();
      const Nn = nrm.clone().sub(Tt.clone().multiplyScalar(nrm.dot(Tt))).normalize();
      const B = new THREE.Vector3().crossVectors(Nn, Tt).normalize();
      const half = (L * scaleL) / 2;
      const center = c.clone().addScaledVector(Tt, half * 0.55);
      const base = pos.length / 3;
      for (let i = 0; i < up.count; i++) {
        v.fromBufferAttribute(up, i);
        // Goutte : étroite à la racine (sous la rangée du dessus), ronde et pleine à la pointe
        const along = -v.y; // +1 = pointe
        const fat = 0.72 + 0.3 * (along + 1) / 2;
        const p = center.clone()
          .addScaledVector(Tt, along * half)
          .addScaledVector(B, v.x * spec.wid * 0.5 * fat)
          .addScaledVector(Nn, v.z * spec.thick * 0.5 * fat);
        pos.push(p.x, p.y, p.z);
      }
      for (let i = 0; i < idx.count; i++) index.push(base + idx.getX(i));
    }
  });
  unit.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return withColor(g, 1);
}

/** Élastique (queue, couettes) */
function tie(at: THREE.Vector3, axis: THREE.Vector3, r: number): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, r * 0.42, 12, 28);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis.clone().normalize()));
  g.translate(at.x, at.y, at.z);
  return withColor(g, 0.55);
}

// ---------- Coiffures ----------

type Parts = THREE.BufferGeometry[];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Cheveux longs qui tombent : lisière basse à l'arrière et sur les côtés, dégagée devant le visage. */
function longEdge(front: (deg: number) => number, length: number, frontW = 40) {
  return edgeOf(front, length - 8, length, frontW, 100, 16);
}

/** Les coiffures, numérotées comme dans l'app (0 = chauve). */
const STYLES: ((sc: Scalp) => Parts)[] = [
  // 0 — chauve
  () => [],
  // 1 — rasé : fine couche, lisière nette
  (sc) => [mass(sc, { edge: edgeOf((d) => 60 + 0.002 * d * d, 100, 150, 50, 105), vol: () => 0.035, inner: 0.01, rim: 0.3, skin: 0.45,
    relief: () => ({ h: 0, g: 0 }) })],
  // 2 — coupe au bol : frange droite en mèches rondes, côtés jusqu'aux oreilles
  (sc) => [mass(sc, { edge: edgeOf((d) => 72 + lobes(d, 14, 6, 7), 108, 154, 55, 108), vol: puff(0.17, 0.07),
    relief: clumps((d) => d / 14 + 0.5, 0.035, (y) => sm(30, 60, y)) })],
  // 3 — mèche sur le côté : grosses mèches en diagonale, épi qui se relève
  (sc) => [
    mass(sc, { edge: edgeOf((d) => 62 + 18 * sm(-40, 50, d) + lobes(d, 18, 7, 4), 104, 152, 50, 108), vol: puff(0.16, 0.08),
      relief: clumps((d, y) => (d + (y - 30) * 0.9) / 19, 0.045, (y) => sm(28, 55, y)) }),
    lock([sc.point(-15 * D, 30, 0.12), sc.point(-25 * D, 22, 0.32), sc.point(-40 * D, 24, 0.5)], 0.17, 0.12, V(0, 1, 0.3), 0.2),
  ],
  // 4 — raie sur le côté : dessus bombé, cheveux peignés vers le côté
  (sc) => [mass(sc, { edge: edgeOf((d) => 54 + 0.16 * Math.abs(d + 30) + lobes(d, 20, 4, 6), 104, 152, 52, 108), vol: (d, y) => 0.15 + 0.08 * gauss(y - 40, 18) * sm(-60, 0, d),
    relief: add(clumps((d, y) => (Math.abs(d + 35) + (y - 30) * 0.25) / 22, 0.03, (y) => sm(30, 60, y)), (d, y) => ({ h: -0.06 * gauss(d + 35, 2.5) * (1 - sm(25, 60, y)), g: gauss(d + 35, 2.5) * (1 - sm(25, 60, y)) })) })],
  // 5 — hérissé : base courte + grosses pointes
  (sc) => {
    const out: Parts = [mass(sc, { edge: edgeOf((d) => 62 + lobes(d, 13, 5), 102, 150, 50, 108), vol: puff(0.1, 0.04),
      relief: clumps((d) => d / 13, 0.03, (y) => sm(30, 60, y)) })];
    const spikes: [number, number, number, number][] = [
      // [θ°, ySvg, longueur, inclinaison vers l'avant]
      [-50, 50, 0.42, 0.5], [-25, 46, 0.5, 0.6], [0, 44, 0.52, 0.65], [25, 46, 0.5, 0.6], [50, 50, 0.42, 0.5],
      [-75, 46, 0.5, 0.1], [75, 46, 0.5, 0.1], [-35, 30, 0.6, 0.25], [0, 26, 0.62, 0.15], [35, 30, 0.6, 0.25],
      [-110, 34, 0.55, -0.2], [110, 34, 0.55, -0.2], [-150, 36, 0.55, -0.4], [150, 36, 0.55, -0.4], [180, 30, 0.55, -0.5],
    ];
    for (const [deg, y, len, fwd] of spikes) {
      const base = sc.point(deg * D, y, 0.06);
      const n = sc.normal(deg * D, y);
      const dir = n.clone().add(V(0, 0.55, fwd * 0.4)).normalize();
      const mid = base.clone().addScaledVector(dir, len * 0.45).add(V(0, 0.04, 0));
      const end = base.clone().addScaledVector(dir, len * 0.85).add(V(0, -0.02, 0));
      out.push(lock([base.clone().addScaledVector(dir, -0.1), mid, end], 0.3, 0.22, V(0, 0, 1), 0.02, 18));
    }
    return out;
  },
  // 6 — plaqué en arrière : lisse, banane au-dessus du front, sillons dans le sens de la tête
  (sc) => [mass(sc, { edge: edgeOf((d) => 50 + 0.05 * d * d / 10, 100, 150, 55, 108), vol: (d, y) => 0.14 + 0.1 * gauss(y - 44, 10) * gauss(d, 40),
    relief: clumps((d, y) => d / 16 + (y - 30) * 0.012, 0.025, (y) => sm(36, 60, y)), rim: 0.12 })],
  // 7 — rideau : raie au milieu, deux pans qui s'ouvrent
  (sc) => [mass(sc, { edge: edgeOf((d) => 58 + 0.38 * Math.abs(d) + lobes(Math.abs(d), 16, 5, 8), 106, 152, 52, 108), vol: puff(0.16, 0.06),
    relief: add(clumps((d, y) => (Math.abs(d) + (y - 30) * 0.7) / 16, 0.04, (y) => sm(28, 56, y)), (d, y) => ({ h: -0.07 * gauss(d, 3) * (1 - sm(30, 70, y)), g: gauss(d, 3) * (1 - sm(30, 70, y)) })) })],
  // 8 — frange droite : frange épaisse au ras des sourcils
  (sc) => [mass(sc, { edge: edgeOf((d) => 80 + lobes(d, 12, 3, 6), 110, 154, 58, 108), vol: puff(0.17, 0.06),
    relief: clumps((d) => d / 12, 0.03, (y) => sm(40, 75, y)) })],
  // 9 — iroquois : côtés rasés + crête de grosses mèches
  (sc) => {
    const out: Parts = [mass(sc, { edge: edgeOf(() => 52, 100, 150, 50, 105), vol: () => 0.03, inner: 0.01, rim: 0.3, skin: 0.5, relief: () => ({ h: 0, g: 0 }) })];
    const crest: [number, number, number][] = [[0, 54, 0.62], [0, 40, 0.68], [0, 28, 0.66], [180, 30, 0.6], [180, 46, 0.52], [180, 62, 0.42]];
    crest.forEach(([deg, y, len], i) => {
      const base = sc.point(deg * D, y, 0.02);
      const n = sc.normal(deg * D, y);
      const back = V(0, 0.15, -1);
      const tipPt = base.clone().addScaledVector(n, len).addScaledVector(back, i < 3 ? -0.12 + i * 0.1 : 0.25);
      out.push(lock([base.clone().addScaledVector(n, -0.06), base.clone().addScaledVector(n, len * 0.55).addScaledVector(back, 0.04), tipPt], 0.34, 0.14, V(1, 0, 0), 0.05, 20));
    });
    return out;
  },
  // 10 — bouclé court : la Bouille de référence (pétales en couronnes, comme la sculpture Meshy)
  (sc) => {
    const hs = sc.hugging();
    const edge = edgeOf(() => 86, 100, 150, 46, 100, 40);
    return [
      mass(hs, { edge: (d) => edge(d) - 10, vol: () => 0.12, tint: 0.65 }),
      petals(hs, { edge, rows: [[30, 4], [43, 8], [58, 10], [73, 12], [88, 13], [103, 12], [118, 10], [133, 8]], len: 0.7, wid: 0.44, thick: 0.28, lift: 0.12, tilt: 0.24, mess: 0.7, twist: 9 }),
    ];
  },
  // 11 — bol + carré au menton
  (sc) => [mass(sc, { edge: edgeOf((d) => 74 + lobes(d, 14, 5, 7), 168 + 0, 166, 52, 110, 12), vol: (d, y) => 0.17 + 0.06 * gauss(y - 38, 26) + 0.05 * sm(130, 165, y),
    relief: clumps((d) => d / 14 + 0.5, 0.035, (y) => sm(30, 60, y)), rim: 0.1 })],
  // 12 — carré avec raie sur le côté
  (sc) => [mass(sc, { edge: edgeOf((d) => 56 + 22 * sm(-30, 40, d) + lobes(d, 20, 5), 172, 168, 50, 110, 14), vol: (d, y) => 0.16 + 0.07 * gauss(y - 40, 20) + 0.05 * sm(140, 170, y),
    relief: clumps((d, y) => (Math.abs(d + 30) + (y - 30) * 0.3) / 20, 0.035, (y) => sm(30, 60, y)), rim: 0.1 })],
  // 13 — mi-longs avec rideau
  (sc) => [mass(sc, { edge: longEdge((d) => 58 + 0.4 * Math.abs(d) + lobes(Math.abs(d), 16, 5, 8), 196), vol: (d, y) => 0.16 + 0.05 * gauss(y - 40, 22) + 0.04 * sm(150, 195, y),
    relief: add(clumps((d, y) => (Math.abs(d) + (y - 30) * 0.5) / 17, 0.04, (y) => sm(28, 56, y)), (d, y) => ({ h: -0.07 * gauss(d, 3) * (1 - sm(30, 70, y)), g: gauss(d, 3) * (1 - sm(30, 70, y)) })), rim: 0.08 })],
  // 14 — longs raides, raie sur le côté
  (sc) => [mass(sc, { edge: longEdge((d) => 54 + 0.32 * Math.abs(d + 25) + lobes(d, 22, 4), 226), vol: (d, y) => 0.14 + 0.06 * gauss(y - 40, 18) * sm(-50, 0, d),
    relief: add(clumps((d, y) => (Math.abs(d + 25) + (y - 30) * 0.2) / 20, 0.03, (y) => sm(28, 60, y)), (d, y) => ({ h: -0.06 * gauss(d + 25, 2.5) * (1 - sm(25, 60, y)), g: gauss(d + 25, 2.5) * (1 - sm(25, 60, y)) })), rim: 0.06 })],
  // 15 — longs raides avec frange droite
  (sc) => [mass(sc, { edge: longEdge((d) => 80 + lobes(d, 12, 3, 6), 226, 44), vol: puff(0.15, 0.05),
    relief: clumps((d) => d / 13, 0.03, (y) => sm(40, 76, y)), rim: 0.06 })],
  // 16 — longs sur le côté : grosse mèche ondulée qui retombe d'un côté
  (sc) => {
    const out: Parts = [mass(sc, { edge: longEdge((d) => 58 + 26 * sm(-50, 30, d) + lobes(d, 20, 6), 214), vol: (d, y) => 0.16 + 0.08 * gauss(y - 40, 20) * sm(-40, 20, d),
      relief: clumps((d, y) => (d + (y - 30) * 0.6) / 20, 0.045, (y) => sm(28, 56, y)), rim: 0.07 })];
    out.push(lock([sc.point(30 * D, 50, 0.2), sc.point(62 * D, 100, 0.28), sc.point(55 * D, 150, 0.3), sc.point(70 * D, 200, 0.32)], 0.28, 0.16, V(1, 0, 0.6), 0.3));
    return out;
  },
  // 17 — chignon sur le dessus
  (sc) => {
    const out: Parts = [mass(sc, { edge: edgeOf((d) => 52 + lobes(d, 20, 3), 102, 150, 55, 108), vol: puff(0.11, 0.03),
      relief: clumps((d, y) => d / 14, 0.025, (y) => sm(30, 70, y)) })];
    const base = sc.point(150 * D, 28, 0.08);
    out.push(ball(base.clone().add(V(0, 0.2, -0.1)), 0.36));
    return out;
  },
  // 18 — deux chignons
  (sc) => {
    const out: Parts = [mass(sc, { edge: edgeOf((d) => 54 + 0.2 * Math.abs(d + 20) + lobes(d, 18, 4), 104, 152, 52, 108), vol: puff(0.13, 0.04),
      relief: clumps((d, y) => (Math.abs(d + 20) + (y - 30) * 0.3) / 18, 0.03, (y) => sm(30, 60, y)) })];
    for (const s of [-1, 1]) {
      const p = sc.point(s * 70 * D, 30, 0.1);
      const n = sc.normal(s * 70 * D, 30);
      out.push(ball(p.clone().addScaledVector(n, 0.2).add(V(0, 0.08, 0)), 0.3));
    }
    return out;
  },
  // 19 — couettes avec frange droite
  (sc) => {
    const out: Parts = [mass(sc, { edge: edgeOf((d) => 78 + lobes(d, 12, 3, 6), 108, 152, 58, 108), vol: puff(0.15, 0.05),
      relief: clumps((d) => d / 12, 0.03, (y) => sm(40, 76, y)) })];
    for (const s of [-1, 1]) {
      const root = sc.point(s * 100 * D, 100, 0.14);
      out.push(tie(root.clone().add(V(s * 0.04, 0, 0)), V(s, 0, 0), 0.11));
      out.push(lock([root, root.clone().add(V(s * 0.3, -0.06, -0.02)), root.clone().add(V(s * 0.48, -0.5, 0)), root.clone().add(V(s * 0.4, -1.05, 0.04))], 0.27, 0.24, V(s, 0, 0.3), 0.5));
    }
    return out;
  },
  // 20 — queue de cheval haute, mèche sur le côté
  (sc) => {
    const out: Parts = [mass(sc, { edge: edgeOf((d) => 60 + 20 * sm(-40, 40, d) + lobes(d, 18, 6), 104, 146, 50, 108), vol: puff(0.14, 0.05),
      relief: clumps((d, y) => (d + (y - 30) * 0.7) / 18, 0.04, (y) => sm(28, 60, y)) })];
    const root = sc.point(140 * D, 30, 0.14);
    out.push(tie(root.clone().add(V(0.02, 0.02, -0.04)), V(0.5, 0.4, -1), 0.13));
    out.push(lock([root.clone().add(V(-0.04, 0, 0.06)), root.clone().add(V(0.25, 0.14, -0.3)), root.clone().add(V(0.55, -0.4, -0.38)), root.clone().add(V(0.5, -1.2, -0.25))], 0.32, 0.28, V(1, 0.2, -0.6), 0.45));
    return out;
  },
  // 21 — afro
  (sc) => {
    const edge = edgeOf((d) => 62 + 0.012 * d * d, 150, 156, 62, 110, 30);
    // Grande boule : très décollé partout, moins juste au-dessus du visage
    const lift = (d: number, y: number) => 0.5 * (1 - 0.6 * (1 - sm(28, 70, Math.abs(d))) * sm(40, 64, y)) * (1 - 0.35 * sm(120, 156, y)) + 0.1;
    return [mass(sc, { edge, vol: (d, y) => lift(d, y) * 0.9, tint: 0.75, rim: 0.24 }), curlCloud(sc, edge, lift, () => 0.26, 19)];
  },
  // 22 — longs bouclés
  (sc) => {
    const edge = longEdge(() => 62, 214, 40);
    return [mass(sc, { edge, vol: (d, y) => 0.14 + 0.06 * sm(120, 200, y), tint: 0.8, rim: 0.1 }), curlCloud(sc, edge, (d, y) => 0.16 + 0.1 * sm(110, 200, y), (d, y) => 0.19 + 0.03 * sm(120, 200, y), 16)];
  },
  // 23 — carré avec rideau
  (sc) => [mass(sc, { edge: edgeOf((d) => 58 + 0.4 * Math.abs(d) + lobes(Math.abs(d), 16, 5, 8), 170, 166, 46, 110, 14), vol: (d, y) => 0.16 + 0.06 * gauss(y - 40, 22) + 0.05 * sm(140, 170, y),
    relief: add(clumps((d, y) => (Math.abs(d) + (y - 30) * 0.6) / 17, 0.04, (y) => sm(28, 56, y)), (d, y) => ({ h: -0.07 * gauss(d, 3) * (1 - sm(30, 70, y)), g: gauss(d, 3) * (1 - sm(30, 70, y)) })), rim: 0.1 })],
];

export const HAIR_COUNT = STYLES.length;

/** Pièces de la coiffure n° `style` pour la forme de visage `shape`. Toutes ont des couleurs de sommets (ombres des sillons). */
export function buildHairGeometries(style: number, shape: number): THREE.BufferGeometry[] {
  const make = STYLES[style] ?? STYLES[0];
  return make(new Scalp(shape));
}
