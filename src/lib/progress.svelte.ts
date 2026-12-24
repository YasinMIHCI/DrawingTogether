import { EMPTY_PROGRESS, gained, type Progress } from '../bouille/rewards';
import { weekKey } from '../social/challenges';
import { load, save } from './storage';

/** Progression du joueur sur cet appareil : dessins, parties, dessins de la semaine ; débloque les accessoires de la Bouille. */
const KEY = 'dt.progress';
const stored = load<Progress>(KEY, { ...EMPTY_PROGRESS });

export const progress = $state<Progress>(stored);
/** Accessoires tout juste gagnés, à annoncer (RewardPop.svelte) */
export const news = $state<{ hats: number[] }>({ hats: [] });

function change(patch: Partial<Progress>): void {
  const before = $state.snapshot(progress) as Progress;
  Object.assign(progress, patch);
  const after = $state.snapshot(progress) as Progress;
  save(KEY, after);
  const hats = gained(before, after);
  if (hats.length) news.hats = [...news.hats, ...hats];
}

/** Au démarrage : les dessins déjà dans la galerie comptent (faits avant cette version, ou revenus du compte). */
export function seedProgress(ids: string[]): void {
  if (ids.length <= progress.drawings && ids.every((id) => progress.drawn.includes(id))) return;
  change({ drawings: Math.max(progress.drawings, ids.length), drawn: [...new Set([...progress.drawn, ...ids])].slice(-400) });
}

/** Un dessin a changé et vient d'être enregistré. */
export function recordDrawing(id: string): void {
  const patch: Partial<Progress> = {};
  if (!progress.drawn.includes(id)) {
    patch.drawings = progress.drawings + 1;
    patch.drawn = [...progress.drawn, id].slice(-400);
  }
  const week = weekKey();
  if (progress.weekly[week] === id && !progress.weeks.includes(week)) patch.weeks = [...progress.weeks, week];
  if (Object.keys(patch).length) change(patch);
}

/** Ce dessin sera celui de la semaine (compté dès son premier trait enregistré). */
export function setWeekly(id: string): void {
  change({ weekly: { ...progress.weekly, [weekKey()]: id } });
}
/** Dessin publié pour le défi de la semaine : il compte aussi. */
export function recordWeekly(): void {
  const week = weekKey();
  if (!progress.weeks.includes(week)) change({ weeks: [...progress.weeks, week] });
}
export const isWeekly = (id: string): boolean => progress.weekly[weekKey()] === id;

export const recordGame = (won = false): void => change({ games: progress.games + 1, wins: progress.wins + (won ? 1 : 0) });
export const recordFound = (): void => change({ found: progress.found + 1 });
