import { describe, expect, it } from 'vitest';
import { gapForSensitivity, smartLassoMask } from '../src/engine/tools/smartLasso';

const W = 40;
const H = 40;

/** Carré de 20×20 (trait de 1 px) en (10,10), avec éventuellement une ouverture de `hole` px en haut. */
function square(hole = 0): Uint8ClampedArray {
  const d = new Uint8ClampedArray(W * H * 4);
  const dot = (x: number, y: number) => (d[(y * W + x) * 4 + 3] = 255);
  for (let i = 10; i <= 30; i++) {
    if (!(i >= 20 && i < 20 + hole)) dot(i, 10);
    dot(i, 30);
    dot(10, i);
    dot(30, i);
  }
  return d;
}
/** Lasso qui couvre presque toute la toile (on entoure largement le dessin). */
function bigLasso(): Uint8Array {
  const m = new Uint8Array(W * H);
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) m[y * W + x] = 1;
  return m;
}
const at = (m: Uint8Array | null, x: number, y: number) => m![y * W + x];

describe('lasso dessin', () => {
  it('selects only the closed shape and its lines', () => {
    const m = smartLassoMask(square(), W, H, bigLasso(), 0);
    expect(at(m, 20, 20)).toBe(1); // intérieur
    expect(at(m, 10, 20)).toBe(1); // le trait
    expect(at(m, 5, 5)).toBe(0); // autour du dessin, dans le lasso
    expect(at(m, 35, 20)).toBe(0);
  });

  it('very sensitive: an open shape is not closed', () => {
    const m = smartLassoMask(square(3), W, H, bigLasso(), 0);
    expect(at(m, 20, 20)).toBe(0);
    expect(at(m, 10, 20)).toBe(1); // seuls les traits restent
  });

  it('less sensitive: a small gap counts as closed, and the selection still hugs the lines', () => {
    const m = smartLassoMask(square(3), W, H, bigLasso(), 2);
    expect(at(m, 20, 20)).toBe(1);
    expect(at(m, 25, 25)).toBe(1);
    expect(at(m, 6, 20)).toBe(0); // pas de débordement à l'extérieur
    expect(at(m, 20, 5)).toBe(0);
  });

  it('returns null when the lasso has no drawing', () => {
    expect(smartLassoMask(new Uint8ClampedArray(W * H * 4), W, H, bigLasso(), 2)).toBeNull();
  });

  it('maps sensitivity to the gap size', () => {
    expect(gapForSensitivity(100, 1920, 1080)).toBe(0);
    expect(gapForSensitivity(0, 1920, 1080)).toBe(48);
    expect(gapForSensitivity(50, 400, 400)).toBe(5);
  });
});
