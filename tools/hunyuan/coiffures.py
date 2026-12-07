"""Étape 2 : planches de coiffures Hunyuan (.npz de importer.py) -> public/models/hair-v2/hair_<n>.glb + lisières.

Lancer :
  python tools/hunyuan/coiffures.py --planche travail/planche_a.npz:1 --planche travail/planche_b.npz:13:1.6 --styles 2-23

Une planche est une grille de 4 x 3 têtes, lue de gauche à droite puis de haut en bas : `fichier.npz:premier[:étirement]`
donne le numéro de la première coiffure (les suivantes se suivent) et, si besoin, un étirement en profondeur
(Hunyuan aplatit parfois les têtes d'avant en arrière : planche B = 1,6, réglé sur la profondeur des oreilles).

Pour chaque tête :
  1. Triangles « cheveux » d'après la couleur de la texture (brun foncé), lissés par vote des voisins ;
     petits trous bouchés ; on garde les grosses masses (pas les sourcils ni les yeux).
  2. Recalage : la peau du visage est posée sur la tête v2 (échelle + translation, ICP robuste).
  3. Arrière du crâne ramené à une épaisseur normale, puis cheveux écartés de la tête (elle ne doit pas passer au travers).
  4. Dans Blender : nettoyage, allègement (~12 000 triangles), coque fermée (épaisseur 0,05),
     couleurs de sommets (R = zone cheveux, G = occlusion, B = sillons sombres de la texture).
  5. Lisière (bouille-v2.json, `hairlines`) : par azimut, premier angle depuis le sommet où le crâne redevient visible
     d'un point de vue habituel ; le site assombrit le cuir chevelu au-dessus (cheveux rasés sous la coiffure).
     Les coiffures « rasées » (1, 9) gardent leur lisière.
"""
import os
import sys
import json
import math
import time
import argparse
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import commun as cm

HAIR_Z = 2.5 / 8
T0 = time.time()


def lg(*a):
    print('%.1f' % (time.time() - T0), *a, flush=True)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def extraire(head, V, T, C, zs=1.0):
    """Cheveux d'une case de la planche, recalés sur la tête v2 (repère three). Renvoie sommets, triangles, luminance."""
    V = V.copy()
    if zs != 1.0:
        zc = np.median(V[np.unique(T), 2])
        V[:, 2] = zc + (V[:, 2] - zc) * zs
    V, T = cm.weld(V, T)
    Nf, Af = cm.normals(V, T)
    A = cm.face_adj(T)
    hair, skin = cm.classify(C)
    hair = cm.smooth_labels(A, hair)
    # trous dans les cheveux (taches très sombres ou claires de la texture) : petites îles non-cheveux -> cheveux
    nh = np.where(~hair)[0]
    nc, lab = cm.components(A, nh)
    small = np.bincount(lab, weights=Af[nh], minlength=nc) < 0.01 * Af.sum()
    hair[nh[small[lab]]] = True
    skin = cm.smooth_labels(A, skin) & ~hair
    cen = V[T].mean(1)
    # visage : peau tournée vers l'avant (pas les oreilles)
    face = skin & (Nf[:, 2] > 0.25) & (np.abs(Nf[:, 0]) < 0.85)
    s, t, err = head.fit(cen[face])
    # grosses masses de cheveux seulement
    hf = np.where(hair)[0]
    nc, lab = cm.components(A, hf)
    area = np.bincount(lab, weights=Af[hf], minlength=nc)
    hf = hf[(area > area.max() * 0.04)[lab]]
    used, inv = np.unique(T[hf], return_inverse=True)
    HT = inv.reshape(-1, 3)
    HV = V[used] * s + t
    # arrière du crâne : épaisseur de cheveux raisonnable (l'étirement de la planche B gonfle l'arrière)
    m = (np.abs(HV[:, 0]) < 0.5) & (HV[:, 1] > -0.2) & (HV[:, 1] < 0.6) & (HV[:, 2] < -0.3)
    zb = np.percentile(HV[m, 2], 2) if m.sum() > 50 else -1.3
    kb = float(np.clip((-1.32 + 0.06) / (zb + 0.06), 0.55, 1.0))
    HV[:, 2] = np.where(HV[:, 2] < -0.06, -0.06 + (HV[:, 2] + 0.06) * kb, HV[:, 2])
    HV = head.push_out(HV, HT)
    # luminance par sommet (moyenne des faces voisines) : sillons de la texture
    lum = C[hf] @ np.array([0.3, 0.55, 0.15])
    acc = np.zeros(len(used))
    cnt = np.zeros(len(used))
    for c in range(3):
        np.add.at(acc, HT[:, c], lum)
        np.add.at(cnt, HT[:, c], 1)
    lg('recalage échelle %.3f erreur %.4f arrière %.2f' % (s, err, kb))
    return HV, HT, acc / np.maximum(cnt, 1)


def construire(name, HV, HT, L, target):
    """Objet Blender fermé, allégé, avec ses couleurs de sommets (sans l'occlusion)."""
    import bpy
    import bmesh
    sc = bpy.context.scene
    Vb = np.stack([HV[:, 0], -HV[:, 2], HV[:, 1]], 1)  # three -> Blender
    me = bpy.data.meshes.new(name)
    me.from_pydata(Vb.tolist(), [], HT.tolist())
    me.update()
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    attr = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
    B = smoothstep(0.5, 0.85, L / np.median(L))
    cols = np.stack([np.full(len(L), HAIR_Z), np.ones(len(L)), B, np.ones(len(L))], 1).astype(np.float32)
    attr.data.foreach_set('color', cols.ravel())
    bpy.context.view_layer.objects.active = ob
    for o in sc.objects:
        o.select_set(o == ob)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.004)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.normal_update()
    if sum(f.normal.dot(f.calc_center_median().normalized()) * f.calc_area() for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)  # normales vers l'extérieur
    bm.to_mesh(me)
    bm.free()
    me.update()
    n0 = len(me.polygons)
    if n0 > target:
        m = ob.modifiers.new('dec', 'DECIMATE')
        m.ratio = target / n0
        bpy.ops.object.modifier_apply(modifier='dec')
    # coque fermée : épaisseur vers l'intérieur (sans « even offset » : il fait des pointes aberrantes)
    m = ob.modifiers.new('sol', 'SOLIDIFY')
    m.thickness = 0.05
    m.offset = -1
    m.use_rim = True
    m.use_even_offset = False
    m.use_quality_normals = True
    m.thickness_clamp = 0.5
    bpy.ops.object.modifier_apply(modifier='sol')
    ob.modifiers.new('tri', 'TRIANGULATE')
    bpy.ops.object.modifier_apply(modifier='tri')
    for p in me.polygons:
        p.use_smooth = True
    rmax = max(v.co.length for v in me.vertices)
    assert rmax < 3.0, 'sommets aberrants (%.2f)' % rmax
    lg(name, n0, '->', len(me.polygons), 'triangles')
    return ob


def bake_ao(ob, tree):
    ao = cm.occlusion(ob.data, tree)
    attr = ob.data.color_attributes['col']
    for v in ob.data.vertices:
        c = attr.data[v.index].color
        attr.data[v.index].color = (c[0], ao[v.index], c[2], 1.0)


def vues():
    """Directions des caméras habituelles (Blender, avant = −y) : tout autour, de légèrement dessous à au-dessus."""
    from mathutils import Vector
    out = []
    for el in (-10, 5, 20, 40, 70):
        for az in range(0, 360, 22):
            e, a = math.radians(el), math.radians(az)
            out.append(Vector((math.cos(e) * math.sin(a), -math.cos(e) * math.cos(a), math.sin(e))))
    return out


def lisiere(head_tree, hair_tree):
    """Lisière [devant, côté, arrière] en degrés depuis le sommet (+14 : le site assombrit à partir de hl − 18)."""
    from mathutils import Vector
    VUES = vues()

    def covered(th, ph):
        t, p = math.radians(th), math.radians(ph)
        d = Vector((math.sin(t) * math.sin(p), -math.sin(t) * math.cos(p), math.cos(t)))
        loc, nrm, _, _ = head_tree.ray_cast(Vector((0, 0, 0)), d, 3)
        if loc is None:
            return True
        for v in VUES:
            if v.dot(nrm) < 0.2:
                continue
            if hair_tree.ray_cast(loc + nrm * 0.003, v, 4.0)[0] is None:
                return False
        return True

    raw = {}
    for ph in range(0, 181, 5):
        first = 178
        for th in range(4, 180, 2):  # couvert si au moins 2 des 4 rayons voisins (des deux côtés) sont cachés
            if sum(covered(th, s * (ph + o)) for s in (1, -1) for o in (-4, 4)) < 2:
                first = th
                break
        raw[ph] = first
    F = min(raw[a] for a in raw if a <= 35)
    S = int(np.percentile([raw[a] for a in raw if 85 <= a <= 105], 25))
    B = int(np.median([raw[a] for a in raw if a >= 150]))
    return [F + 14, S + 14, B + 14]


def plage(txt):
    out = []
    for part in txt.split(','):
        a, _, b = part.partition('-')
        out += list(range(int(a), int(b or a) + 1))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--planche', action='append', required=True, help='fichier.npz:premier[:étirement]')
    ap.add_argument('--styles', default='2-23', help='coiffures à refaire, ex. 2-23 ou 4,9')
    ap.add_argument('--sortie', default=os.path.join(cm.RACINE, 'public', 'models', 'hair-v2'))
    ap.add_argument('--json', default=os.path.join(cm.RACINE, 'src', 'bouille', 'bouille-v2.json'))
    ap.add_argument('--triangles', type=int, default=12000, help='avant épaisseur (le fichier en a environ le double)')
    a = ap.parse_args()
    import bpy
    styles = plage(a.styles)

    # tête v2 (cible) ; la scène garde head / ears pour l'occlusion et la lisière
    sc, head = cm.charger_v2()
    head_ob, ears_ob = sc.objects['head'], sc.objects['ears']
    head_tree = cm.bvh([head_ob])

    meta = json.load(open(a.json))
    for spec in a.planche:
        parts = spec.split(':')
        path, first = parts[0], int(parts[1])
        zs = float(parts[2]) if len(parts) > 2 else 1.0
        d = np.load(path)
        V, T, C = d['V'].astype(np.float64), d['T'], d['C']
        cell = cm.cells(V, T, 4, 3)
        for k in range(12):
            num = first + k
            if num not in styles:
                continue
            m = cell == k
            if m.sum() < 1000:
                continue
            lg('coiffure', num)
            HV, HT, L = extraire(head, V, T[m], C[m], zs)
            ob = construire('hair_%d' % num, HV, HT, L, a.triangles)
            bake_ao(ob, cm.bvh([ob, head_ob, ears_ob]))
            info = meta['hairlines'].setdefault(str(num), {'hl': [58, 92, 140], 'shaved': False})
            if not info['shaved']:
                info['hl'] = lisiere(head_tree, cm.bvh([ob]))
            if num == 10:  # cadrage par défaut : haut du bouclé court
                meta['top'] = round(max((ob.matrix_world @ v.co).z for v in ob.data.vertices), 4)
            ob.data.materials.append(bpy.data.materials.get('Bouille') or bpy.data.materials.new('Bouille'))
            os.makedirs(a.sortie, exist_ok=True)
            cm.export_glb([ob], os.path.join(a.sortie, 'hair_%d.glb' % num), texcoords=False)
            lg('hair_%d.glb' % num, 'lisière', info['hl'])
            bpy.data.objects.remove(ob)
    meta['hairlines'] = dict(sorted(meta['hairlines'].items(), key=lambda kv: int(kv[0])))
    with open(a.json, 'w') as f:
        json.dump(meta, f, indent=1)
    lg('fini')


if __name__ == '__main__':
    main()
