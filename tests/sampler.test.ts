import { describe, expect, it } from 'vitest';
import { StrokeSampler } from '../src/engine/brush/sampler';
import { DEFAULT_BRUSH } from '../src/engine/brush/settings';

describe('StrokeSampler', () => {
  it('places dabs at regular spacing along a line', () => {
    const s = new StrokeSampler({ ...DEFAULT_BRUSH, size: 10, spacing: 0.5, smoothing: 0, pressureSize: false });
    const dabs = [...s.begin({ x: 0, y: 0, pressure: 1 }), ...s.add({ x: 100, y: 0, pressure: 1 }), ...s.end()];
    expect(dabs.length).toBe(21); // 0, 5, 10 … 100
    for (let i = 1; i < dabs.length; i++) expect(dabs[i].x - dabs[i - 1].x).toBeCloseTo(5);
  });

  it('scales size with pressure', () => {
    const s = new StrokeSampler({ ...DEFAULT_BRUSH, size: 20, minSize: 0, pressureSize: true });
    expect(s.dab(0, 0, 0.5).size).toBeCloseTo(10);
    expect(s.dab(0, 0, 1).size).toBeCloseTo(20);
  });

  it('smoothing lags behind, then catches up at the end', () => {
    const s = new StrokeSampler({ ...DEFAULT_BRUSH, size: 4, spacing: 0.25, smoothing: 0.8, pressureSize: false });
    s.begin({ x: 0, y: 0, pressure: 1 });
    const mid = s.add({ x: 100, y: 0, pressure: 1 });
    expect(mid[mid.length - 1].x).toBeLessThan(30);
    const end = s.end();
    expect(end[end.length - 1].x).toBeGreaterThan(98);
  });

  it('widens and lightens dabs when the pen is tilted', () => {
    const s = new StrokeSampler({ ...DEFAULT_BRUSH, size: 10, flow: 1, pressureSize: false, tiltSize: 0.5, tiltOpacity: 1 });
    expect(s.dab(0, 0, 1).size).toBeCloseTo(10);
    expect(s.dab(0, 0, 1, 0, 0, 1).size).toBeCloseTo(20);
    expect(s.dab(0, 0, 1, 0, 0, 1).alpha).toBeCloseTo(0.15);
    const plain = new StrokeSampler({ ...DEFAULT_BRUSH, size: 10, pressureSize: false });
    expect(plain.dab(0, 0, 1, 0, 0, 1).size).toBeCloseTo(10);
  });

  it('interpolates tilt and azimuth along the stroke', () => {
    const s = new StrokeSampler({ ...DEFAULT_BRUSH, size: 10, spacing: 0.5, smoothing: 0, pressureSize: false });
    s.begin({ x: 0, y: 0, pressure: 1, tilt: 0, azimuth: 3 });
    const dabs = s.add({ x: 100, y: 0, pressure: 1, tilt: 1, azimuth: -3 });
    const mid = dabs[Math.floor(dabs.length / 2)];
    expect(mid.tilt).toBeGreaterThan(0.4);
    expect(mid.tilt).toBeLessThan(0.6);
    // de 3 à -3 rad : par le plus court chemin (autour de π), pas en passant par 0
    expect(Math.abs(Math.cos(mid.azimuth) - Math.cos(Math.PI))).toBeLessThan(0.05);
  });
});

describe('pen tilt', async () => {
  const { tiltOf } = await import('../src/engine/input');
  it('reads altitude/azimuth or tiltX/tiltY, only for pens', () => {
    expect(tiltOf({ pointerType: 'mouse', tiltX: 30, tiltY: 0 })).toBeNull();
    expect(tiltOf({ pointerType: 'pen', tiltX: 0, tiltY: 0 })).toBeNull();
    const a = tiltOf({ pointerType: 'pen', tiltX: 0, tiltY: 0, altitudeAngle: Math.PI / 4, azimuthAngle: 1 })!;
    expect(a.tilt).toBeCloseTo(0.5);
    expect(a.azimuth).toBe(1);
    const b = tiltOf({ pointerType: 'pen', tiltX: 45, tiltY: 0 })!;
    expect(b.tilt).toBeCloseTo(0.5);
    expect(b.azimuth).toBeCloseTo(0);
    const c = tiltOf({ pointerType: 'pen', tiltX: 0, tiltY: -60 })!;
    expect(c.azimuth).toBeCloseTo(-Math.PI / 2);
    expect(c.tilt).toBeCloseTo(60 / 90);
  });
});

