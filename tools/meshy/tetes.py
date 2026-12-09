"""Formes de tête : chaque tête de la planche « visages » devient une carte radiale r(θ, φ) autour du centre de la tête.

Repère de la Bouille (celui du site, three.js) : unité = rayon de la tête, centre en (0, 0, 0), y vers le haut,
regard vers +z. θ = angle depuis le sommet (0..π), φ = azimut (0 = face, +π/2 = côté x > 0).
Le nez et les oreilles (en saillie) sont bouchés dans la carte ; les oreilles deviennent des maillages à part.
"""
import numpy as np
from scipy import ndimage
import bpy  # noqa: F401 (rend mathutils disponible)
from mathutils import Vector
from mathutils.bvhtree import BVHTree

NT, NP = 72, 128  # résolution de la carte : θ (sommet -> dessous), φ (tour complet)


def directions():
    th = (np.arange(NT) + 0.5) / NT * np.pi
    ph = (np.arange(NP) / NP) * 2 * np.pi - np.pi
    T, P = np.meshgrid(th, ph, indexing='ij')
    d = np.stack([np.sin(T) * np.sin(P), np.cos(T), np.sin(T) * np.cos(P)], axis=-1)
    return d, th, ph


def bvh(V, F):
    return BVHTree.FromPolygons([Vector(v) for v in V], [tuple(int(i) for i in f) for f in F])


def cast(tree, origin, dirs, far=True, maxd=10.0):
    """Distance au dernier impact (surface extérieure : Meshy laisse des coques internes) ou au premier (`far=False`),
    et indice du triangle touché ; nan / -1 s'il n'y en a pas."""
    o = Vector(origin)
    flat = dirs.reshape(-1, 3)
    dist_out = np.full(len(flat), np.nan)
    face_out = np.full(len(flat), -1, np.int64)
    for i, d in enumerate(flat):
        dv = Vector(d)
        loc, _, idx, dist = tree.ray_cast(o, dv, maxd)
        if loc is None:
            continue
        if far:
            while True:
                loc2, _, idx2, d2 = tree.ray_cast(o + dv * (dist + 1e-4), dv, maxd)
                if loc2 is None:
                    break
                dist, idx = dist + 1e-4 + d2, idx2
        dist_out[i] = dist
        face_out[i] = idx
    return dist_out.reshape(dirs.shape[:-1]), face_out.reshape(dirs.shape[:-1])


def inpaint(r, mask, iters=2000):
    """Bouche les trous de la carte (mask = à remplir) par diffusion (équation de Laplace), φ périodique."""
    r = r.copy()
    good = ~mask
    r[mask] = np.nanmean(r[good])
    for _ in range(iters):
        up = np.vstack([r[:1], r[:-1]])
        dn = np.vstack([r[1:], r[-1:]])
        lf = np.roll(r, 1, axis=1)
        rt = np.roll(r, -1, axis=1)
        avg = (up + dn + lf + rt) / 4
        r[mask] = avg[mask]
    return r


def smooth_map(r, sigma=1.0):
    """Lissage léger (φ périodique)."""
    return ndimage.gaussian_filter(r, sigma, mode=['nearest', 'wrap'])


def sample_map(r, d):
    """Rayon de la carte `r` dans les directions `d` (n, 3), interpolation bilinéaire."""
    d = d / np.linalg.norm(d, axis=1, keepdims=True)
    th = np.arccos(np.clip(d[:, 1], -1, 1))
    ph = np.arctan2(d[:, 0], d[:, 2])
    ti = th / np.pi * NT - 0.5
    pi_ = (ph + np.pi) / (2 * np.pi) * NP
    t0 = np.clip(np.floor(ti).astype(int), 0, NT - 1)
    t1 = np.clip(t0 + 1, 0, NT - 1)
    ft = np.clip(ti - np.floor(ti), 0, 1)
    ft = np.where(ti < 0, 0, np.where(ti > NT - 1, 1, ft))
    p0 = np.floor(pi_).astype(int) % NP
    p1 = (p0 + 1) % NP
    fp = pi_ - np.floor(pi_)
    a = r[t0, p0] * (1 - fp) + r[t0, p1] * fp
    b = r[t1, p0] * (1 - fp) + r[t1, p1] * fp
    return a * (1 - ft) + b * ft
