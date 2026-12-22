/** Couleurs des Bouilles dessinées : mêmes ombres chaudes que la 3D (shadowOf dans v2.ts). */

export function rgb(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function toHex(c: number[]): string {
  const [r, g, b] = c.map((v) => Math.max(0, Math.min(255, Math.round(v))));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
/** Assombrit (k < 0) ou éclaircit (k > 0) une couleur. */
export const shade = (c: string, k: number) => toHex(rgb(c).map((v) => (k < 0 ? v * (1 + k) : v + (255 - v) * k)));
export function mix(a: string, b: string, k: number): string {
  const y = rgb(b);
  return toHex(rgb(a).map((v, i) => v + (y[i] - v) * k));
}

/** Contour des personnages : brun foncé */
export const INK = '#2a1a14';
const TONES = { skin: [0.93, 0.83, 0.8], hair: [0.74, 0.66, 0.66], cloth: [0.88, 0.83, 0.82], white: [0.85, 0.84, 0.9] } as const;
/** Couleur à l'ombre d'une matière */
export function shadowTone(c: string, m: keyof typeof TONES): string {
  return toHex(rgb(c).map((v, i) => v * TONES[m][i]));
}
