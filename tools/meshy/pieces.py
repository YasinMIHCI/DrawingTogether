"""Pièces posées sur la tête (coiffures, lunettes, barbes) : recalage d'une cellule sur les têtes canoniques,
découpe par couleur, nettoyage, allègement et couleurs de sommets (zone, occlusion, sillons)."""
import numpy as np
from scipy import ndimage, optimize
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree
import bpy  # noqa: F401 (mathutils)
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from planches import submesh, hsv
from raster import raster
from tetes import sample_map, directions
from traits import skin_class

# Écart canonique des yeux (repère des formes de tête)
EYE_X = 0.4623
EYE_Y = -0.126


def rot(yaw, pitch):
    cy, sy, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    return Rx @ Ry


def face_adjacency(F, n):
    """Matrice creuse triangle -> sommets (pour lisser des valeurs par triangle sur leurs voisins)."""
    m = len(F)
    rows = np.repeat(np.arange(m), 3)
    return coo_matrix((np.ones(3 * m), (rows, F.reshape(-1))), shape=(m, n)).tocsr()


def smooth_faces(F, n, val, iters=2):
    """Moyenne des valeurs par triangle sur les triangles voisins (par les sommets), `iters` fois."""
    A = face_adjacency(F, n)
    deg_v = np.asarray(A.sum(0)).ravel()
    out = val.astype(np.float64)
    for _ in range(iters):
        vv = (A.T @ out) / np.maximum(deg_v, 1)
        out = (A @ vv) / 3
    return out


def visible(V, F, size=700, views=None):
    """Triangles vus d'au moins une direction (élimine les coques internes laissées par Meshy)."""
    if views is None:
        views = [(y, p) for p in (-0.9, -0.45, 0, 0.45, 0.9) for y in np.linspace(0, 2 * np.pi, 8, endpoint=False)] + [(0, 1.5), (0, -1.5)]
    seen = np.zeros(len(F), bool)
    c = V.mean(0)
    rad = np.linalg.norm(V - c, axis=1).max() * 1.02
    for (y, p) in views:
        P = (V - c) @ rot(y, p).T
        ib, _ = raster(P, F, (-rad, -rad, rad, rad), size)
        seen[ib[ib >= 0]] = True
    return seen


def eye_frame(p, faces, eyes):
    """Repère canonique d'une cellule d'après ses yeux : échelle (écart des yeux), x, y ; z au milieu du haut du crâne.
    Renvoie (échelle, origine Meshy)."""
    (x1, y1, _, _), (x2, y2, _, _) = eyes
    s = 2 * EYE_X / (x2 - x1)
    ey = (y1 + y2) / 2
    Vc = p.V[np.unique(p.F[faces])]
    up = Vc[Vc[:, 1] > ey]
    return s, np.array([(x1 + x2) / 2, ey - EYE_Y / s, (up[:, 2].max() + up[:, 2].min()) / 2])


def fit_frame(p, faces, eyes, skull):
    """Repère canonique d'une cellule dont le crâne est caché (cheveux) : x, y, échelle par les yeux ; z (et un
    léger recalage vertical) en collant la peau visible du visage sur la carte `skull`. Renvoie (fonction, erreur)."""
    s, O = eye_frame(p, faces, eyes)
    fc = p.face_colors()
    sk = smooth_faces(p.F[faces], len(p.V), skin_class(fc[faces]).astype(float)) > 0.6
    cen = p.V[p.F[faces]].mean(1)
    q0 = (cen - O) * s
    sel = sk & (np.abs(q0[:, 0]) < 0.8) & (q0[:, 1] > -0.95) & (q0[:, 1] < 0.35)
    mid = sel & (np.abs(q0[:, 0]) < 0.25) & (np.abs(q0[:, 1] + 0.2) < 0.25)
    zfront = sample_map(skull, np.array([[0, -0.2, 1.0]]))[0] * 0.98
    z0 = zfront - np.percentile(q0[mid, 2], 90)
    P = q0[sel]
    P = P[P[:, 2] + z0 > zfront - 0.6]

    def res(x):
        q = P + np.array([0, x[0], z0 + x[1]])
        n = np.linalg.norm(q, axis=1)
        return n - sample_map(skull, q / n[:, None])
    r = optimize.least_squares(res, [0.0, 0.0], bounds=([-0.1, -0.4], [0.1, 0.4]), loss='soft_l1', f_scale=0.02)
    t = np.array([0, r.x[0], z0 + r.x[1]])
    return (lambda X: (X - O) * s + t), float(np.median(np.abs(r.fun)))


def color_mask(fc, kind):
    h, s, v = hsv(fc)
    if kind == 'hair':
        return (v < 0.5) & (s > 0.3) & ((h < 45) | (h > 330))
    raise ValueError(kind)


def to_mean(V, r_from, r_to):
    """Passe une pièce posée sur la tête `r_from` sur la tête `r_to` (déplacement radial)."""
    n = np.linalg.norm(V, axis=1, keepdims=True)
    d = V / n
    return V + d * (sample_map(r_to, d) - sample_map(r_from, d))[:, None]


def boundary_verts(F, n):
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), axis=1)
    u, c = np.unique(e, axis=0, return_counts=True)
    b = np.zeros(n, bool)
    b[u[c == 1].reshape(-1)] = True
    return b


def vertex_rings(F, n, seed, rings):
    """Distance (en anneaux d'arêtes) de chaque sommet aux sommets `seed`, plafonnée à `rings`."""
    A = coo_matrix((np.ones(len(F) * 6), (np.concatenate([F[:, 0], F[:, 1], F[:, 2], F[:, 1], F[:, 2], F[:, 0]]),
                                          np.concatenate([F[:, 1], F[:, 2], F[:, 0], F[:, 0], F[:, 1], F[:, 2]]))), shape=(n, n)).tocsr()
    d = np.full(n, rings, np.int64)
    cur = seed.copy()
    d[cur] = 0
    for k in range(1, rings):
        nxt = (A @ cur.astype(np.float64)) > 0
        nxt &= d == rings
        d[nxt] = k
        cur = cur | nxt
    return d


def bake(V, F, occluders, rays=28, maxd=0.45, seed=1):
    """Occlusion ambiante par sommet (1 = dégagé) : rayons dans l'hémisphère de la normale."""
    from glb import vertex_normals
    N = vertex_normals(V, F)
    allV = np.concatenate([V] + [o[0] for o in occluders])
    allF = [F]
    off = len(V)
    for (ov, of) in occluders:
        allF.append(of + off)
        off += len(ov)
    allF = np.concatenate(allF)
    tree = BVHTree.FromPolygons([Vector(v) for v in allV], [tuple(int(i) for i in f) for f in allF])
    rng = np.random.default_rng(seed)
    dirs = rng.normal(size=(rays, 3))
    dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    ao = np.zeros(len(V))
    for i in range(len(V)):
        n = N[i]
        o = Vector(V[i] + n * 2e-3)
        free = 0.0
        tot = 0.0
        for d in dirs:
            c = d @ n
            if c < 0:
                d = -d
                c = -c
            w = c
            tot += w
            loc = tree.ray_cast(o, Vector(d), maxd)[0]
            if loc is None:
                free += w
            else:
                free += w * min(1.0, (Vector(loc) - o).length / maxd) ** 2
        ao[i] = free / max(tot, 1e-9)
    return ao, N


def zone_colors(n, zone, ao, groove=None):
    c = np.ones((n, 4))
    c[:, 0] = (zone + 0.5) / 8
    c[:, 1] = np.clip(ao, 0, 1)
    c[:, 2] = 1.0 if groove is None else np.clip(groove, 0, 1)
    return c


def head_mesh(r, dirs=None):
    """Maillage de la tête (carte radiale) pour l'occlusion."""
    if dirs is None:
        dirs, _, _ = directions()
    NT, NP = r.shape
    V = (dirs * r[..., None]).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(NT - 1), np.arange(NP), indexing='ij')
    a = i * NP + j; b = i * NP + (j + 1) % NP; c = (i + 1) * NP + (j + 1) % NP; d = (i + 1) * NP + j
    F = np.concatenate([np.stack([a, d, c], -1).reshape(-1, 3), np.stack([a, c, b], -1).reshape(-1, 3)])
    return V, F


def groove_from_texture(Vd, Vo, Fo, lum):
    """Sillons : luminance de la texture d'origine (triangle le plus proche), rapportée à sa moyenne locale."""
    cen = Vo[Fo].mean(1)
    tree = cKDTree(cen)
    _, idx = tree.query(Vd, k=6)
    L = np.median(lum[idx], axis=1)
    _, idx2 = tree.query(Vd, k=60)
    Lm = np.mean(lum[idx2], axis=1)
    rel = L / np.maximum(Lm, 1e-3)
    return np.clip(0.55 + 0.45 * (rel - 0.55) / 0.45, 0.35, 1.0)


def clearance(V, F, head, margin=0.02, root_rings=5, root_depth=0.045, near=0.1):
    """Garde la pièce hors du crâne (marge douce) et enfonce ses racines : sommets du bord proches du crâne,
    progressivement sur `root_rings` anneaux. `head` : carte radiale de la tête qui porte la pièce."""
    n = np.linalg.norm(V, axis=1)
    d = V / n[:, None]
    r = sample_map(head, d)
    gap = n - r
    eps = 0.015
    soft = 0.5 * (gap + margin + np.sqrt((gap - margin) ** 2 + eps ** 2))
    b = boundary_verts(F, len(V)) & (gap < near)
    ring = vertex_rings(F, len(V), b, root_rings)
    w = 1 - ring / root_rings  # 1 au bord, 0 à root_rings anneaux
    new = soft * (1 - w) + (np.minimum(gap, 0.0) - root_depth) * w
    keep_far = gap > near
    new[keep_far] = gap[keep_far]
    return d * (r + new)[:, None]
