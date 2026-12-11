import { describe, expect, it } from 'vitest';
import type { Layer as PsdLayer } from 'ag-psd';
import { BLEND_MODES } from '../src/engine/layers';
import { flattenPsd, fromPsdBlend, toPsdBlend } from '../src/engine/psd';
import { fitScale, limitsFor, sizeAllowed } from '../src/engine/limits';

describe('psd', () => {
  it('maps every blend mode both ways', () => {
    for (const m of BLEND_MODES) expect(fromPsdBlend(toPsdBlend(m))).toBe(m);
    expect(toPsdBlend('add')).toBe('linear dodge');
    expect(fromPsdBlend('linear burn')).toBe('color-burn');
    expect(fromPsdBlend('dissolve')).toBe('normal');
    expect(fromPsdBlend(undefined)).toBe('normal');
  });

  it('flattens nested groups into one level, bottom to top', () => {
    const tree: PsdLayer[] = [
      { name: 'fond' },
      {
        name: 'perso', opacity: 0.5, opened: false,
        children: [
          { name: 'trait' },
          { name: 'sous-groupe', hidden: true, opacity: 0.5, children: [{ name: 'ombre', opacity: 0.8 }] },
        ],
      },
      { name: 'vide', children: [] },
      { name: 'réglage', adjustment: { type: 'brightness/contrast' } as PsdLayer['adjustment'] },
      { name: 'dessus', hidden: true },
    ];
    const { layers, groups } = flattenPsd(tree);
    expect(layers.map((l) => l.node.name)).toEqual(['fond', 'trait', 'ombre', 'dessus']);
    expect(groups).toEqual([{ id: 1, name: 'perso', visible: true, opacity: 0.5, collapsed: true }]);
    expect(layers.map((l) => l.group)).toEqual([null, 1, 1, null]);
    const ombre = layers[2];
    expect(ombre.visible).toBe(false); // sous-groupe masqué
    expect(ombre.opacity).toBeCloseTo(0.4); // 0,5 × 0,8 (l'opacité du groupe du haut reste sur le groupe)
    expect(layers[3].visible).toBe(false);
  });
});

describe('canvas limits', () => {
  it('depends on the device', () => {
    expect(limitsFor({ ios: true, memory: 8, coarse: true }).maxPixels).toBe(4096 * 4096);
    expect(limitsFor({ ios: false, memory: 2, coarse: false }).maxPixels).toBe(4096 * 4096);
    expect(limitsFor({ ios: false, coarse: true }).maxPixels).toBe(4096 * 4096);
    expect(limitsFor({ ios: false, memory: 8, coarse: false }).maxPixels).toBe(8192 * 8192);
    expect(limitsFor({ ios: false, coarse: false }).maxPixels).toBe(6144 * 6144);
  });
  it('checks and fits sizes', () => {
    const small = { maxSide: 8192, maxPixels: 4096 * 4096 };
    expect(sizeAllowed(4096, 4096, small)).toBe(true);
    expect(sizeAllowed(8192, 4096, small)).toBe(false);
    expect(sizeAllowed(10, 100, small)).toBe(false);
    expect(fitScale(2000, 1000, small)).toBe(1);
    const s = fitScale(8192, 8192, small);
    expect(Math.round(8192 * s)).toBe(4096);
    expect(fitScale(20000, 100, small)).toBeCloseTo(8192 / 20000);
  });
});
