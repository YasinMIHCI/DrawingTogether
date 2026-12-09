"""Lecture des planches 3D Meshy (12 têtes par planche, un seul OBJ texturé) : découpe en cellules, couleurs.

Utilisé par tools/meshy/extraire.py. Dépendances : numpy, scipy, pillow.
Repère des OBJ Meshy : y vers le haut, les têtes regardent vers +z ; planche de 4 colonnes × 3 lignes.
"""
import os, zipfile, io
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

# Planches livrées (nom de l'archive -> contenu). Ordre de lecture des cellules : ligne par ligne, de gauche à droite.
PLANCHES = {
    '20261208014450_6c91cecb.zip': 'bouille',      # la Bouille de référence entière
    '20261208023610_e72d5a97.zip': 'longues',      # coiffures longues (planche B)
    '20261208025355_ddb81c04.zip': 'courtes',      # coiffures courtes (planche A)
    '20261208050812_c1c0a1f4.zip': 'lunettes',
    '20261209153803_b643b6ee.zip': 'visages',      # formes de tête
    '20261209155633_73460e78.zip': 'barbes',
}


class Planche:
    """Maillage soudé d'une planche, avec texture et cellules."""

    def __init__(self, source, cache_dir):
        self.name = os.path.basename(source)
        os.makedirs(cache_dir, exist_ok=True)
        cache = os.path.join(cache_dir, self.name + '.npz')
        if os.path.exists(cache):
            d = np.load(cache)
            self.V, self.UV, self.F, self.FT = d['V'], d['UV'], d['F'], d['FT']
            self.tex = np.asarray(Image.open(os.path.join(cache_dir, self.name + '.png')).convert('RGB'))
        else:
            obj_text, tex = read_source(source)
            V, UV, F, FT = parse_obj(obj_text)
            # Soudure : Meshy duplique les sommets le long des coutures UV
            q = np.round(V * 2e5).astype(np.int64)
            _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
            inv = inv.reshape(-1)
            self.V = V[first]
            self.F = inv[F]
            self.UV = UV
            self.FT = FT
            self.tex = np.asarray(tex)
            np.savez(cache, V=self.V, UV=self.UV, F=self.F, FT=self.FT)
            tex.save(os.path.join(cache_dir, self.name + '.png'))
        self._cells = None
        self._fcol = None

    # ---- couleurs ----
    def face_colors(self):
        """Couleur de texture (0..1) au centre de chaque triangle."""
        if self._fcol is None:
            uv = self.UV[self.FT].mean(axis=1)
            self._fcol = sample(self.tex, uv)
        return self._fcol

    def vertex_colors(self):
        uvc = np.zeros((len(self.V), 2), np.float64)
        cnt = np.zeros(len(self.V))
        for k in range(3):
            np.add.at(uvc, self.F[:, k], self.UV[self.FT[:, k]])
            np.add.at(cnt, self.F[:, k], 1)
        return sample(self.tex, uvc / np.maximum(cnt, 1)[:, None])

    # ---- cellules ----
    def cells(self):
        """Indices des triangles de chacune des 12 cellules (4 colonnes × 3 lignes)."""
        if self._cells is not None:
            return self._cells
        n = len(self.V)
        e = np.concatenate([self.F[:, [0, 1]], self.F[:, [1, 2]], self.F[:, [2, 0]]])
        g = coo_matrix((np.ones(len(e), np.int8), (e[:, 0], e[:, 1])), shape=(n, n))
        _, lab = connected_components(g, directed=False)
        flab = lab[self.F[:, 0]]
        cen = self.V[self.F].mean(axis=1)
        # Centre de chaque composante (pondéré par le nombre de triangles)
        nc = lab.max() + 1
        cnt = np.bincount(flab, minlength=nc).astype(np.float64)
        cx = np.bincount(flab, cen[:, 0], nc) / np.maximum(cnt, 1)
        cy = np.bincount(flab, cen[:, 1], nc) / np.maximum(cnt, 1)
        big = cnt > 2000
        xs = np.sort(cx[big]); ys = np.sort(cy[big])
        # Colonnes et lignes : coupures aux plus grands écarts entre centres des grandes composantes
        col_cut = cuts(cx[big], 4)
        row_cut = cuts(cy[big], 3)
        col = np.searchsorted(col_cut, cx)
        row = 2 - np.searchsorted(row_cut, cy)  # ligne 0 en haut
        cell_of_comp = row * 4 + col
        fcell = cell_of_comp[flab]
        self._cells = [np.nonzero(fcell == i)[0] for i in range(12)]
        return self._cells


def cuts(vals, k):
    """k groupes le long d'un axe : seuils au milieu des k−1 plus grands écarts."""
    v = np.sort(vals)
    gaps = np.diff(v)
    idx = np.sort(np.argsort(gaps)[-(k - 1):])
    return np.array([(v[i] + v[i + 1]) / 2 for i in idx])


def read_source(source):
    """Archive .zip de Meshy ou dossier déjà décompressé -> (texte OBJ, texture de base)."""
    if os.path.isdir(source):
        names = os.listdir(source)
        obj = [n for n in names if n.endswith('.obj')][0]
        tex = [n for n in names if n.endswith('.jpeg') and '_' not in n.replace('texture_pbr_', '')][0]
        with open(os.path.join(source, obj)) as f:
            text = f.read()
        return text, Image.open(os.path.join(source, tex)).convert('RGB')
    with zipfile.ZipFile(source) as z:
        names = z.namelist()
        obj = [n for n in names if n.endswith('.obj')][0]
        tex = [n for n in names if n.endswith('.jpeg') and not any(s in n for s in ('metallic', 'roughness', 'normal'))][0]
        text = z.read(obj).decode()
        return text, Image.open(io.BytesIO(z.read(tex))).convert('RGB')


def parse_obj(text):
    v, vt, f = [], [], []
    for line in text.splitlines():
        if line.startswith('v '):
            v.append(line[2:])
        elif line.startswith('vt '):
            vt.append(line[3:])
        elif line.startswith('f '):
            f.append(line[2:].replace('/', ' '))
    V = np.array(' '.join(v).split(), np.float64).reshape(-1, 3)
    UV = np.array(' '.join(vt).split(), np.float64).reshape(-1, 2)
    FF = np.array(' '.join(f).split(), np.int64).reshape(-1, 6) - 1
    return V, UV, FF[:, [0, 2, 4]], FF[:, [1, 3, 5]]


def sample(tex, uv):
    h, w = tex.shape[:2]
    x = np.clip((uv[:, 0] % 1.0) * w, 0, w - 1).astype(np.int64)
    y = np.clip((1 - uv[:, 1] % 1.0) * h, 0, h - 1).astype(np.int64)
    return tex[y, x].astype(np.float64) / 255.0


def hsv(rgb):
    """rgb (n, 3) 0..1 -> h (0..360), s, v."""
    r, g, b = rgb[:, 0], rgb[:, 1], rgb[:, 2]
    mx = rgb.max(axis=1); mn = rgb.min(axis=1); d = mx - mn
    h = np.zeros(len(rgb))
    m = d > 1e-6
    rr = m & (mx == r); gg = m & (mx == g) & ~rr; bb = m & ~rr & ~gg
    h[rr] = (60 * ((g[rr] - b[rr]) / d[rr])) % 360
    h[gg] = 60 * ((b[gg] - r[gg]) / d[gg]) + 120
    h[bb] = 60 * ((r[bb] - g[bb]) / d[bb]) + 240
    s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0)
    return h, s, mx


def submesh(V, F, faces):
    """Sous-maillage (sommets renumérotés) des triangles `faces`."""
    f = F[faces]
    used, inv = np.unique(f.reshape(-1), return_inverse=True)
    return V[used], inv.reshape(-1, 3), used
