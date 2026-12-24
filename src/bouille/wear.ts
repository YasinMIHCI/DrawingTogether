import { parseBouille, randomBouille, seeded, type BouilleData } from './model';
import { rewardOf } from './rewards';

/** Une Bouille (la mienne, sinon un passant) qui porte cet accessoire, dans sa couleur d'origine. */
export function withHat(mine: string | null | undefined, hat: number): BouilleData {
  const b = parseBouille(mine) ?? randomBouille(seeded(1005));
  b.hat = { s: hat, c: rewardOf(hat)?.color ?? 0, z: 0, y: 0, x: 0, r: 0 };
  return b;
}
