import { describe, expect, it } from 'vitest';
import { addBorder, distanceField } from '../src/engine/tools/border';
import { keepAlpha } from '../src/engine/commands';
import { thinFrames } from '../src/lib/timelapse';

function img(w: number, h: number): ImageData {
  return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4), colorSpace: 'srgb' } as ImageData;
}

describe('distance field', () => {
  it('gives the euclidean distance to the nearest filled pixel', () => {
    const inside = new Uint8Array(25);
    inside[12] = 1; // centre d'une image 5×5
    const d = distanceField(inside, 5, 5);
    expect(d[12]).toBe(0);
    expect(d[13]).toBe(1);
    expect(d[0]).toBeCloseTo(Math.SQRT2 * 2);
  });
});

describe('border', () => {
  it('draws an outline of the given size behind the drawing', () => {
    const im = img(9, 9);
    im.data.set([255, 0, 0, 255], (4 * 9 + 4) * 4); // point rouge au centre
    expect(addBorder(im, 2, [0, 0, 255])).toBe(true);
    const at = (x: number, y: number) => Array.from(im.data.slice((y * 9 + x) * 4, (y * 9 + x) * 4 + 4));
    expect(at(4, 4)).toEqual([255, 0, 0, 255]); // le dessin reste devant
    expect(at(6, 4)).toEqual([0, 0, 255, 255]); // à 2 px : bordure
    expect(at(8, 4)[3]).toBe(0); // à 4 px : rien
  });

  it('does nothing on an empty layer', () => {
    expect(addBorder(img(4, 4), 3, [0, 0, 0])).toBe(false);
  });
});

describe('alpha lock', () => {
  it('keeps the transparency of the layer and recolors only drawn pixels', () => {
    const before = img(3, 1);
    before.data.set([10, 10, 10, 255, 0, 0, 0, 0, 10, 10, 10, 128]);
    const after = img(3, 1);
    after.data.set([200, 0, 0, 255, 200, 0, 0, 255, 0, 0, 0, 0]);
    keepAlpha(before, after);
    expect(Array.from(after.data)).toEqual([200, 0, 0, 255, 0, 0, 0, 0, 10, 10, 10, 128]);
  });
});

describe('time-lapse', () => {
  it('keeps the first and last frames when thinning', () => {
    const f = Array.from({ length: 11 }, (_, i) => i);
    const out = thinFrames(f, 6);
    expect(out[0]).toBe(0);
    expect(out.at(-1)).toBe(10);
    expect(out.length).toBeLessThanOrEqual(6);
    expect(thinFrames([1, 2], 6)).toEqual([1, 2]);
  });
});
