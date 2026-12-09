/**
 * Bordure : contour de la couleur choisie autour de ce qui est dessiné sur un calque,
 * placé derrière le dessin. Distance euclidienne exacte (Felzenszwalb) : rapide même sur une grande toile.
 */

const INF = 1e20;

/** Distance euclidienne au carré, sur une ligne (en place). */
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dq = q - v[k];
    d[q] = dq * dq + f[v[k]];
  }
}

/** Distance (en pixels) de chaque pixel au pixel « plein » le plus proche (0 sur les pixels pleins). */
export function distanceField(inside: Uint8Array, width: number, height: number): Float64Array {
  const n = Math.max(width, height);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const grid = new Float64Array(width * height);
  for (let i = 0; i < grid.length; i++) grid[i] = inside[i] ? 0 : INF;
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) f[y] = grid[y * width + x];
    edt1d(f, height, d, v, z);
    for (let y = 0; y < height; y++) grid[y * width + x] = d[y];
  }
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) f[x] = grid[row + x];
    edt1d(f, width, d, v, z);
    for (let x = 0; x < width; x++) grid[row + x] = Math.sqrt(d[x]);
  }
  return grid;
}

/**
 * Ajoute une bordure de `size` px et de couleur `rgb` autour des pixels visibles de `img` (modifié en place),
 * derrière le dessin. Renvoie false si le calque est vide.
 */
export function addBorder(img: ImageData, size: number, rgb: [number, number, number]): boolean {
  const { width: w, height: h, data } = img;
  const inside = new Uint8Array(w * h);
  let any = false;
  for (let i = 0; i < inside.length; i++) {
    if (data[i * 4 + 3] >= 128) {
      inside[i] = 1;
      any = true;
    }
  }
  if (!any) return false;
  const dist = distanceField(inside, w, h);
  const [r, g, b] = rgb;
  for (let i = 0; i < inside.length; i++) {
    // Bord adouci sur un pixel
    const cover = Math.max(0, Math.min(1, size + 1 - dist[i]));
    if (cover <= 0) continue;
    const p = i * 4;
    const da = data[p + 3] / 255;
    const ba = cover * (1 - da); // la bordure passe derrière
    const oa = da + ba;
    if (oa <= 0) continue;
    data[p] = Math.round((data[p] * da + r * ba) / oa);
    data[p + 1] = Math.round((data[p + 1] * da + g * ba) / oa);
    data[p + 2] = Math.round((data[p + 2] * da + b * ba) / oa);
    data[p + 3] = Math.round(oa * 255);
  }
  return true;
}
