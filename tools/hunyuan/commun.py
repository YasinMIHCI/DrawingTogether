"""Outils communs aux scripts Hunyuan : classes de couleur, soudure, voisinage, recalage sur la tête v2.

Repère de travail : celui de three.js (x à droite, y en haut, z vers l'avant), unité = rayon de la tête v2,
centre de la tête en (0, 0, 0). C'est aussi le repère des OBJ de Hunyuan (Y en haut, la Bouille regarde vers +Z).
Tout tourne avec le Python qui a `bpy` (pip install bpy==5.3.0 numpy scipy pillow).
"""
import os
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.normpath(os.path.join(ICI, '..', '..'))
GLB_V2 = os.path.join(RACINE, 'public', 'models', 'bouille-v2.glb')


# ---------------------------------------------------------------- Couleurs

def hsv(C):
    """Teinte (degrés), saturation, valeur de couleurs RVB (0..1)."""
    r, g, b = C[:, 0], C[:, 1], C[:, 2]
    mx = C.max(1)
    mn = C.min(1)
    d = mx - mn + 1e-6
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / (mx + 1e-6), mx


def classify(C):
    """Cheveux (brun foncé, très saturé ; ou presque noir) et peau (claire, peu saturée) d'après la texture."""
    h, s, v = hsv(C)
    hair = ((v < 0.5) & (s > 0.45) & ((h < 45) | (h > 330))) | (v < 0.16)
    skin = (v > 0.72) & (s > 0.18) & (s < 0.62) & ((h < 40) | (h > 340))
    return hair, skin


def clothes(C, P):
    """Haut jaune, pantalon bleu, chaussures brunes (bas du modèle) : la Bouille entière de Hunyuan."""
    h, s, v = hsv(C)
    hair, _ = classify(C)
    shirt = (h > 38) & (h < 60) & (s > 0.45) & (v > 0.55)
    pants = (h > 190) & (h < 240) & (s > 0.3)
    shoe = (~hair) & (h < 35) & (s > 0.45) & (v >= 0.3) & (v < 0.75) & (P[:, 1] < np.percentile(P[:, 1], 15))
    return shirt, pants, shoe


# ---------------------------------------------------------------- Maillage

def weld(V, T, eps=1e-5):
    """Fusionne les sommets confondus (arrondi à eps)."""
    k = np.round(V / eps).astype(np.int64)
    _, idx, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
    return V[idx], inv.reshape(-1)[T]


def normals(V, T):
    """Normales et aires des triangles."""
    n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    ar = np.linalg.norm(n, axis=1)
    return n / (ar[:, None] + 1e-12), ar / 2


def face_adj(T):
    """Matrice creuse des triangles voisins (par une arête)."""
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    f = np.tile(np.arange(len(T)), 3)
    e.sort(1)
    key = e[:, 0].astype(np.int64) * 10_000_000 + e[:, 1]
    o = np.argsort(key)
    key, f = key[o], f[o]
    same = key[1:] == key[:-1]
    a, b = f[:-1][same], f[1:][same]
    n = len(T)
    return coo_matrix((np.ones(len(a) * 2), (np.r_[a, b], np.r_[b, a])), shape=(n, n)).tocsr()


def vert_adj(T, n):
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    return coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()


def smooth_labels(A, lab, it=3):
    """Vote des voisins : supprime le bruit de la texture (taches, reflets)."""
    deg = np.asarray(A.sum(1)).ravel() + 1
    x = lab.astype(float)
    for _ in range(it):
        x = (A @ x + x) / deg
    return x > 0.5


def components(A, idx):
    """Composantes connexes des faces `idx` (indices dans A)."""
    return connected_components(A[idx][:, idx], directed=False)


def cells(V, T, ncol, nrow):
    """Cases d'une planche (têtes en grille) : coupe aux plus grands vides en x et en y."""
    cen = V[T].mean(1)

    def split(x, k):
        hist, edges = np.histogram(x, bins=400)
        empty = hist == 0
        runs = []
        i = 0
        while i < len(hist):
            if empty[i]:
                j = i
                while j < len(hist) and empty[j]:
                    j += 1
                if i > 0 and j < len(hist):
                    runs.append((j - i, (edges[i] + edges[j]) / 2))
                i = j
            else:
                i += 1
        runs.sort(reverse=True)
        cuts = sorted(c for _, c in runs[:k - 1])
        return np.searchsorted(cuts, x)

    return split(-cen[:, 1], nrow) * ncol + split(cen[:, 0], ncol)


# ---------------------------------------------------------------- Tête v2 (cible du recalage)

def sample_surface(V, T, n, seed=0):
    rng = np.random.default_rng(seed)
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    idx = rng.choice(len(T), n, p=ar / ar.sum())
    r1, r2 = rng.random(n), rng.random(n)
    s = np.sqrt(r1)
    return a[idx] * (1 - s)[:, None] + b[idx] * (s * (1 - r2))[:, None] + c[idx] * (s * r2)[:, None]


def charger_v2(glb=GLB_V2):
    """Ouvre le modèle v2 dans une scène Blender vide. Renvoie la scène et la cible de recalage (tête v2, repère three)."""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    sc = bpy.context.scene
    ob = sc.objects['head']
    me = ob.data
    me.calc_loop_triangles()
    V = np.array([tuple(ob.matrix_world @ v.co) for v in me.vertices])
    T = np.array([tuple(t.vertices) for t in me.loop_triangles])
    return sc, HeadTarget(np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1), T)  # Blender (z haut, avant −y) -> three


class HeadTarget:
    """Surface de la tête v2 : points, rayon selon la direction (la tête est étoilée autour de son centre)."""
    NT, NP = 72, 144

    def __init__(self, V, T):
        self.pts = sample_surface(V, T, 80000)
        self.tree = cKDTree(self.pts)
        p = self.pts
        self.front = p[(p[:, 2] > 0.35) & (p[:, 1] < 0.45) & (p[:, 1] > -0.85) & (np.abs(p[:, 0]) < 0.85)]
        i, j, r = self._bins(p)
        G = np.zeros((self.NT, self.NP))
        np.maximum.at(G, (i, j), r)
        for _ in range(10):  # cases vides : voisines
            z = G == 0
            if not z.any():
                break
            Gp = np.pad(G, 1, mode='edge')
            nb = np.max([Gp[1 + a:self.NT + 1 + a, 1 + b:self.NP + 1 + b] for a in (-1, 0, 1) for b in (-1, 0, 1)], axis=0)
            G[z] = nb[z]
        self.grid = G

    def _bins(self, P):
        r = np.linalg.norm(P, axis=1) + 1e-9
        th = np.arccos(np.clip(P[:, 1] / r, -1, 1))
        ph = np.arctan2(P[:, 0], P[:, 2])
        i = np.clip((th / np.pi * self.NT).astype(int), 0, self.NT - 1)
        j = np.clip(((ph + np.pi) / (2 * np.pi) * self.NP).astype(int), 0, self.NP - 1)
        return i, j, r

    def radius(self, P):
        i, j, r = self._bins(P)
        return self.grid[i, j], r

    def fit(self, P, both=False):
        """Similitude (échelle s, translation t) qui pose les points de peau du visage sur la tête v2.
        `both` : recalage dans les deux sens (l'avant de la tête cherche aussi le visage) : l'échelle ne peut pas rétrécir."""
        c0 = (P.min(0) + P.max(0)) / 2
        s = 1.9 / (P[:, 0].max() - P[:, 0].min())
        t = -c0 * s
        t[2] = -(P[:, 2].max() * s) + 0.95
        t[1] = -c0[1] * s - 0.2
        for _ in range(60):
            d, j = self.tree.query(P * s + t)
            w = d < np.percentile(d, 80)
            s, t = _similarity(P[w], self.pts[j[w]])
        if both:
            for _ in range(80):
                Q = P * s + t
                d1, j1 = self.tree.query(Q)
                w1 = d1 < np.percentile(d1, 85)
                d2, j2 = cKDTree(Q).query(self.front)
                w2 = d2 < np.percentile(d2, 85)
                s, t = _similarity(np.concatenate([P[w1], P[j2[w2]]]), np.concatenate([self.pts[j1[w1]], self.front[w2]]))
        d, _ = self.tree.query(P * s + t)
        return s, t, float(np.median(d))

    def push_out(self, V, T, margin=0.035, it=12):
        """Écarte les cheveux de la tête (elle ne doit jamais passer au travers), en douceur."""
        rh, r = self.radius(V)
        d = np.maximum(0, rh + margin - r)
        A = vert_adj(T, len(V))
        deg = np.asarray(A.sum(1)).ravel() + 1e-9
        for _ in range(it):
            d = np.maximum(d, (A @ d) / deg * 0.92)
        return V * ((r + d) / r)[:, None]


def _similarity(src, dst):
    pm, mm = src.mean(0), dst.mean(0)
    pc, mc = src - pm, dst - mm
    s = (pc * mc).sum() / (pc * pc).sum()
    return s, mm - s * pm


# ---------------------------------------------------------------- Blender

def bvh(obs):
    from mathutils.bvhtree import BVHTree
    verts, polys = [], []
    for b in obs:
        mw = b.matrix_world
        off = len(verts)
        verts += [mw @ v.co for v in b.data.vertices]
        polys += [[off + i for i in p.vertices] for p in b.data.polygons]
    return BVHTree.FromPolygons(verts, polys)


def ao_dirs(n, seed=7):
    import random
    from mathutils import Vector
    rnd = random.Random(seed)
    dirs = []
    while len(dirs) < n:
        d = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
        if 0.1 < d.length <= 1:
            dirs.append(d.normalized())
    return dirs


def occlusion(me, tree, rays=14, dist=0.35, strength=1.3):
    """Occlusion ambiante par sommet (1 = à l'air, 0 = au fond d'un creux) : rayons dans l'hémisphère de la normale."""
    dirs = ao_dirs(rays)
    out = []
    for v in me.vertices:
        hit = 0.0
        for d in dirs:
            if d.dot(v.normal) < 0:
                d = -d
            loc, _, _, dd = tree.ray_cast(v.co + v.normal * 0.004, d, dist)
            if loc is not None:
                hit += 1 - dd / dist
        out.append(max(0.0, 1 - strength * hit / rays))
    return out


def export_glb(obs, path, texcoords=True):
    import bpy
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                              export_texcoords=texcoords, export_normals=True, export_vertex_color='ACTIVE',
                              export_all_vertex_colors=True, export_materials='PLACEHOLDER')
