import { createSurface } from '../canvas';
import { rng } from '../random';
import type { GrainKind } from './settings';

const SIZE = 256;
const cache = new Map<GrainKind, HTMLCanvasElement>();

/**
 * Textures répétables (blanc + alpha), utilisées en « destination-out » pour creuser le trait :
 * là où la texture est opaque, le pigment ne prend pas (creux du papier, trous de la toile…).
 */
export function grainCanvas(kind: GrainKind = 'paper'): HTMLCanvasElement {
  let c = cache.get(kind);
  if (!c) {
    c = kind === 'paper' ? paper() : pattern(kind);
    cache.set(kind, c);
  }
  return c;
}

/** Valeur de creux (0 = le pigment prend, 1 = il ne prend pas) en chaque pixel, pour les textures dessinées. */
function pattern(kind: Exclude<GrainKind, 'paper'>): HTMLCanvasElement {
  const rand = rng(4321);
  const noise = smoothNoise(rand, kind === 'rough' ? 32 : 4);
  const fine = smoothNoise(rand, 2);
  const s = createSurface(SIZE, SIZE);
  const img = s.ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let v: number;
      switch (kind) {
        case 'canvas': {
          // Toile tissée : fils horizontaux et verticaux qui passent l'un sur l'autre
          const cell = 8;
          const over = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0;
          const u = (x % cell) / cell;
          const w = (y % cell) / cell;
          const thread = over ? Math.sin(Math.PI * w) : Math.sin(Math.PI * u);
          v = 1 - thread * 0.9 - fine(x, y) * 0.2;
          break;
        }
        case 'rough': {
          // Surface rugueuse (crépi, papier épais) : grosses taches et petits trous
          v = noise(x, y) * 0.7 + fine(x, y) * 0.3 + (rand() < 0.04 ? 0.5 : 0);
          v = (v - 0.45) * 2.4;
          break;
        }
        case 'lines': {
          // Hachures en diagonale, légèrement irrégulières
          const period = 8;
          const d = ((x + y) % period) / period;
          v = Math.abs(d - 0.5) * 2.2 - 0.25 + (fine(x, y) - 0.5) * 0.4;
          break;
        }
        case 'dots': {
          // Trame de points (comme une impression en demi-teinte)
          const cell = 8;
          const dx = (x % cell) - cell / 2 + 0.5;
          const dy = (y % cell) - cell / 2 + 0.5;
          v = Math.hypot(dx, dy) / (cell * 0.42) - 0.6;
          break;
        }
      }
      const a = Math.max(0, Math.min(1, v));
      const i = (y * SIZE + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = a * 255;
    }
  }
  s.ctx.putImageData(img, 0, 0);
  return s.canvas;
}

/** Bruit lissé répétable, cellules de `cell` pixels. */
function smoothNoise(rand: () => number, cell: number): (x: number, y: number) => number {
  const n = SIZE / cell;
  const v = Array.from({ length: n * n }, () => rand());
  const at = (x: number, y: number) => v[((y + n) % n) * n + ((x + n) % n)];
  return (x: number, y: number) => {
    const gx = x / cell;
    const gy = y / cell;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
}

/** Papier à grain : bruit lissé sur deux octaves. */
function paper(): HTMLCanvasElement {
  const rand = rng(1234);
  const layer = (cell: number) => {
    const n = SIZE / cell;
    const v = Array.from({ length: n * n }, () => rand());
    const at = (x: number, y: number) => v[((y + n) % n) * n + ((x + n) % n)];
    return (x: number, y: number) => {
      const gx = x / cell;
      const gy = y / cell;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const fx = gx - x0;
      const fy = gy - y0;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
      const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
      return a + (b - a) * sy;
    };
  };
  const coarse = layer(8);
  const fine = layer(2);
  const s = createSurface(SIZE, SIZE);
  const img = s.ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const v = coarse(x, y) * 0.45 + fine(x, y) * 0.35 + rand() * 0.2;
      // Contraste : les creux du papier ne prennent pas le pigment
      const a = Math.max(0, Math.min(1, (v - 0.35) * 2.2));
      const i = (y * SIZE + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = a * 255;
    }
  }
  s.ctx.putImageData(img, 0, 0);
  return s.canvas;
}
