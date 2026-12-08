import { distanceField } from './border';

/**
 * Lasso dessin : dans la zone entourée au lasso, ne garde que le dessin lui-même
 * (les traits et tout ce qu'ils enferment). Peindre ensuite dans la sélection ne déborde pas.
 *
 * `gap` = taille (px) des trous qu'on considère comme fermés : 0 = seuls les traits vraiment
 * fermés comptent ; plus grand = un trait laissé un peu ouvert ferme quand même la forme.
 *
 * Méthode : les traits sont épaissis de `gap`, puis on « inonde » depuis l'extérieur du lasso.
 * Ce qui n'est pas atteint est enfermé par le dessin. L'extérieur atteint est ensuite
 * regonflé de `gap` pour que la sélection colle aux traits.
 */
export function smartLassoMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  lasso: Uint8Array,
  gap: number,
  alphaMin = 64,
): Uint8Array | null {
  // On travaille dans le rectangle du lasso (avec une marge), pour aller vite sur une grande toile
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (!lasso[row + x]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  const m = Math.ceil(gap) + 2;
  x0 -= m;
  y0 -= m;
  x1 += m;
  y1 += m;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const n = w * h;
  const inLasso = (i: number) => {
    const x = (i % w) + x0;
    const y = ((i / w) | 0) + y0;
    return x >= 0 && y >= 0 && x < width && y < height && lasso[y * width + x] === 1;
  };

  // Traits à l'intérieur du lasso
  const lines = new Uint8Array(n);
  let any = false;
  for (let i = 0; i < n; i++) {
    if (!inLasso(i)) continue;
    const x = (i % w) + x0;
    const y = ((i / w) | 0) + y0;
    if (rgba[(y * width + x) * 4 + 3] >= alphaMin) {
      lines[i] = 1;
      any = true;
    }
  }
  if (!any) return null;

  // Barrière = traits épaissis de `gap` (les petits trous se referment)
  let barrier = lines;
  if (gap > 0) {
    const d = distanceField(lines, w, h);
    barrier = new Uint8Array(n);
    for (let i = 0; i < n; i++) barrier[i] = d[i] <= gap ? 1 : 0;
  }

  // Inondation depuis l'extérieur du lasso
  const outside = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < n; i++) {
    if (!inLasso(i) && !barrier[i]) {
      outside[i] = 1;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % w;
    const push = (j: number) => {
      if (!outside[j] && !barrier[j]) {
        outside[j] = 1;
        queue[tail++] = j;
      }
    };
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < n - w) push(i + w);
  }

  // L'extérieur atteint, regonflé de `gap`, jusqu'au bord des traits
  let outer = outside;
  if (gap > 0) {
    const d = distanceField(outside, w, h);
    outer = new Uint8Array(n);
    for (let i = 0; i < n; i++) outer[i] = d[i] <= gap ? 1 : 0;
  }

  const mask = new Uint8Array(width * height);
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (!inLasso(i)) continue;
    // Les traits sont toujours gardés (on peut repeindre dessus)
    if (outer[i] && !lines[i]) continue;
    const x = (i % w) + x0;
    const y = ((i / w) | 0) + y0;
    mask[y * width + x] = 1;
    count++;
  }
  return count ? mask : null;
}

/** Sensibilité (0 à 100) → taille des trous fermés, selon la taille du dessin. */
export function gapForSensitivity(sensitivity: number, width: number, height: number): number {
  const max = Math.max(8, Math.round(Math.max(width, height) / 40));
  return Math.round(((100 - Math.max(0, Math.min(100, sensitivity))) / 100) * max);
}
