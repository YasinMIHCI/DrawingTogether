"""Allègement et nettoyage de maillages avec Blender (bpy) : décimation, lissage, soudure."""
import numpy as np
import bpy
import bmesh


def to_bm(V, F):
    bm = bmesh.new()
    vs = [bm.verts.new(tuple(float(c) for c in v)) for v in V]
    bm.verts.ensure_lookup_table()
    for f in F:
        try:
            bm.faces.new((vs[f[0]], vs[f[1]], vs[f[2]]))
        except ValueError:
            pass  # triangle en double ou dégénéré
    return bm


def from_mesh(me):
    me.calc_loop_triangles()
    V = np.array([v.co[:] for v in me.vertices], np.float64)
    F = np.array([t.vertices[:] for t in me.loop_triangles], np.int64)
    return V, F


def decimate(V, F, target, smooth=0, weld=0.0):
    """Réduit à environ `target` triangles (décimation par fusion d'arêtes, qui garde la silhouette)."""
    bm = to_bm(V, F)
    if weld > 0:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
    me = bpy.data.meshes.new('tmp')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('tmp', me)
    bpy.context.scene.collection.objects.link(ob)
    if smooth:
        m = ob.modifiers.new('s', 'SMOOTH')
        m.iterations = smooth
        m.factor = 0.5
    if len(F) > target:
        m = ob.modifiers.new('d', 'DECIMATE')
        m.decimate_type = 'COLLAPSE'
        m.ratio = max(0.001, target / len(F))
        m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    V2, F2 = from_mesh(me2)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    bpy.data.meshes.remove(me2)
    return V2, F2


def components(F, n):
    """Étiquette de composante connexe de chaque triangle."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    g = coo_matrix((np.ones(len(e), np.int8), (e[:, 0], e[:, 1])), shape=(n, n))
    _, lab = connected_components(g, directed=False)
    return lab[F[:, 0]]


def keep_big(V, F, min_faces=50, keep=None):
    """Garde les composantes d'au moins `min_faces` triangles (ou les `keep` plus grandes)."""
    lab = components(F, len(V))
    cnt = np.bincount(lab)
    if keep is not None:
        big = np.argsort(cnt)[::-1][:keep]
        ok = np.isin(lab, big) & (cnt[lab] >= min_faces)
    else:
        ok = cnt[lab] >= min_faces
    f = F[ok]
    used, inv = np.unique(f.reshape(-1), return_inverse=True)
    return V[used], inv.reshape(-1, 3)
