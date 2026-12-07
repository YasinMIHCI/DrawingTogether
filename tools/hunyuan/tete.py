"""Étape 2 : la tête de la Bouille entière de Hunyuan (.npz de importer.py) -> head, ears, nose de public/models/bouille-v2.glb.

Lancer : python tools/hunyuan/tete.py travail/bouille.npz
(puis refaire les coiffures et le corps, qui se recalent sur cette tête : voir README.md)

Le modèle Hunyuan n'a pas de crâne sous les cheveux, et ses yeux, sourcils et bouche sont sculptés. Le site, lui, dessine
le visage (expressions, couleurs, peinture) sur une tête lisse. On reconstruit donc :
  head  : surface lisse « en étoile » autour du centre (rayon selon la direction, sphère géodésique). Données : la peau
          (visage, joues, mâchoire, dessous du menton, côtés), sans les yeux, le nez, les oreilles ni le cou. Ailleurs, la
          surface est prolongée en douceur (énergie de courbure minimale), avec un dôme un peu sous la coque lissée des
          cheveux et un dessous plat ; elle reste à l'intérieur des cheveux.
  ears  : ellipsoïdes à la place et à la taille des oreilles de Hunyuan, avec un léger creux devant.
  nose  : boule ajustée sur le nez de Hunyuan.
Couleurs : R = zone (peau, nez), G = occlusion, B = 1 ; UV de la tête : projection de face (u = x/2 + 0,5, v = y/2 + 0,5),
comme l'ancienne tête : le visage dessiné par le site garde le même repère.
"""
import os
import sys
import math
import time
import argparse
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix, identity, diags
from scipy.sparse.linalg import spsolve

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import commun as cm
import corps

# Repère : celui où le visage Hunyuan tombait sur l'ancienne tête v2 (recalage), descendu pour que le col soit au cou (-0,86).
# La tête garde ainsi la taille et la place du corps.
S = 3.3383103
T = np.array([-0.0031225, -2.2755408 - 0.186077, 0.1939197])
EYES = [(-0.41, -0.03), (0.41, -0.03)]  # centres des yeux (x, y)
NOSE = (0.0, -0.186)
SKIN_Z, NOSE_Z = 0.5 / 8, 1.5 / 8
T0 = time.time()


def lg(*a):
    print('%.1f' % (time.time() - T0), *a, flush=True)


def icosphere(level):
    """Sphère géodésique : les sommets d'un niveau gardent leurs numéros aux niveaux suivants."""
    t = (1 + 5 ** 0.5) / 2
    V = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1),
         (-t, 0, -1), (-t, 0, 1)]
    V = [np.array(v, float) / np.linalg.norm(v) for v in V]
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8),
         (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    levels = [(np.array(V), np.array(F))]
    for _ in range(level):
        cache = {}

        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache:
                m = V[a] + V[b]
                V.append(m / np.linalg.norm(m))
                cache[k] = len(V) - 1
            return cache[k]

        F2 = []
        for a, b, c in F:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
            F2 += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        F = F2
        levels.append((np.array(V), np.array(F)))
    return levels


def charger(npz):
    d = np.load(npz)
    V, Tr = cm.weld(d['V'].astype(np.float64), d['T'], 1e-5)
    V, Tr, ok = corps.weld_kd(V, Tr, 1e-7)
    return V * S + T, Tr, d['C'][ok]


def classes(V, Tr, C):
    P = V[Tr].mean(1)
    N, Ar = cm.normals(V, Tr)
    h, s, v = cm.hsv(C)
    hair, _ = cm.classify(C)
    white = (v > 0.78) & (s < 0.16)
    shirt, _, _ = cm.clothes(C, P)
    eye = np.any([(np.hypot(P[:, 0] - ex, P[:, 1] - ey) < 0.25) & (P[:, 2] > 0.4) for ex, ey in EYES], axis=0)
    ear = (np.abs(P[:, 0]) > 0.75) & (P[:, 1] > -0.45) & (P[:, 1] < 0.15) & (P[:, 2] > 0.05) & (P[:, 2] < 0.6)
    nose = (np.hypot(P[:, 0] - NOSE[0], P[:, 1] - NOSE[1]) < 0.11) & (P[:, 2] > 0.7)
    neck = ((P[:, 1] < -0.79) | ((P[:, 1] < -0.6) & (np.hypot(P[:, 0], P[:, 2] - 0.3) < 0.32))) & (np.abs(N[:, 1]) < 0.7)
    head = (P[:, 1] > -0.9) & (P[:, 1] < 1.5)
    skin = head & ~hair & ~white & ~shirt & ~ear & ~nose & ~neck & ~eye
    # coque des cheveux : grosses masses seulement (pas les sourcils, les iris ni la bouche)
    A = cm.face_adj(Tr)
    hf = np.where(hair & head)[0]
    nc, lab = cm.components(A, hf)
    area = np.bincount(lab, weights=Ar[hf], minlength=nc)
    hf = hf[(area > area.max() * 0.04)[lab]]
    return P, np.where(skin)[0], hf, np.where(ear & ~hair)[0], np.where(nose)[0]


class Radial:
    """Rayon de la tête selon la direction, sur une sphère géodésique (niveau 6 : 40 962 directions)."""

    def __init__(self, level=6):
        self.levels = icosphere(level)
        self.D, F = self.levels[level]
        n = len(self.D)
        self.tree = cKDTree(self.D)
        e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
        Adj = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
        Adj = ((Adj + Adj.T) > 0).astype(float)
        deg = np.asarray(Adj.sum(1)).ravel()
        self.L = identity(n) - diags(1 / deg) @ Adj
        self.K = diags(deg) - Adj
        self.LL = self.L.T @ self.L

    def per_vertex(self, V, Tr, faces, npts, reduce):
        """Rayon des points de ces faces, regroupés par direction (au moins 2 points)."""
        n = len(self.D)
        pts = cm.sample_surface(V, Tr[faces], npts, seed=1)
        r = np.linalg.norm(pts, axis=1)
        _, j = self.tree.query(pts / r[:, None])
        o = np.argsort(j)
        js, rs = j[o], r[o]
        a, b = np.searchsorted(js, np.arange(n)), np.searchsorted(js, np.arange(n), side='right')
        out = np.full(n, np.nan)
        for i in np.where(b - a >= 2)[0]:
            out[i] = reduce(rs[a[i]:b[i]])
        return out

    def smooth(self, w, d, alpha, beta=0.0):
        return spsolve((diags(w) + alpha * self.LL + beta * self.K).tocsc(), w * d)

    def at(self, P):
        """Rayon de la tête dans la direction de chaque point (moyenne des 3 directions voisines)."""
        r = np.linalg.norm(P, axis=1)
        dd, j = self.tree.query(P / r[:, None], k=3)
        w = 1 / (dd + 1e-6)
        return (self.r[j] * w).sum(1) / w.sum(1), r


def tete(rad, V, Tr, skin, hf, alpha=100.0):
    D = rad.D
    dS = rad.per_vertex(V, Tr, skin, 600000, lambda x: np.percentile(x, 10))  # couche intérieure : pas les reflets des cheveux
    dH = rad.per_vertex(V, Tr, hf, 600000, np.max)
    # mesures aberrantes (bords des cheveux, plis) : loin d'une version lissée de la peau
    for _ in range(2):
        has = np.isfinite(dS)
        sm = rad.smooth(has * 1.0, np.nan_to_num(dS), 50.0, 0.05)
        dS[has & (np.abs(dS - sm) > 0.02)] = np.nan
    has = np.isfinite(dS)
    lg('directions avec peau', has.sum(), 'cheveux', np.isfinite(dH).sum(), '/', len(D))
    # coque des cheveux très lissée (les mèches ne doivent pas marquer le crâne)
    wH = np.isfinite(dH).astype(float)
    Hs = rad.smooth(wH, np.nan_to_num(dH), 2e5)
    # a priori : dôme 0,2 sous la coque lissée ; dessous plat (y = -0,8)
    ss = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))  # noqa: E731
    top = ~has * np.isfinite(dH) * ss(0.1, 0.5, D[:, 1])  # poids progressifs : pas de marche dans la surface
    bot = ~has * ss(-0.6, -0.85, D[:, 1])
    w = has * 1.0 + top * 0.2 + bot * 0.5
    d = np.nan_to_num(dS) * has + (Hs - 0.2) * top * 0.2 + 0.8 / np.maximum(-D[:, 1], 0.1) * bot * 0.5
    r = rad.smooth(w, d / np.maximum(w, 1e-9), alpha, 0.02)
    # reste à l'intérieur des cheveux
    for _ in range(3):
        over = np.isfinite(dH) & ~has & (r > Hs - 0.08)
        if not over.any():
            break
        w = w + over * 5.0
        d = d + (Hs - 0.1) * over * 5.0
        r = rad.smooth(w, d / np.maximum(w, 1e-9), alpha, 0.02)
    rad.r = r
    return r


def bm_from(Vt, Ft):
    """bmesh dans le repère Blender (three -> Blender : (x, y, z) -> (x, -z, y))."""
    import bmesh
    bm = bmesh.new()
    vs = [bm.verts.new((p[0], -p[2], p[1])) for p in Vt.tolist()]
    for f in Ft.tolist():
        try:
            bm.faces.new([vs[i] for i in f])
        except ValueError:
            pass
    bm.normal_update()
    return bm


def oreilles(rad, V, Tr, ear):
    """Oreilles : « haricots » lisses (ellipsoïdes) à la place et à la taille de celles de Hunyuan (leur maillage est trop
    bruité pour être repris), légèrement creusés devant (conque) et enfoncés dans la tête."""
    import bmesh
    from mathutils import Matrix, Vector
    P = V[Tr[ear]].mean(1)
    rh, r = rad.at(P)
    out = []
    for side in (-1, 1):
        Q = P[(r > rh + 0.01) & (np.sign(P[:, 0]) == side)]
        lo, hi = np.percentile(Q, 2, axis=0), np.percentile(Q, 98, axis=0)
        c = (lo + hi) / 2
        hy, hz = (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2
        # racine : 0,03 sous la surface de la tête, dans la direction de l'oreille
        rc, lc = rad.at(c[None])
        root = abs(c[0]) / lc[0] * rc[0] - 0.03
        rx = (abs(hi[0] if side > 0 else lo[0]) - root) / 2
        c[0] = side * (root + rx)
        lg('oreille', side, 'centre', c.round(3), 'demi-axes %.3f %.3f %.3f' % (rx, hy, hz))
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=1.0)
        for v in bm.verts:  # sphère unité (Blender : z haut, avant -y) ; conque : creux devant, côté extérieur
            x, y, z = v.co
            cup = max(0.0, x * side * 0.8 - y * 0.6) ** 2
            v.co = Vector((x * (1 - 0.35 * cup * (x * side > 0)), y, z))
        m = Matrix.Translation((c[0], -c[2], c[1])) @ Matrix.Rotation(side * math.radians(-15), 4, 'Z') \
            @ Matrix.Rotation(math.radians(-10), 4, 'X') @ Matrix.Diagonal((rx, hz, hy, 1))
        bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
        out.append(bm)
    bm = out[0]
    tmp = bpy_mesh_from(out[1])
    bm.from_mesh(tmp)
    return bm


def bpy_mesh_from(bm):
    import bpy
    me = bpy.data.meshes.new('tmp')
    bm.to_mesh(me)
    bm.free()
    return me


def nez(rad, V, Tr, nose):
    """Boule (centre, rayon) ajustée sur la partie du nez qui dépasse du visage."""
    P = V[Tr[nose]].mean(1)
    rh, r = rad.at(P)
    Q = P[r > rh + 0.005]
    A = np.c_[2 * Q, np.ones(len(Q))]
    sol = np.linalg.lstsq(A, (Q ** 2).sum(1), rcond=None)[0]
    c = sol[:3]
    rr = math.sqrt(sol[3] + c @ c)
    lg('nez centre', c.round(3), 'rayon %.3f' % rr)
    return c, rr


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('npz')
    ap.add_argument('--glb', default=cm.GLB_V2)
    ap.add_argument('--lissage', type=float, default=100.0)
    ap.add_argument('--triangles', type=int, default=12000, help='tête')
    a = ap.parse_args()
    import bpy
    import bmesh

    V, Tr, C = charger(a.npz)
    P, skin, hf, ear, nose = classes(V, Tr, C)
    lg('faces : peau', len(skin), 'cheveux', len(hf), 'oreilles', len(ear), 'nez', len(nose))
    rad = Radial(6)
    r = tete(rad, V, Tr, skin, hf, a.lissage)
    D5, F5 = rad.levels[5]
    Vh = D5 * r[:len(D5), None]
    lg('tête', Vh.min(0).round(3), Vh.max(0).round(3))
    Fn = np.cross(Vh[F5[:, 1]] - Vh[F5[:, 0]], Vh[F5[:, 2]] - Vh[F5[:, 0]])
    Fn /= np.linalg.norm(Fn, axis=1)[:, None]
    A5 = cm.face_adj(F5).tocoo()
    lg('pli max entre triangles voisins : %.1f°' % np.degrees(np.arccos(np.clip((Fn[A5.row] * Fn[A5.col]).sum(1), -1, 1))).max())
    nc, nr = nez(rad, V, Tr, nose)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=a.glb)
    sc = bpy.context.scene
    for o in list(sc.objects):
        if o.type == 'MESH' and o.name in ('head', 'ears', 'nose'):
            bpy.data.objects.remove(o)

    def objet(name, bm, target=None):
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(name, me)
        sc.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob
        for o in sc.objects:
            o.select_set(o == ob)
        if target and len(me.polygons) > target:
            m = ob.modifiers.new('dec', 'DECIMATE')
            m.ratio = target / len(me.polygons)
            bpy.ops.object.modifier_apply(modifier='dec')
        ob.modifiers.new('tri', 'TRIANGULATE')
        bpy.ops.object.modifier_apply(modifier='tri')
        for p in me.polygons:
            p.use_smooth = True
        return ob

    head = objet('head', bm_from(Vh, F5), a.triangles)
    ears = objet('ears', oreilles(rad, V, Tr, ear))
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=nr)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(nc[0], -nc[2], nc[1]))
    nose_ob = objet('nose', bm)

    # UV de la tête : projection de face
    me = head.data
    uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = (co.x * 0.5 + 0.5, co.z * 0.5 + 0.5)
    tree = cm.bvh([head, ears, nose_ob])
    for ob, zone in ((head, SKIN_Z), (ears, SKIN_Z), (nose_ob, NOSE_Z)):
        me = ob.data
        ao = cm.occlusion(me, tree, rays=16, strength=0.9)
        attr = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER')
        for p in me.polygons:
            for li in p.loop_indices:
                attr.data[li].color = (zone, ao[me.loops[li].vertex_index], 1.0, 1.0)
        me.color_attributes.active_color = attr
        me.materials.append(bpy.data.materials.get('Bouille') or bpy.data.materials.new('Bouille'))
        lg(ob.name, len(me.polygons), 'triangles')
    cm.export_glb([o for o in sc.objects if o.type == 'MESH'], a.glb)
    lg('->', a.glb)


if __name__ == '__main__':
    main()
