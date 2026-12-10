import { beforeAll, describe, expect, it } from 'vitest';
import { useFakeCanvas } from './fakeCanvas';
import { Editor } from '../src/engine/editor';

beforeAll(() => useFakeCanvas());

/** Taille de la vue sans toile réelle (jsdom n'a pas de mise en page). */
function sized(e: Editor, w: number, h: number): Editor {
  Object.assign(e as unknown as { viewW: number; viewH: number }, { viewW: w, viewH: h });
  return e;
}

describe('Editor.fit with fitInsets', () => {
  it('centres the drawing in the part of the screen not covered by the bars', () => {
    const e = sized(new Editor({ width: 1000, height: 2000 }), 400, 800);
    e.fitInsets = { top: 60, right: 0, bottom: 240, left: 0 };
    e.fit();
    const top = e.view.toScreen({ x: 0, y: 0 });
    const bottom = e.view.toScreen({ x: 1000, y: 2000 });
    // Entièrement entre la barre du haut et les outils du bas
    expect(top.y).toBeGreaterThanOrEqual(60);
    expect(bottom.y).toBeLessThanOrEqual(800 - 240);
    // Centré dans la zone libre
    expect((top.y + bottom.y) / 2).toBeCloseTo(60 + (800 - 60 - 240) / 2, 5);
    expect((top.x + bottom.x) / 2).toBeCloseTo(200, 5);
  });

  it('falls back to the whole view when the free area is tiny', () => {
    const e = sized(new Editor({ width: 100, height: 100 }), 400, 300);
    e.fitInsets = { top: 100, right: 0, bottom: 150, left: 0 };
    e.fit();
    const c = e.view.toScreen({ x: 50, y: 50 });
    expect(c.x).toBeCloseTo(200, 5);
    expect(c.y).toBeCloseTo(150, 5);
  });
});
