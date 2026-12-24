import { bestStreak } from '../social/challenges';

/** Ce que le joueur a fait sur cet appareil (enregistré par src/lib/progress.svelte.ts). */
export interface Progress {
  /** Dessins faits (numéros gardés pour ne pas compter deux fois le même) */
  drawings: number;
  drawn: string[];
  /** Parties jouées jusqu'au bout, mots devinés et victoires à « Devine en direct » */
  games: number;
  found: number;
  wins: number;
  /** Semaines où le dessin de la semaine est fait, et le dessin de chacune */
  weeks: string[];
  weekly: Record<string, string>;
}
export const EMPTY_PROGRESS: Progress = { drawings: 0, drawn: [], games: 0, found: 0, wins: 0, weeks: [], weekly: {} };

export type Goal = 'drawings' | 'games' | 'found' | 'wins' | 'weeks' | 'streak';
/** Accessoires de tête à débloquer : numéro du modèle (hat.s), objectif, couleur de départ (palette HAT). */
export interface Reward { hat: number; goal: Goal; n: number; color: number }
export const REWARDS: Reward[] = [
  { hat: 1, goal: 'drawings', n: 3, color: 0 },
  { hat: 2, goal: 'games', n: 1, color: 5 },
  { hat: 3, goal: 'weeks', n: 1, color: 4 },
  { hat: 4, goal: 'drawings', n: 10, color: 7 },
  { hat: 5, goal: 'games', n: 3, color: 8 },
  { hat: 6, goal: 'drawings', n: 25, color: 0 },
  { hat: 7, goal: 'found', n: 10, color: 11 },
  { hat: 8, goal: 'games', n: 10, color: 11 },
  { hat: 9, goal: 'wins', n: 1, color: 2 },
  { hat: 10, goal: 'streak', n: 3, color: 8 },
  { hat: 11, goal: 'streak', n: 6, color: 2 },
];
export const rewardOf = (hat: number) => REWARDS.find((r) => r.hat === hat);

export function amount(p: Progress, goal: Goal): number {
  if (goal === 'weeks') return p.weeks.length;
  if (goal === 'streak') return bestStreak(p.weeks);
  return p[goal];
}
export const isUnlocked = (p: Progress, hat: number): boolean => {
  const r = rewardOf(hat);
  return !r || amount(p, r.goal) >= r.n;
};
/** Accessoires gagnés entre deux états */
export const gained = (before: Progress, after: Progress): number[] =>
  REWARDS.filter((r) => !isUnlocked(before, r.hat) && isUnlocked(after, r.hat)).map((r) => r.hat);
/** Le plus proche d'être gagné (part déjà faite la plus grande) */
export function nextReward(p: Progress): Reward | null {
  const left = REWARDS.filter((r) => !isUnlocked(p, r.hat));
  return left.sort((a, b) => amount(p, b.goal) / b.n - amount(p, a.goal) / a.n || a.n - b.n)[0] ?? null;
}
