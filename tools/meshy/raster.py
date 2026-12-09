"""Rendu orthographique minimal (numpy) : tampon de profondeur et d'indices de triangles, pour analyser une pièce.

Les triangles des planches Meshy sont minuscules : on pose quelques échantillons par triangle (pas de vrai remplissage).
"""
import numpy as np

SAMPLES = [(1 / 3, 1 / 3), (0.1, 0.1), (0.8, 0.1), (0.1, 0.8), (0.45, 0.1), (0.1, 0.45), (0.45, 0.45)]


def rot_y(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def raster(V, F, box, size, yaw=0.0, faces=None):
    """Vue de face (regard vers −z) après rotation `yaw` autour de y.
    box = (x0, y0, x1, y1) dans le repère tourné. Renvoie (indices de triangles (-1 = vide), profondeur z)."""
    P = V @ rot_y(yaw).T
    if faces is None:
        faces = np.arange(len(F))
    x0, y0, x1, y1 = box
    W = size
    H = int(round(size * (y1 - y0) / (x1 - x0)))
    zb = np.full(W * H, -1e9)
    ib = np.full(W * H, -1, np.int64)
    a, b, c = P[F[faces, 0]], P[F[faces, 1]], P[F[faces, 2]]
    for (u, w) in SAMPLES:
        p = a * (1 - u - w) + b * u + c * w
        ix = ((p[:, 0] - x0) / (x1 - x0) * W).astype(np.int64)
        iy = ((y1 - p[:, 1]) / (y1 - y0) * H).astype(np.int64)
        ok = (ix >= 0) & (ix < W) & (iy >= 0) & (iy < H)
        idx = iy[ok] * W + ix[ok]
        z = p[ok, 2]
        fi = faces[ok]
        order = np.lexsort((z, idx))
        idx, z, fi = idx[order], z[order], fi[order]
        last = np.r_[idx[1:] != idx[:-1], True]
        idx, z, fi = idx[last], z[last], fi[last]
        better = z > zb[idx]
        zb[idx[better]] = z[better]
        ib[idx[better]] = fi[better]
    return ib.reshape(H, W), zb.reshape(H, W)


def pix_to_xy(ix, iy, box, W, H):
    x0, y0, x1, y1 = box
    return x0 + (ix + 0.5) / W * (x1 - x0), y1 - (iy + 0.5) / H * (y1 - y0)
