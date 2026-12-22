/**
 * Répartition des Bouilles sur la place. x et y en % de la place, y = pieds.
 * Tout suit l'échelle `u` : sur un grand écran, la scène grandit au lieu de se vider.
 */
export interface Spot { x: number; y: number }

/** Échelle de la scène : 1 à la taille d'une tablette (ou d'un petit téléphone). */
export function sceneScale(w: number, h: number, narrow: boolean): number {
  const k = narrow ? Math.min(w / 340, h / 620) : Math.min(w / 765, h / 660);
  return Math.min(narrow ? 1.45 : 1.6, Math.max(0.8, k));
}

/** Taille d'une Bouille selon sa profondeur : plus petite au loin. */
export const depthScale = (y: number) => 0.55 + y / 220;

/** Bords de l'allée pavée à la hauteur y : les Bouilles restent dessus, hors des arbres et des bancs. */
export function pathRange(y: number, narrow: boolean): [number, number] {
  if (narrow) return [y > 60 ? 13 : 8, 92];
  const f = Math.min(1, Math.max(0, (y - 32) / 60));
  const edge = 29 - 14 * Math.sqrt(f);
  return [edge, 100 - edge];
}

/** Au hasard sur l'allée, un peu plus souvent devant (les lointaines sont petites et se tassent vite). */
export function anywhere(narrow: boolean, random: () => number = Math.random): Spot {
  const [lo, hi] = narrow ? [33, 95] : [37, 97];
  const y = lo + (hi - lo) * Math.pow(random(), 0.8);
  const [a, b] = pathRange(y, narrow);
  return { x: a + (b - a) * random(), y };
}

/**
 * Écart entre deux Bouilles, en « places » : moins de 1, l'une cache le visage de l'autre.
 * `w`, `h` : taille de la place en px ; `size` : largeur d'une Bouille à l'échelle 1, en px.
 */
export function gap(a: Spot, b: Spot, w: number, h: number, size: number): number {
  const s = (size * (depthScale(a.y) + depthScale(b.y))) / 2;
  return Math.hypot((((a.x - b.x) / 100) * w) / (s * 0.95), (((a.y - b.y) / 100) * h) / (s * 0.8));
}
