import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bestStreak, recentWeeks, streakOf, weekKey } from '../src/social/challenges';
import { EMPTY_PROGRESS, REWARDS, amount, gained, isUnlocked, nextReward } from '../src/bouille/rewards';
import { HAT_COUNT, hatBox } from '../src/bouille/hats';
import { hatGeometry } from '../src/bouille/hats3d';
import { COUNT, HAT, defaultBouille, parseBouille, randomBouille } from '../src/bouille/model';
import { renderBouille } from '../src/bouille/render';

describe('série de semaines', () => {
  const now = new Date(2027, 0, 13); // mercredi, S02 2027
  it('compte les semaines de suite, même au changement d’année', () => {
    const w = recentWeeks(5, now);
    expect(w).toEqual(['2027-W02', '2027-W01', '2026-W53', '2026-W52', '2026-W51']);
    expect(streakOf(w, now)).toBe(5);
    expect(streakOf(w.slice(0, 2), now)).toBe(2);
  });
  it('la semaine en cours peut encore manquer, pas la précédente', () => {
    const w = recentWeeks(5, now);
    expect(streakOf(w.slice(1, 4), now)).toBe(3);
    expect(streakOf(w.slice(2), now)).toBe(0);
    expect(streakOf([], now)).toBe(0);
  });
  it('garde le record', () => {
    expect(bestStreak([])).toBe(0);
    expect(bestStreak(['2026-W10', '2026-W12', '2026-W13', '2026-W14', '2026-W20'])).toBe(3);
  });
});

describe('accessoires', () => {
  it('chaque accessoire a un objectif, une couleur et un dessin en 2D et en 3D', () => {
    expect(COUNT.hat).toBe(HAT_COUNT);
    expect(REWARDS.map((r) => r.hat).sort((a, b) => a - b)).toEqual(Array.from({ length: HAT_COUNT - 1 }, (_, i) => i + 1));
    const bare = renderBouille(defaultBouille(), { view: 'head' }).replace(/bq\d+/g, '');
    const zones = { main: 0, dark: 1, light: 2, white: 3, gold: 4, accent: 5 };
    for (const r of REWARDS) {
      expect(HAT[r.color]).toMatch(/^#[0-9a-f]{6}$/i);
      const b = defaultBouille();
      b.hat = { ...b.hat, s: r.hat, c: r.color };
      const svg = renderBouille(b, { view: 'head' });
      expect(svg.replace(/bq\d+/g, '')).not.toBe(bare);
      expect(svg).not.toContain('NaN');
      const g = hatGeometry(r.hat, zones)!;
      expect(Array.from(g.getAttribute('position').array).every(Number.isFinite)).toBe(true);
    }
    expect(hatGeometry(0, zones)).toBeNull();
  });
  it('tient dans le cadre sur toutes les coiffures', () => {
    for (let hair = 0; hair < COUNT.hair; hair++) for (let s = 1; s < HAT_COUNT; s++) {
      const b = defaultBouille();
      b.hair.s = hair;
      b.hat.s = s;
      const [x, y, w] = /viewBox="([^"]+)"/.exec(renderBouille(b, { view: 'head' }))![1].split(' ').map(Number);
      const box = hatBox(s, hair)!;
      expect(y).toBeLessThan(box.t);
      expect(x).toBeLessThan(100 - box.w);
      expect(x + w).toBeGreaterThan(100 + box.w);
    }
  });
  it('n’apparaît ni au hasard ni sur une Bouille d’avant', () => {
    for (let i = 0; i < 40; i++) expect(randomBouille().hat.s).toBe(0);
    const old = defaultBouille() as Partial<ReturnType<typeof defaultBouille>>;
    delete old.hat;
    expect(parseBouille(old)!.hat.s).toBe(0);
  });
  it('se débloque à l’objectif, pas avant', () => {
    const p = { ...EMPTY_PROGRESS, drawings: 2 };
    expect(isUnlocked(p, 0)).toBe(true);
    expect(isUnlocked(p, 1)).toBe(false);
    expect(nextReward(p)?.hat).toBe(1);
    expect(gained(p, { ...p, drawings: 3 })).toEqual([1]);
    expect(gained({ ...p, drawings: 3 }, { ...p, drawings: 4 })).toEqual([]);
    const all = { ...EMPTY_PROGRESS, drawings: 25, games: 10, found: 10, wins: 1, weeks: recentWeeks(6) };
    expect(amount(all, 'streak')).toBe(6);
    expect(nextReward(all)).toBeNull();
  });
});

describe('progression enregistrée', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });
  const fresh = () => import('../src/lib/progress.svelte');

  it('compte un dessin une seule fois et annonce l’accessoire gagné', async () => {
    const m = await fresh();
    for (const id of ['a', 'a', 'b', 'c', 'c']) m.recordDrawing(id);
    expect(m.progress.drawings).toBe(3);
    expect(m.news.hats).toEqual([1]);
    vi.resetModules();
    const again = await fresh();
    expect(again.progress.drawings).toBe(3);
    expect(again.news.hats).toEqual([]);
  });
  it('le dessin de la semaine compte dès qu’il est enregistré, une fois', async () => {
    const m = await fresh();
    m.recordDrawing('autre');
    expect(m.progress.weeks).toEqual([]);
    m.setWeekly('w');
    expect(m.isWeekly('w')).toBe(true);
    expect(m.progress.weeks).toEqual([]);
    m.recordDrawing('w');
    m.recordDrawing('w');
    m.recordWeekly();
    expect(m.progress.weeks).toEqual([weekKey()]);
    expect(m.news.hats).toEqual([3]);
  });
  it('les dessins déjà dans la galerie comptent, sans jamais faire reculer', async () => {
    const m = await fresh();
    m.seedProgress(['a', 'b', 'c', 'd']);
    expect(m.progress.drawings).toBe(4);
    m.seedProgress(['a']);
    m.recordDrawing('b');
    expect(m.progress.drawings).toBe(4);
  });
});
