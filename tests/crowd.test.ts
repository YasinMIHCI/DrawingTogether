import { describe, expect, it } from 'vitest';
import { anywhere, gap, pathRange, sceneScale } from '../src/ui/home/crowd';

describe('place : répartition', () => {
  it('scales the scene with the screen, within limits', () => {
    expect(sceneScale(765, 660, false)).toBe(1);
    expect(sceneScale(1100, 810, false)).toBeGreaterThan(1.2);
    expect(sceneScale(4000, 3000, false)).toBe(1.6);
    expect(sceneScale(300, 300, true)).toBe(0.8);
  });
  it('keeps everyone on the path, wider in front', () => {
    for (const narrow of [false, true]) {
      for (let i = 0; i < 200; i++) {
        const s = anywhere(narrow);
        const [a, b] = pathRange(s.y, narrow);
        expect(s.x).toBeGreaterThanOrEqual(a);
        expect(s.x).toBeLessThanOrEqual(b);
      }
    }
    const width = (y: number) => pathRange(y, false)[1] - pathRange(y, false)[0];
    expect(width(95)).toBeGreaterThan(width(40));
  });
  it('measures the gap between two Bouilles in body sizes', () => {
    const a = { x: 50, y: 60 };
    expect(gap(a, a, 800, 600, 96)).toBe(0);
    expect(gap(a, { x: 53, y: 60 }, 800, 600, 96)).toBeLessThan(1);
    expect(gap(a, { x: 65, y: 60 }, 800, 600, 96)).toBeGreaterThan(1);
  });
});
