import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Accessoires de tête en 3D, construits avec les mêmes proportions que le dessin (hats.ts) : 1 unité = demi-largeur
 * de la tête au bord du chapeau, y vers le haut depuis ce bord. Les couleurs passent par des « tons » que v2.ts remplit.
 */
export const HAT_TONES = ['main', 'dark', 'light', 'white', 'gold', 'accent'] as const;
export type HatTone = (typeof HAT_TONES)[number];

type Piece = [THREE.BufferGeometry, HatTone];

const lathe = (points: [number, number][], n = 48) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), n);
/** Courbe lisse passant par les points d'un profil */
function smooth(points: [number, number][], n = 28): [number, number][] {
  return new THREE.CatmullRomCurve3(points.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal').getPoints(n).map((p) => [p.x, p.y]);
}
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
const ball = (r: number, x: number, y: number, z: number, n = 14) => at(new THREE.SphereGeometry(r, n, Math.round(n * 0.7)), x, y, z);
/** Bande autour du chapeau : rayon r0 en y0 à r1 en y1, un peu bombée */
const band = (r0: number, y0: number, r1: number, y1: number) => lathe([[r0 - 0.03, y0], [r0 + 0.035, y0], [r1 + 0.035, y1], [r1 - 0.03, y1]]);

function flower(r: number, a: number, y: number, main: HatTone, dist = 1.06): Piece[] {
  const place = (g: THREE.BufferGeometry) => at(g, 0, 0, dist).applyMatrix4(new THREE.Matrix4().makeRotationY(a)).translate(0, y, 0);
  const petals = [0, 1, 2, 3, 4].map((i): Piece => {
    const b = (i * 2 * Math.PI) / 5 + Math.PI / 2;
    const g = new THREE.SphereGeometry(r * 0.55, 10, 8);
    g.scale(1, 1, 0.55).translate(Math.cos(b) * r * 0.62, Math.sin(b) * r * 0.62, 0);
    return [place(g), main];
  });
  const heart = new THREE.SphereGeometry(r * 0.4, 10, 8);
  heart.translate(0, 0, r * 0.28);
  return [...petals, [place(heart), 'gold']];
}

function star(r: number, a: number, y: number, dist: number, tilt: number): Piece {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const b = (i * Math.PI) / 5 + Math.PI / 2;
    const q = i % 2 ? r * 0.45 : r;
    if (i) s.lineTo(Math.cos(b) * q, Math.sin(b) * q);
    else s.moveTo(Math.cos(b) * q, Math.sin(b) * q);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false });
  g.rotateX(tilt).translate(0, 0, dist).rotateY(a).translate(0, y, 0);
  return [g, 'gold'];
}

function build(s: number): Piece[] {
  switch (s) {
    case 1: {
      const body = lathe(smooth([[0.96, 0], [1.08, 0.1], [1.36, 0.34], [1.3, 0.62], [0.86, 0.84], [0.3, 0.9], [0, 0.9]]));
      const stem = at(new THREE.CylinderGeometry(0.035, 0.05, 0.2, 10), 0, 0.98, 0, 0, 0, 0.25);
      return [[body.rotateZ(-0.09).translate(0.05, 0.03, 0), 'main'], [stem, 'dark'], [band(0.99, -0.08, 1, 0.1), 'dark']];
    }
    case 2: {
      const dome = lathe(smooth([[1.01, -0.04], [1.02, 0.25], [0.88, 0.62], [0.5, 0.88], [0, 0.95]]));
      // Visière : demi-disque bombé vers l'avant
      const visor = new THREE.CylinderGeometry(1, 1, 0.07, 40, 1, false, -Math.PI / 2, Math.PI);
      visor.scale(0.88, 1, 0.72).rotateX(0.24).translate(0, 0.0, 0.72);
      return [[dome, 'main'], [visor, 'dark'], [ball(0.09, 0, 0.95, 0), 'dark'], [at(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 24), 0, 0.42, 1.0, Math.PI / 2 - 0.32), 'white'],
        star(0.13, 0, 0.42, 1.035, -0.32)];
    }
    case 3: {
      const dome = lathe(smooth([[1, 0.05], [1, 0.3], [0.86, 0.64], [0.48, 0.86], [0, 0.92]]));
      const cuff = lathe(smooth([[0.98, -0.1], [1.1, -0.06], [1.12, 0.1], [1.09, 0.24], [0.98, 0.27]], 16));
      const ribs = Array.from({ length: 26 }, (_, i): Piece => {
        const a = (i / 26) * Math.PI * 2;
        return [at(new THREE.CapsuleGeometry(0.035, 0.2, 3, 6), Math.sin(a) * 1.115, 0.08, Math.cos(a) * 1.115), 'light'];
      });
      const zig = Array.from({ length: 24 }, (_, i): Piece => {
        const a = ((i + 0.5) / 24) * Math.PI * 2;
        const g = new THREE.CapsuleGeometry(0.032, 0.31, 3, 6);
        g.rotateZ(i % 2 ? 0.75 : -0.75).rotateX(-0.28).translate(0, 0.46, 0.985).rotateY(a);
        return [g, 'white'];
      });
      return [[dome, 'main'], [cuff, 'light'], ...ribs, ...zig, [ball(0.25, 0, 1.06, 0, 18), 'white']];
    }
    case 4: {
      const vine = new THREE.TorusGeometry(1.03, 0.035, 8, 60).rotateX(Math.PI / 2);
      const out: Piece[] = [[vine, 'accent']];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        out.push(...flower(i % 2 ? 0.16 : 0.22, a, 0, i % 2 ? 'white' : 'main'));
        for (const m of [-1, 1]) {
          const leaf = new THREE.SphereGeometry(0.1, 8, 6);
          leaf.scale(1.5, 0.7, 0.35).rotateZ(m * 0.7).translate(0, m * 0.1, 1.05).rotateY(a + Math.PI / 14);
          out.push([leaf, 'accent']);
        }
      }
      for (const [g] of out) g.rotateX(0.14);
      return out;
    }
    case 5: {
      const parts: Piece[] = [[lathe([[0.54, 0.3], [0.52, 0.34], [0.03, 1.52], [0, 1.53]]), 'main'], [band(0.55, 0.26, 0.52, 0.38), 'gold']];
      const dots: [number, number, HatTone][] = [[-0.5, 0.52, 'gold'], [0.35, 0.56, 'white'], [-0.1, 0.8, 'gold'], [0.7, 0.92, 'gold'], [-0.7, 0.98, 'white'], [0.2, 1.12, 'white'], [1.5, 0.6, 'gold'], [2.4, 0.7, 'white'], [3.3, 0.55, 'gold'], [4.3, 0.75, 'white'], [2.9, 1.0, 'gold'], [1.7, 1.0, 'white'], [4.6, 1.1, 'gold']];
      for (const [a, y, c] of dots) {
        const r = 0.52 * (1 - (y - 0.34) / 1.18);
        parts.push([at(new THREE.SphereGeometry(0.06, 10, 8), Math.sin(a) * r, y, Math.cos(a) * r), c]);
      }
      for (let i = 0; i < 7; i++) parts.push([at(new THREE.CapsuleGeometry(0.03, 0.2, 3, 6).translate(0, 0.12, 0), 0, 1.5, 0, i ? 0.7 : 0, (i * Math.PI) / 3), i % 2 ? 'gold' : 'white']);
      for (const [g] of parts) g.rotateZ(-0.09);
      return parts;
    }
    case 6: {
      const brim = lathe(smooth([[0.8, 0.2], [1.2, 0.16], [1.55, 0.12], [1.58, 0.16], [1.54, 0.2], [1.2, 0.24], [0.8, 0.28]], 24), 56);
      const crown = lathe(smooth([[0.88, 0.14], [0.9, 0.4], [0.84, 0.78], [0.55, 1.02], [0, 1.07]]));
      return [[brim, 'accent'], [crown, 'accent'], [band(0.89, 0.24, 0.9, 0.44), 'main']];
    }
    case 7: {
      const hoop = new THREE.TorusGeometry(1, 0.055, 10, 48, Math.PI);
      hoop.scale(1, 0.56, 1);
      const parts: Piece[] = [[hoop, 'main']];
      for (const m of [-1, 1]) {
        const ear = (r: number, h: number, z: number) => new THREE.ConeGeometry(r, h, 28).scale(1, 1, 0.5).translate(0, h / 2, z).rotateZ(m * -0.32).translate(m * 0.54, 0.4, 0);
        parts.push([ear(0.34, 0.78, 0), 'main'], [ear(0.22, 0.56, 0.085), 'accent']);
      }
      return parts;
    }
    case 8: {
      const brim = lathe(smooth([[0.6, 0.22], [0.9, 0.2], [1.12, 0.26], [1.16, 0.3], [1.1, 0.31], [0.9, 0.27], [0.6, 0.28]], 24), 56);
      const tube = lathe([[0.7, 0.2], [0.71, 0.5], [0.75, 1.1], [0.79, 1.46], [0.77, 1.5], [0.72, 1.5], [0, 1.49]]);
      return [[brim, 'main'], [tube, 'main'], [band(0.7, 0.28, 0.715, 0.54), 'accent']];
    }
    case 9: {
      const N = 84, spikes = 7, H = 7;
      const pos: number[] = [], idx: number[] = [];
      for (let j = 0; j <= H; j++) for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        const w = Math.abs((((i / N) * spikes) % 1) - 0.5) * 2; // 1 à la pointe, 0 au creux
        const top = 0.52 + 0.56 * w;
        const v = j / H, y = 0.16 + (top - 0.16) * v, r = 0.77 + (y - 0.16) * 0.2;
        pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
      }
      for (let j = 0; j < H; j++) for (let i = 0; i < N; i++) {
        const a = j * (N + 1) + i, b = a + N + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const parts: Piece[] = [[g, 'main'], [band(0.77, 0.12, 0.8, 0.36), 'dark']];
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        parts.push([ball(0.085, Math.sin(a) * 0.955, 1.12, Math.cos(a) * 0.955), 'light']);
        const b = a + Math.PI / spikes;
        parts.push([ball(0.07, Math.sin(a) * 0.82, 0.24, Math.cos(a) * 0.82), 'accent'], [ball(0.055, Math.sin(b) * 0.82, 0.24, Math.cos(b) * 0.82), 'white']);
      }
      return parts;
    }
    case 10: {
      const brim = lathe(smooth([[0.7, 0.18], [1.1, 0.12], [1.46, 0.14], [1.5, 0.18], [1.45, 0.21], [1.1, 0.2], [0.7, 0.26]], 24), 56);
      const cone = lathe(smooth([[0.85, 0.14], [0.76, 0.5], [0.56, 0.98], [0.34, 1.46], [0.17, 1.82], [0.06, 2.02], [0, 2.05]], 34));
      // Pointe repliée sur le côté
      const p = cone.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const k = Math.max(0, p.getY(i) - 0.7) / 1.35;
        p.setXYZ(i, p.getX(i) + k * k * 0.62, p.getY(i) - k * k * 0.22, p.getZ(i) - k * k * 0.12);
      }
      cone.computeVertexNormals();
      const buckle = new THREE.TorusGeometry(0.15, 0.035, 8, 4, Math.PI * 2);
      buckle.rotateZ(Math.PI / 4).rotateX(-0.2).translate(0, 0.32, 0.88);
      return [[brim, 'main'], [cone, 'main'], [band(0.83, 0.2, 0.785, 0.46), 'dark'], [buckle, 'gold'],
        star(0.13, -0.3, 1.18, 0.55, -0.36), star(0.1, 0.42, 0.84, 0.68, -0.36), star(0.1, -0.62, 0.72, 0.72, -0.36), star(0.13, 2.2, 0.8, 0.7, -0.36), star(0.12, 3.5, 1.05, 0.58, -0.36), star(0.1, 4.6, 0.75, 0.71, -0.36)];
    }
    case 11:
      return [[new THREE.TorusGeometry(0.72, 0.075, 14, 60).rotateX(Math.PI / 2 + 0.3).translate(0, 0.92, 0), 'main']];
    default:
      return [];
  }
}

const cache = new Map<number, THREE.BufferGeometry | null>();
/** Géométrie d'un accessoire ; `zones` : numéro de zone du shader pour chaque ton. */
export function hatGeometry(s: number, zones: Record<HatTone, number>): THREE.BufferGeometry | null {
  if (!cache.has(s)) {
    const parts = build(s).map(([g, tone]) => {
      const f = g.index ? g : indexed(g);
      const n = f.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([(zones[tone] + 0.5) / 8, 1, 1], i * 3);
      f.setAttribute('color', new THREE.BufferAttribute(col, 3));
      f.setAttribute('rest', f.getAttribute('position').clone());
      return f;
    });
    const g = parts.length ? mergeGeometries(parts) : null;
    g?.computeBoundingBox();
    cache.set(s, g);
  }
  return cache.get(s) ?? null;
}
/** Géométrie sans index (extrusion) : un index simple, pour pouvoir la joindre aux autres. */
function indexed(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.getAttribute('position').count;
  g.setIndex(Array.from({ length: n }, (_, i) => i));
  return g;
}
