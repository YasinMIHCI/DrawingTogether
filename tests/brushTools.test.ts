import { describe, expect, it } from 'vitest';
import { StrokeSampler } from '../src/engine/brush/sampler';
import { DEFAULT_BRUSH } from '../src/engine/brush/settings';
import { fillPixelTip, symmetryCopies } from '../src/engine/brush/stroke';
import { BRUSH_PRESETS, getPreset } from '../src/engine/brush/presets';
import { hatchPath, OPEN_SHAPES, SHAPE_KINDS, SHAPE_TEXTURES, shapeParts, shapePaths, type ShapeOptions } from '../src/engine/tools/shapes';
import { en } from '../src/lib/i18n/en';
import { fr } from '../src/lib/i18n/fr';

describe('symmetry copies', () => {
  it('copies the stroke around the centre (mandala), mirrors double it', () => {
    expect(symmetryCopies({ x: false, y: false })).toHaveLength(1);
    expect(symmetryCopies({ x: true, y: false })).toHaveLength(2);
    expect(symmetryCopies({ x: true, y: true })).toHaveLength(4);
    const six = symmetryCopies({ x: false, y: false, radial: 6 });
    expect(six).toHaveLength(6);
    expect(six[1].rot).toBeCloseTo(Math.PI / 3);
    // Flocon : 6 rayons + miroir = 12 copies
    expect(symmetryCopies({ x: true, y: false, radial: 6 })).toHaveLength(12);
    expect(symmetryCopies({ x: false, y: false, radial: 999 })).toHaveLength(32);
  });
});

describe('sampler dynamics (Krita sensors)', () => {
  const brush = { ...DEFAULT_BRUSH, size: 10, minSize: 0, spacing: 0.1, smoothing: 0, pressureSize: false, taperIn: 0, taperOut: 0 };

  it('fade: the ink runs out after fade × size pixels', () => {
    const s = new StrokeSampler({ ...brush, fade: 10, fadeSize: true });
    expect(s.dab(0, 0, 1, 0, 0).alpha).toBeGreaterThan(0.9);
    expect(s.dab(0, 0, 1, 0, 50).alpha).toBeLessThan(s.dab(0, 0, 1, 0, 0).alpha);
    expect(s.dab(0, 0, 1, 0, 100).alpha).toBe(0);
    expect(s.dab(0, 0, 1, 0, 100).size).toBeLessThan(5);
  });

  it('speed: a fast stroke is thinner with a negative speed → size setting', () => {
    const slow = new StrokeSampler({ ...brush, speedSize: -0.8 });
    slow.begin({ x: 0, y: 0, pressure: 1, t: 0 });
    const a = slow.add({ x: 2, y: 0, pressure: 1, t: 100 });
    const fast = new StrokeSampler({ ...brush, speedSize: -0.8 });
    fast.begin({ x: 0, y: 0, pressure: 1, t: 0 });
    let b = fast.add({ x: 50, y: 0, pressure: 1, t: 5 });
    b = fast.add({ x: 100, y: 0, pressure: 1, t: 10 });
    expect(b[b.length - 1].size).toBeLessThan(a[a.length - 1].size);
  });

  it('rope stabilizer: the brush only moves once the pen is further than the rope', () => {
    const s = new StrokeSampler({ ...brush, stabilizer: 'rope', rope: 30 }, false, 1);
    s.begin({ x: 0, y: 0, pressure: 1 });
    expect(s.add({ x: 20, y: 0, pressure: 1 })).toHaveLength(0);
    expect(s.brushPos?.x).toBe(0);
    const dabs = s.add({ x: 50, y: 0, pressure: 1 });
    expect(dabs.length).toBeGreaterThan(0);
    expect(s.brushPos?.x).toBeCloseTo(20);
    // Zoom ×2 : la corde fait 30 px à l'écran, donc 15 px du dessin
    const z = new StrokeSampler({ ...brush, stabilizer: 'rope', rope: 30 }, false, 2);
    z.begin({ x: 0, y: 0, pressure: 1 });
    z.add({ x: 20, y: 0, pressure: 1 });
    expect(z.brushPos?.x).toBeCloseTo(5);
  });

  it('airbrush hold adds a dab where the brush stands', () => {
    const s = new StrokeSampler(brush);
    s.begin({ x: 5, y: 7, pressure: 1 });
    const [d] = s.hold();
    expect([d.x, d.y]).toEqual([5, 7]);
  });
});

describe('aliased pixel tip (Paint pencil)', () => {
  const record = () => {
    const rects: number[][] = [];
    const ctx = { fillRect: (...r: number[]) => rects.push(r) } as unknown as CanvasRenderingContext2D;
    return { rects, ctx };
  };
  it('a 1 px pencil fills exactly one pixel on the grid', () => {
    const { rects, ctx } = record();
    fillPixelTip(ctx, 10.4, 20.6, 1, false);
    expect(rects).toEqual([[10, 20, 1, 1]]); // le pixel qui contient (10,4 ; 20,6)
  });
  it('a round tip is made of whole-pixel rows close to a disc', () => {
    const { rects, ctx } = record();
    fillPixelTip(ctx, 50, 50, 20, false);
    const area = rects.reduce((n, r) => n + r[2] * r[3], 0);
    expect(Math.abs(area - Math.PI * 100)).toBeLessThan(25);
    for (const r of rects) for (const v of r) expect(Number.isInteger(v)).toBe(true);
  });
});

describe('Paint shapes', () => {
  const box = [{ x: 10, y: 20 }, { x: 110, y: 80 }];

  it('has the 23 shapes of Paint, all translated', () => {
    expect(SHAPE_KINDS).toHaveLength(23);
    expect(new Set(SHAPE_KINDS).size).toBe(23);
    for (const k of SHAPE_KINDS) {
      expect(fr).toHaveProperty(`shape.${k}`);
      expect(en).toHaveProperty(`shape.${k}`);
    }
  });

  it('every shape stays inside its box and closed shapes are closed', () => {
    for (const k of SHAPE_KINDS) {
      const pts = k === 'polygon' ? [box[0], { x: 110, y: 20 }, box[1]] : box;
      const paths = shapePaths(k, pts);
      expect(paths.length, k).toBeGreaterThan(0);
      for (const p of paths) {
        expect(p.closed, k).toBe(!OPEN_SHAPES.includes(k));
        for (const q of p.pts) {
          expect(q.x, k).toBeGreaterThanOrEqual(10 - 1e-6);
          expect(q.x, k).toBeLessThanOrEqual(110 + 1e-6);
          expect(q.y, k).toBeGreaterThanOrEqual(20 - 1e-6);
          expect(q.y, k).toBeLessThanOrEqual(80 + 1e-6);
        }
      }
    }
  });

  it('stars have 2 × n points, arrows point the right way', () => {
    expect(shapePaths('star5', box)[0].pts).toHaveLength(10);
    expect(shapePaths('star6', box)[0].pts).toHaveLength(12);
    const pts = (k: 'arrowRight' | 'arrowLeft' | 'arrowUp' | 'arrowDown') => shapePaths(k, [{ x: 0, y: 0 }, { x: 100, y: 100 }])[0].pts;
    expect(pts('arrowRight')).toContainEqual({ x: 100, y: 50 });
    expect(pts('arrowLeft')).toContainEqual({ x: 0, y: 50 });
    expect(pts('arrowUp')).toContainEqual({ x: 50, y: 0 });
    expect(pts('arrowDown')).toContainEqual({ x: 50, y: 100 });
    // La pointe est le seul point sur ce bord
    expect(pts('arrowRight').filter((p) => p.x === 100)).toHaveLength(1);
  });

  it('the curve goes through both ends and is pulled toward its handles', () => {
    const [path] = shapePaths('curve', [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 80 }, { x: 50, y: 80 }]);
    expect(path.pts[0]).toEqual({ x: 0, y: 0 });
    expect(path.pts[path.pts.length - 1].x).toBeCloseTo(100);
    expect(Math.max(...path.pts.map((p) => p.y))).toBeCloseTo(60, 0);
  });

  it('outline / filled / outline + colour 2 fill', () => {
    const o = (p: Partial<ShapeOptions>): ShapeOptions => ({ kind: 'rect', fill: false, width: 4, ...p });
    expect(shapeParts(o({}))).toEqual({ outline: true, fill: null });
    expect(shapeParts(o({ fill: true }))).toEqual({ outline: false, fill: 'color' });
    expect(shapeParts(o({ both: true }))).toEqual({ outline: true, fill: 'color2' });
    // Une ligne n'est jamais remplie
    expect(shapeParts(o({ kind: 'line', fill: true }))).toEqual({ outline: true, fill: null });
    // Polygone pas encore fermé
    expect(shapeParts(o({ kind: 'polygon', both: true }), false)).toEqual({ outline: true, fill: null });
  });

  it('textures are built-in brushes', () => {
    for (const id of SHAPE_TEXTURES) if (id && id !== 'current') expect(getPreset(id), id).toBeDefined();
  });

  it('the hatch fill covers the whole box in one back-and-forth stroke', () => {
    const r = { x: 0, y: 0, w: 100, h: 60 };
    const pts = hatchPath(r, 10);
    for (const p of pts) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(100);
      expect(p.y).toBeGreaterThanOrEqual(-1e-9);
      expect(p.y).toBeLessThanOrEqual(60 + 1e-9);
    }
    // Diagonales espacées de 10 px : (100 + 60) / (10 × √2) ≈ 11 bandes
    expect(pts.length / 2).toBeGreaterThanOrEqual(11);
    expect(pts[pts.length - 1].x + pts[pts.length - 1].y).toBeGreaterThan(150);
  });
});

describe('Paint and Krita presets', () => {
  it('include the Paint brushes and Krita engines', () => {
    for (const id of ['pixel', 'calligraphy-pen', 'airbrush-paint', 'oil', 'wax-crayon', 'marker-square', 'natural-pencil', 'watercolor-paint', 'sketch-web', 'clone']) {
      expect(getPreset(id), id).toBeDefined();
    }
    expect(getPreset('pixel')!.settings.aliased).toBe(true);
    expect(getPreset('sketch-web')!.settings.mode).toBe('sketch');
    expect(getPreset('clone')!.settings.mode).toBe('clone');
    expect(BRUSH_PRESETS.some((p) => p.settings.blend !== 'normal')).toBe(true);
  });

  it('two brushes never share a name (they are picked by name)', () => {
    for (const dict of [fr, en] as Record<string, string>[]) {
      const names = BRUSH_PRESETS.map((p) => dict[`brushes.${p.id}`]);
      expect(new Set(names).size).toBe(names.length);
    }
  });
});
