"""Étape 1 : un export Hunyuan 3D (zip ou dossier : .obj + texture_pbr_*.jpeg) -> tableaux numpy (.npz).

Lancer : python tools/hunyuan/importer.py <export.zip ou dossier> <sortie.npz> [--ratio 0.2]

Le .npz contient V (sommets, repère du .obj : Y en haut, la Bouille regarde vers +Z), T (triangles) et C (couleur
de la texture pour chaque triangle : moyenne des 3 coins et du centre, le centre compte double).
Les .obj de Hunyuan ont leurs sommets en double le long des coutures de la texture : on les soude AVANT d'alléger
(sinon le maillage s'ouvre en fentes). 2 millions de triangles -> 400 000 avec le ratio 0,2.
"""
import os
import sys
import glob
import zipfile
import argparse
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def dossier_export(src, travail):
    """Dossier contenant le .obj (le zip est décompressé à côté de la sortie)."""
    if os.path.isdir(src):
        return src
    nom = os.path.splitext(os.path.basename(src))[0]
    dst = os.path.join(travail, nom)
    if not glob.glob(os.path.join(dst, '*.obj')):
        os.makedirs(dst, exist_ok=True)
        with zipfile.ZipFile(src) as z:
            for m in z.namelist():  # à plat, sans chemins venant du zip
                if m.endswith('/'):
                    continue
                with z.open(m) as f, open(os.path.join(dst, os.path.basename(m)), 'wb') as g:
                    g.write(f.read())
    return dst


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('out')
    ap.add_argument('--ratio', type=float, default=0.2)
    a = ap.parse_args()
    import bpy
    import bmesh
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None

    d = dossier_export(os.path.abspath(a.src), os.path.dirname(os.path.abspath(a.out)))
    obj = glob.glob(os.path.join(d, '*.obj'))[0]
    tex = [p for p in glob.glob(os.path.join(d, 'texture_pbr_*.jpeg'))
           if not any(k in os.path.basename(p) for k in ('metallic', 'normal', 'roughness'))][0]

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.obj_import(filepath=obj)
    ob = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    n0 = len(bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(ob.data)
    bm.free()
    print('soudure', n0, '->', len(ob.data.vertices), flush=True)
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = a.ratio
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier='d')

    me = ob.data
    me.calc_loop_triangles()
    V = np.zeros(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', V)  # coordonnées du maillage = celles du .obj (Y en haut)
    V = V.reshape(-1, 3)
    nt = len(me.loop_triangles)
    T = np.zeros(nt * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', T)
    T = T.reshape(-1, 3)
    L = np.zeros(nt * 3, np.int32)
    me.loop_triangles.foreach_get('loops', L)
    L = L.reshape(-1, 3)
    uvl = me.uv_layers.active.data
    UV = np.zeros(len(uvl) * 2, np.float32)
    uvl.foreach_get('uv', UV)
    tuv = UV.reshape(-1, 2)[L]

    img = np.asarray(Image.open(tex).convert('RGB'))
    H, W = img.shape[:2]

    def samp(uv):
        x = np.clip((uv[..., 0] % 1) * W, 0, W - 1).astype(int)
        y = np.clip((1 - uv[..., 1] % 1) * H, 0, H - 1).astype(int)
        return img[y, x].astype(np.float32) / 255

    cen = tuv.mean(1)
    C = np.mean([samp(tuv[:, 0]), samp(tuv[:, 1]), samp(tuv[:, 2]), samp(cen), samp(cen)], 0)
    np.savez_compressed(a.out, V=V, T=T, C=C)
    print('ok', a.out, len(V), 'sommets', nt, 'triangles', flush=True)


if __name__ == '__main__':
    main()
