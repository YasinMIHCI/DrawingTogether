"""Étape 3 : la Bouille entière de Hunyuan (.npz de importer.py) -> corps de public/models/bouille-v2.glb.

Lancer : python tools/hunyuan/corps.py travail/bouille.npz

Le modèle Hunyuan donne une seule pièce (tête, haut jaune, pantalon bleu, chaussures brunes). On en tire :
  torso, arm_R / arm_L (manche + main), leg_R / leg_L (jambe + chaussure), séparés pour les animations du site.
La tête, les oreilles et le nez restent ceux du modèle v2 (le visage est dessiné par le site).

  1. Classes par couleur (peau, haut, pantalon, chaussures), lissées par vote des voisins.
  2. Recalage : le visage Hunyuan est posé sur la tête v2 (dans les deux sens, pour garder la bonne échelle),
     puis le corps est descendu pour que le col arrive au cou v2 (y = −0,86).
  3. Bras : triangles plus proches de « l'os » du bras (épaule -> main) que de l'axe du torse ; jambes : coupe sous l'entrejambe.
  4. Chaque trou laissé par la séparation est bouché par un dôme (bouts arrondis, cachés dans la pièce voisine).
  5. Couleurs par coin (les zones ne se mélangent pas) : R = zone, G = occlusion ; pivots et sol dans bouille-v2.json.
Les pièces head, ears et nose du fichier sont gardées telles quelles : on peut relancer le script autant de fois qu'on veut.
"""
import os
import sys
import json
import math
import time
import argparse
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import commun as cm

ZCODE = lambda z: (z + 0.5) / 8  # noqa: E731  (zones : peau 0, haut 3, pantalon 4, chaussures 5)
NECK_Y = -0.86  # haut du col sur le modèle v2
LEG_Y = -1.76   # coupe des jambes (avant la descente du corps)
TARGET = {'torso': 6000, 'arm_R': 2200, 'arm_L': 2200, 'leg_R': 2200, 'leg_L': 2200}
T0 = time.time()


def lg(*a):
    print('%.1f' % (time.time() - T0), *a, flush=True)


def weld_kd(V, T, r):
    """Soudure des sommets à moins de r (ceux que l'arrondi de cm.weld rate) ; retire les triangles écrasés."""
    pairs = cKDTree(V).query_pairs(r, output_type='ndarray')
    n = len(V)
    G = coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), shape=(n, n))
    _, rep = connected_components(G, directed=False)
    T2 = rep[T]
    ok = (T2[:, 0] != T2[:, 1]) & (T2[:, 1] != T2[:, 2]) & (T2[:, 0] != T2[:, 2])
    used, inv = np.unique(T2[ok], return_inverse=True)
    Vn = np.zeros((rep.max() + 1, 3))
    cnt = np.zeros(rep.max() + 1)
    np.add.at(Vn, rep, V)
    np.add.at(cnt, rep, 1)
    return (Vn / cnt[:, None])[used], inv.reshape(-1, 3), ok


def seg_dist(p, a, b):
    a, b = np.array(a), np.array(b)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - (a + t[:, None] * ab), axis=1)


def vote(A, lab, codes, it, self_w=1.0):
    oh = np.stack([(lab == z).astype(float) for z in codes], 1)
    for _ in range(it):
        oh = A @ oh + oh * self_w
        oh /= oh.sum(1, keepdims=True) + 1e-9
    return oh


def segmenter(head, V, T, C):
    """Recalage et étiquettes par triangle : zone (couleur) et bras (0 torse, 1 droit, 2 gauche). Repère three."""
    V, T = cm.weld(V, T, 1e-5)
    V, T, ok = weld_kd(V, T, 1e-7)
    C = C[ok]
    P = V[T].mean(1)
    hair, skin = cm.classify(C)
    shirt, pants, shoe = cm.clothes(C, P)
    Nf, _ = cm.normals(V, T)
    neck = np.percentile(P[shirt, 1], 99.5) + 0.03
    face = skin & (Nf[:, 2] > 0.25) & (np.abs(Nf[:, 0]) < 0.85) & (P[:, 1] > neck)
    s, t, err = head.fit(P[face], both=True)
    lg('recalage échelle %.3f erreur %.4f' % (s, err))
    V = V * s + t
    P = V[T].mean(1)
    shirt_top = np.percentile(P[shirt, 1], 99.5)
    lab = np.full(len(T), -1)
    lab[skin] = 0
    lab[shirt] = 3
    lab[pants] = 4
    lab[shoe] = 5
    oh = vote(cm.face_adj(T), lab, (0, 3, 4, 5), 4, 2.0)
    zone = np.array([0, 3, 4, 5])[oh.argmax(1)]
    zone[oh.sum(1) < 1e-6] = 3
    # on retire la tête (un bout de cou reste sous le col)
    cut_neck = shirt_top + 0.01
    keep = P[:, 1] < cut_neck
    used, inv = np.unique(T[keep], return_inverse=True)
    V, T, zone = V[used], inv.reshape(-1, 3), zone[keep]
    # bras ou torse : distance normalisée à l'os du bras et à l'axe du torse (section elliptique)
    P = V[T].mean(1)
    arm = np.zeros(len(T), int)
    for side, code in ((1, 1), (-1, 2)):
        da = seg_dist(P, (0.42 * side, -0.85, 0.2), (0.72 * side, -1.62, 0.22)) / 0.15 - 1
        dt = np.sqrt((P[:, 0] / 0.45) ** 2 + ((P[:, 2] - 0.25) / 0.28) ** 2) - 1
        arm[(P[:, 0] * side > 0.2) & (P[:, 1] < -0.6) & (P[:, 1] > -1.8) & (da < dt)] = code
    A = cm.face_adj(T)
    arm = vote(A, arm, (0, 1, 2), 3).argmax(1)
    for code in (1, 2):  # un seul morceau par bras
        idx = np.where(arm == code)[0]
        _, cl = cm.components(A, idx)
        arm[idx[cl != np.bincount(cl).argmax()]] = 0
    lg('triangles', len(T), 'bras', (arm == 1).sum(), (arm == 2).sum())
    return V, T, zone, arm, cut_neck, NECK_Y - shirt_top


def pieces(V, T, zone, arm, cut_neck):
    """Sépare le maillage (bmesh, repère three) en torse, bras, jambes."""
    import bmesh
    from mathutils import Vector
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in V.tolist()]
    zl = bm.faces.layers.int.new('zone')
    al = bm.faces.layers.int.new('arm')
    for (a, b, c), z, ar in zip(T.tolist(), zone.tolist(), arm.tolist()):
        try:
            f = bm.faces.new((vs[a], vs[b], vs[c]))
            f[zl] = z
            f[al] = ar
        except ValueError:
            pass
    bm.normal_update()
    # bras : on sépare le long de la limite bras / torse ; jambes : plan sous l'entrejambe
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len({f[al] for f in e.link_faces}) > 1])
    faces = [f for f in bm.faces if abs(f.calc_center_median().x) < 0.5 and abs(f.calc_center_median().y - LEG_Y) < 0.15]
    geom = list({e for f in faces for e in f.edges}) + faces + list({v for f in faces for v in f.verts})
    r = bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=Vector((0, LEG_Y, 0)), plane_no=Vector((0, 1, 0)))
    bmesh.ops.split_edges(bm, edges=[e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)])
    bm.faces.ensure_lookup_table()
    bm.faces.index_update()
    seen, comps = set(), []
    for f in bm.faces:
        if f.index in seen:
            continue
        stack, comp = [f], []
        seen.add(f.index)
        while stack:
            g = stack.pop()
            comp.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        stack.append(h)
        comps.append(comp)
    out = {'torso': [], 'arm_R': [], 'arm_L': [], 'leg_R': [], 'leg_L': []}
    for c in comps:
        ce = sum((f.calc_center_median() for f in c), Vector()) / len(c)
        ymax = max(f.calc_center_median().y for f in c)
        votes = np.bincount([f[al] for f in c], minlength=3).argmax()
        if ce.y > cut_neck:
            continue
        if ymax < LEG_Y + 0.02:
            out['leg_R' if ce.x > 0 else 'leg_L'].append(c)
        elif votes in (1, 2):
            out['arm_R' if votes == 1 else 'arm_L'].append(c)
        elif len(c) >= 30:
            out['torso'].append(c)
    lg({k: sum(len(c) for c in v) for k, v in out.items()})
    return bm, zl, out


def make_bmesh(faces_list, zl):
    import bmesh
    nb = bmesh.new()
    zl2 = nb.faces.layers.int.new('zone')
    vmap = {}
    for c in faces_list:
        for f in c:
            vv = []
            for v in f.verts:
                if v not in vmap:
                    vmap[v] = nb.verts.new(v.co)
                vv.append(vmap[v])
            try:
                nb.faces.new(vv)[zl2] = f[zl]
            except ValueError:
                pass
    nb.normal_update()
    return nb


def cap_holes(nb, min_len=6):
    """Bouche chaque trou par un dôme (sommet poussé hors de la pièce) : bouts arrondis cachés dans la voisine."""
    import bmesh
    from mathutils import Vector
    zl = nb.faces.layers.int['zone']
    cen = sum((v.co for v in nb.verts), Vector()) / len(nb.verts)
    bnd = {e for e in nb.edges if e.is_boundary}
    loops = []
    while bnd:
        e = bnd.pop()
        loop = [e]
        v0, start = e.verts[1], e.verts[0]
        while v0 != start:
            nxt = [x for x in v0.link_edges if x in bnd]
            if not nxt:
                break
            bnd.discard(nxt[0])
            loop.append(nxt[0])
            v0 = nxt[0].other_vert(v0)
        loops.append(loop)
    for loop in loops:
        if len(loop) < min_len:
            continue
        verts = []
        for e in loop:
            for v in e.verts:
                if v not in verts:
                    verts.append(v)
        lc = sum((v.co for v in verts), Vector()) / len(verts)
        rad = sum((v.co - lc).length for v in verts) / len(verts)
        nrm = Vector()  # normale du trou (Newell)
        for i in range(len(verts)):
            a, b = verts[i].co, verts[(i + 1) % len(verts)].co
            nrm += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
        if nrm.length < 1e-9:
            continue
        nrm.normalize()
        if nrm.dot(lc - cen) < 0:
            nrm = -nrm
        zs = [f[zl] for e in loop for f in e.link_faces]
        z = max(set(zs), key=zs.count)
        rings = [verts]
        for k in (1, 2, 3):
            t = k / 4 * math.pi / 2
            rings.append([nb.verts.new(lc + (v.co - lc) * math.cos(t) + nrm * rad * 0.6 * math.sin(t)) for v in verts])
        top = nb.verts.new(lc + nrm * rad * 0.6)
        for r0, r1 in zip(rings[:-1], rings[1:]):
            for i in range(len(r0)):
                try:
                    nb.faces.new((r0[i], r0[(i + 1) % len(r0)], r1[(i + 1) % len(r1)], r1[i]))[zl] = z
                except ValueError:
                    pass
        last = rings[-1]
        for i in range(len(last)):
            try:
                nb.faces.new((last[i], last[(i + 1) % len(last)], top))[zl] = z
            except ValueError:
                pass
    bmesh.ops.recalc_face_normals(nb, faces=nb.faces)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('npz')
    ap.add_argument('--glb', default=cm.GLB_V2)
    ap.add_argument('--json', default=os.path.join(cm.RACINE, 'src', 'bouille', 'bouille-v2.json'))
    a = ap.parse_args()
    import bpy
    from mathutils import Vector

    sc, head = cm.charger_v2(a.glb)
    for o in list(sc.objects):  # on garde head, ears, nose
        if o.type == 'MESH' and o.name not in ('head', 'ears', 'nose'):
            bpy.data.objects.remove(o)
    d = np.load(a.npz)
    V, T, zone, arm, cut_neck, dy = segmenter(head, d['V'].astype(np.float64), d['T'], d['C'])
    bm, zl, parts = pieces(V, T, zone, arm, cut_neck)

    objs, pivots = {}, {}
    for name in TARGET:
        nb = make_bmesh(parts[name], zl)
        if name.startswith('arm'):  # épaule
            pivots[name] = Vector((0.40 * (1 if name == 'arm_R' else -1), -0.92, 0.2))
        elif name.startswith('leg'):  # hanche : centre de la coupe, un peu au-dessus
            top = [v for v in nb.verts if v.is_boundary and abs(v.co.y - LEG_Y) < 0.01]
            pivots[name] = sum((v.co for v in top), Vector()) / max(1, len(top)) + Vector((0, 0.1, 0))
        cap_holes(nb)
        lg(name, 'bords restants', sum(1 for e in nb.edges if e.is_boundary))
        me = bpy.data.meshes.new(name)
        nb.to_mesh(me)
        nb.free()
        for v in me.vertices:  # three -> Blender, col au niveau du cou v2
            x, y, z = v.co
            v.co = Vector((x, -z, y + dy))
        ob = bpy.data.objects.new(name, me)
        sc.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob
        for o in sc.objects:
            o.select_set(o == ob)
        n0 = len(me.polygons)
        ob.modifiers.new('tri', 'TRIANGULATE')
        bpy.ops.object.modifier_apply(modifier='tri')
        if len(me.polygons) > TARGET[name]:
            m = ob.modifiers.new('dec', 'DECIMATE')
            m.ratio = TARGET[name] / len(me.polygons)
            bpy.ops.object.modifier_apply(modifier='dec')
        ob.modifiers.new('tri', 'TRIANGULATE')
        bpy.ops.object.modifier_apply(modifier='tri')
        for p in me.polygons:
            p.use_smooth = True
        objs[name] = ob
        lg(name, n0, '->', len(me.polygons), 'triangles')
    bm.free()
    for k, p in pivots.items():
        pivots[k] = [round(float(x), 4) for x in (p.x, -p.z, p.y + dy)]

    # couleurs : R = zone (par coin, pas de mélange entre zones), G = occlusion, B = 1 (pas de sillon)
    tree = cm.bvh(list(objs.values()) + [sc.objects['head']])
    for name, ob in objs.items():
        me = ob.data
        ao = cm.occlusion(me, tree, rays=16, strength=0.9)
        attr = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER')
        za = me.attributes['zone'].data
        for p in me.polygons:
            zc = ZCODE(za[p.index].value)
            for li in p.loop_indices:
                attr.data[li].color = (zc, ao[me.loops[li].vertex_index], 1.0, 1.0)
        me.attributes.remove(me.attributes['zone'])
        me.color_attributes.active_color = attr
        me.materials.append(bpy.data.materials.get('Bouille') or bpy.data.materials.new('Bouille'))
    ground = min(v.co.z for ob in objs.values() for v in ob.data.vertices)
    cm.export_glb([o for o in sc.objects if o.type == 'MESH'], a.glb)
    meta = json.load(open(a.json))
    meta['ground'] = round(float(ground), 3)
    meta['pivots'] = pivots
    with open(a.json, 'w') as f:
        json.dump(meta, f, indent=1)
    lg('sol %.3f' % ground, 'pivots', pivots, '->', a.glb)


if __name__ == '__main__':
    main()
