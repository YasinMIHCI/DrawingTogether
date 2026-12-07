"""Bouille v2, copie de la référence (docs/bouille-refs/01, sculpture Meshy) -> public/models/bouille-v2.glb

Lancer : python -m pip install bpy==5.3.0 ; python tools/blender/build_bouille_v2.py -- public/models
Repère Blender : Z vers le haut, la Bouille regarde vers -Y. Unité = rayon de la tête (225 px sur la planche 1024).
Centre de la tête en (0, 0, 0) ; le sol est à z = GROUND.

Pièces (objets nommés, animées en bloc par le site) :
  head (UV : projection de face, u = x/2 + 0.5, v = z/2 + 0.5), ears, nose, hair_<n>,
  torso, arm_L / arm_R (manche + main, pivot à l'épaule), leg_L / leg_R (jambe + chaussure, pivot à la hanche).
Chaque pièce porte une couleur de sommets : R = zone (voir ZONES), G = occlusion (1 = à l'air, 0 = au fond d'un creux).

Attention : dans le dépôt, le corps (torso, arm_*, leg_*) et les coiffures 2 à 23 viennent maintenant des modèles
Hunyuan 3D (tools/hunyuan/README.md). Ce script ne sert plus que pour la tête, les oreilles et le nez : après l'avoir
relancé, relancer tools/hunyuan/coiffures.py et tools/hunyuan/corps.py (ils gardent head, ears et nose).
"""
import bpy, bmesh, sys, os, math, json, random
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '.'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

GROUND = -2.58
# Zones (canal rouge des couleurs de sommets) : le site choisit la couleur selon la zone
ZONES = {'skin': 0.5 / 8, 'nose': 1.5 / 8, 'hair': 2.5 / 8, 'shirt': 3.5 / 8, 'pants': 4.5 / 8, 'shoe': 5.5 / 8}


def link(ob):
    scene.collection.objects.link(ob)
    return ob


def mesh_from_bm(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me))
    return ob


def smooth(ob):
    for p in ob.data.polygons:
        p.use_smooth = True


def subsurf(ob, levels=2):
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new('sub', 'SUBSURF')
    m.levels = levels
    m.render_levels = levels
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    old = ob.data
    ob.data = me
    bpy.data.meshes.remove(old)


def ellipsoid(name, c, r, rot=None, seg=32, rings=20):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    m = Matrix.Diagonal((r[0], r[1], r[2], 1.0))
    if rot is not None:
        m = rot.to_matrix().to_4x4() @ m
    m = Matrix.Translation(c) @ m
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    ob = mesh_from_bm(name, bm)
    smooth(ob)
    return ob


def lathe(name, profile, seg=40, cy=0.0, cx=0.0, closed=True):
    """Surface de révolution elliptique : profile = [(z, rx, ry)] de haut en bas."""
    bm = bmesh.new()
    rings = []
    for (z, rx, ry) in profile:
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            ring.append(bm.verts.new((cx + rx * math.sin(a), cy - ry * math.cos(a), z)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(seg):
            a, b = rings[i][k], rings[i][(k + 1) % seg]
            c, d = rings[i + 1][(k + 1) % seg], rings[i + 1][k]
            bm.faces.new((a, b, c, d))
    if closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_from_bm(name, bm)
    smooth(ob)
    return ob


def join(name, obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    obs[0].name = name
    obs[0].data.name = name
    return obs[0]


def set_zone_colors(ob, zone_of):
    """Couleur de sommets : R = zone, G = occlusion (rempli plus tard), B = 1."""
    me = ob.data
    if 'col' not in me.color_attributes:
        me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
    attr = me.color_attributes['col']
    for v in me.vertices:
        z = zone_of(v.co)
        attr.data[v.index].color = (z, 1.0, 1.0, 1.0)


def bake_occlusion(targets, blockers, rays=24, dist=0.6, strength=1.0):
    """Occlusion ambiante dans le canal vert : rayons dans l'hémisphère de la normale, contre toutes les pièces."""
    verts, polys = [], []
    for b in blockers:
        mw = b.matrix_world
        off = len(verts)
        verts += [mw @ v.co for v in b.data.vertices]
        polys += [[off + i for i in p.vertices] for p in b.data.polygons]
    tree = BVHTree.FromPolygons(verts, polys)
    rnd = random.Random(7)
    dirs = []
    while len(dirs) < rays:
        d = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
        if 0.1 < d.length <= 1:
            dirs.append(d.normalized())
    for ob in targets:
        me = ob.data
        attr = me.color_attributes['col']
        mw = ob.matrix_world
        nm = mw.to_3x3().inverted().transposed()
        for v in me.vertices:
            p = mw @ v.co
            n = (nm @ v.normal).normalized()
            hit = 0
            cnt = 0
            for d in dirs:
                if d.dot(n) < 0:
                    d = -d
                cnt += 1
                loc, _, _, dd = tree.ray_cast(p + n * 0.004, d, dist)
                if loc is not None:
                    hit += 1 - dd / dist
            occ = 1.0 - strength * hit / cnt
            c = attr.data[v.index].color
            attr.data[v.index].color = (c[0], max(0.0, occ), c[2], 1.0)


# ---------------------------------------------------------------- Tête

HEAD_DEPTH = 0.93


def interp(z, table):
    """Interpolation linéaire dans [(z, k)] triée par z décroissant."""
    if z >= table[0][0]:
        return table[0][1]
    for (z0, k0), (z1, k1) in zip(table, table[1:]):
        if z0 >= z >= z1:
            t = (z0 - z) / (z0 - z1)
            t = t * t * (3 - 2 * t)
            return k0 + (k1 - k0) * t
    return table[-1][1]


def smooth01(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


# Facteurs (largeur, avant, arrière) selon la hauteur, mesurés sur les planches face / profil
JAW_X = [(-0.2, 1.0), (-0.45, 0.96), (-0.6, 0.92), (-0.75, 0.91), (-0.88, 0.86), (-1.0, 0.8)]
JAW_FRONT = [(-0.2, 1.0), (-0.4, 1.03), (-0.55, 1.07), (-0.7, 1.11), (-0.85, 1.09), (-1.0, 0.99)]
JAW_BACK = [(-0.3, 1.0), (-0.6, 0.92), (-0.85, 0.86), (-1.0, 0.85)]
CHIN_DROP = 0.1


def build_head():
    head = ellipsoid('head', Vector((0, 0, 0)), (1.0, HEAD_DEPTH, 0.99), seg=72, rings=48)
    # Bas du visage d'après les contours de la référence (face et profil) : mâchoire un peu plus étroite,
    # joues et menton pleins qui avancent, menton plus bas, nuque un peu rentrée.
    for v in head.data.vertices:
        x, y, z = v.co
        if z >= -0.2:
            continue
        v.co.x = x * interp(z, JAW_X)
        front = max(0.0, -y / HEAD_DEPTH)
        v.co.y = y * (interp(z, JAW_FRONT) if y < 0 else interp(z, JAW_BACK))
        v.co.z = z - CHIN_DROP * smooth01((-0.55 - z) / 0.45) * front ** 0.7
    me = head.data
    uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = (co.x * 0.5 + 0.5, co.z * 0.5 + 0.5)
    set_zone_colors(head, lambda co: ZONES['skin'])
    return head


def build_ears():
    obs = []
    for s in (-1, 1):
        rot = Quaternion((0, 0, 1), s * math.radians(-12))
        e = ellipsoid('ear', Vector((s * 0.95, 0.06, -0.24)), (0.11, 0.13, 0.185), rot, 24, 16)
        obs.append(e)
    ears = join('ears', obs)
    set_zone_colors(ears, lambda co: ZONES['skin'])
    return ears


def build_nose():
    n = ellipsoid('nose', Vector((0, -0.9, -0.3)), (0.085, 0.075, 0.072), None, 20, 12)
    set_zone_colors(n, lambda co: ZONES['nose'])
    return n


# ---------------------------------------------------------------- Cheveux

def surface_point(theta, phi, lift):
    """Point du crâne (theta : depuis le sommet ; phi : 0 = face, 90° = côté droit de l'image)."""
    st, ct = math.sin(theta), math.cos(theta)
    x = st * math.sin(phi)
    y = -st * math.cos(phi) * HEAD_DEPTH
    z = ct * 0.99
    p = Vector((x, y, z))
    n = Vector((x, y / (HEAD_DEPTH ** 2), z / 0.98)).normalized()
    return p + n * lift, n


def clump_frame(theta, phi, n, tilt, twist):
    """Repère d'une mèche : axe long vers le bas le long du crâne (relevé de `tilt` vers l'extérieur)."""
    p1, _ = surface_point(theta + 0.02, phi, 0)
    p0, _ = surface_point(theta - 0.02, phi, 0)
    down = (p1 - p0).normalized()
    side = n.cross(down).normalized()
    down = (down * math.cos(twist) + side * math.sin(twist)).normalized()
    down = (down * math.cos(tilt) + n * math.sin(tilt)).normalized()
    side = n.cross(down).normalized()
    nn = side.cross(down).normalized()  # repère direct (side × nn = −down)
    # Colonnes : x = largeur (side), y = épaisseur (nn), z = longueur (vers le haut = -down)
    m = Matrix((side, nn, -down)).transposed()
    return m.to_quaternion()


def hairline_of(F, S, B):
    """Lisière (theta maximal des pointes, radians) selon l'azimut : F devant, S sur les côtés, B dans la nuque."""
    def hl(phi):
        a = abs(math.degrees(phi)) % 360
        a = min(a, 360 - a)
        if a < 40:
            t = F
        elif a < 95:
            t = F + (a - 40) / 55 * (S - F)
        elif a < 120:
            # Arrière des côtés : la lisière reste haute (rien ne dépasse sous les oreilles, vu de face)
            t = S + (a - 95) / 25 * min(6, B - S)
        elif a < 155:
            t = S + min(6, B - S) + (a - 120) / 35 * (B - S - min(6, B - S))
        else:
            t = B
        return math.radians(t)
    return hl


_TPL = None


def teardrop(bm, center, q, w, t, l, fat=0.3):
    """Mèche en goutte : ellipsoïde plus large en bas (le bout qui pend), axe long = z local."""
    global _TPL
    if _TPL is None:
        tb = bmesh.new()
        bmesh.ops.create_uvsphere(tb, u_segments=16, v_segments=10, radius=1.0)
        _TPL = ([v.co.copy() for v in tb.verts], [[v.index for v in f.verts] for f in tb.faces])
        tb.free()
    cos, faces = _TPL
    vs = []
    for c in cos:
        k = 1 + fat * (-c.z)
        vs.append(bm.verts.new(center + q @ Vector((c.x * w * k, c.y * t * k, c.z * l))))
    for f in faces:
        bm.faces.new([vs[i] for i in f])


# ---------------------------------------------------------------- Coiffures (mèches sculptées)
#
# Chaque coiffure = de longues mèches effilées posées sur le crâne (du sommet, de la raie ou de l'avant vers la
# lisière), éventuellement prolongées vers le bas (cheveux longs), puis fusionnées en une seule masse lisse
# (remaillage voxel + lissage) : les sillons naissent entre les mèches, les pointes restent arrondies.

def unit_dir(theta, phi):
    return Vector((math.sin(theta) * math.sin(phi), -math.sin(theta) * math.cos(phi), math.cos(theta)))


def angles_of(d):
    d = d.normalized()
    theta = math.acos(max(-1.0, min(1.0, d.z)))
    phi = math.atan2(d.x, -d.y)
    return theta, phi


def slerp(a, b, t):
    a, b = a.normalized(), b.normalized()
    om = math.acos(max(-1.0, min(1.0, a.dot(b))))
    if om < 1e-4:
        return a.copy()
    return (a * math.sin((1 - t) * om) + b * math.sin(t * om)) / math.sin(om)


LOCKS = []  # axes des mèches de la coiffure en cours : (points, largeurs) -> sillons après la fusion


def sweep_tube(bm, pts, ups, wfun, tfun, seg=14):
    """Tube à section elliptique le long de pts (normale « up » donnée à chaque point), bouts fermés."""
    n = len(pts)
    LOCKS.append(([p.copy() for p in pts], [wfun(i / (n - 1)) for i in range(n)]))
    rings = []
    for i in range(n):
        s = i / (n - 1)
        T = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
        N = ups[i] - T * ups[i].dot(T)
        if N.length < 0.25:
            # « up » presque parallèle à la mèche : n'importe quelle perpendiculaire stable
            N = T.cross(Vector((1, 0, 0)) if abs(T.x) < 0.8 else Vector((0, 1, 0)))
        N = N.normalized()
        B = T.cross(N).normalized()
        w, t = wfun(s), tfun(s)
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            ring.append(bm.verts.new(pts[i] + B * math.cos(a) * w + N * math.sin(a) * t))
        rings.append(ring)
    for i in range(n - 1):
        for k in range(seg):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


def lock(bm, start, end, w, t, lift=0.07, bulge=0.05, curl=0.0, tip='round', drop=None, splay=0.0, arc=0.0, n=26):
    """Mèche du point `start` au point `end` du crâne (directions unitaires), sur le chemin le plus court,
    décollée de `lift` + un bombé ; `curl` relève (> 0) ou rentre (< 0) la pointe ; `drop` : z de fin si la mèche
    continue en tombant (cheveux longs) ; `arc` : courbe la mèche sur le côté."""
    pts, ups = [], []
    side_axis = start.cross(end).normalized() if start.cross(end).length > 1e-4 else Vector((0, 0, 1))
    for i in range(n):
        s = i / (n - 1)
        d = slerp(start, end, s)
        if arc:
            d = (d + side_axis * arc * math.sin(math.pi * s)).normalized()
        th, ph = angles_of(d)
        lf = lift + bulge * math.sin(math.pi * min(1.0, s * 1.15)) ** 0.8
        if drop is None and curl:
            lf += curl * smooth01((s - 0.7) / 0.3) ** 2
        p, nrm = surface_point(th, ph, lf)
        pts.append(p)
        ups.append(nrm)
    if drop is not None:
        # Cheveux longs : la mèche quitte le crâne et tombe, un peu écartée, la pointe rentre vers l'intérieur
        last = pts[-1]
        out = Vector((last.x, last.y, 0))
        out = out.normalized() if out.length > 1e-4 else Vector((0, 1, 0))
        z0 = last.z
        m = max(6, int((z0 - drop) / 0.08))
        for i in range(1, m + 1):
            s = i / m
            z = z0 + (drop - z0) * s
            r = splay * s + 0.04 * math.sin(math.pi * s)
            tuck = -0.08 * smooth01((s - 0.8) / 0.2)
            pts.append(Vector((last.x, last.y, z)) + out * (r + tuck))
            ups.append(out.copy())
    N = len(pts)
    pointy = tip == 'point'
    blunt = tip == 'blunt'

    def taper(s):
        if pointy:
            return max(0.04, 1 - s ** 1.4)
        if blunt:
            return 1 - 0.45 * smooth01((s - 0.9) / 0.1)
        return 1 - 0.7 * smooth01((s - 0.78) / 0.22)
    wf = lambda s: w * (0.7 + 0.3 * math.sin(math.pi * min(1.0, 0.25 + s))) * taper(s)
    tf = lambda s: t * (0.75 + 0.25 * math.sin(math.pi * min(1.0, 0.25 + s))) * taper(s)
    sweep_tube(bm, pts, ups, wf, tf)


def grooves(ob, strength=1.0):
    """Sillons entre les mèches (canal bleu) : 1 au milieu d'une mèche, ~0 au bord où deux mèches se touchent."""
    import numpy as np
    if not LOCKS:
        return
    P = np.array([[p.x, p.y, p.z] for pts, _ in LOCKS for p in pts])
    W = np.array([w for _, ws in LOCKS for w in ws])
    ID = np.array([i for i, (pts, _) in enumerate(LOCKS) for _ in pts])
    me = ob.data
    V = np.array([v.co[:] for v in me.vertices])
    out = np.ones(len(V))
    for a in range(0, len(V), 2000):
        v = V[a:a + 2000]
        d = np.linalg.norm(v[:, None, :] - P[None, :, :], axis=2) / np.maximum(W[None, :], 0.03)
        # Meilleure distance relative par mèche, puis les deux mèches les plus proches
        best = np.full((len(v), len(LOCKS)), 9.0)
        np.minimum.at(best.T, ID, d.T)
        best.sort(axis=1)
        d1, d2 = best[:, 0], best[:, 1] if best.shape[1] > 1 else np.full(len(v), 9.0)
        # Sillon là où deux mèches sont presque aussi proches l'une que l'autre
        g = np.clip((d2 - d1) / 0.16, 0, 1)
        out[a:a + 2000] = 1 - strength * (1 - g) ** 3
    attr = me.color_attributes['col']
    for i, c in enumerate(attr.data):
        col = c.color
        c.color = (col[0], col[1], float(out[i]), 1.0)


def fuse(name, bm, voxel=0.017, ratio=0.35, smooth_iter=6):  # noqa: E302
    """Fusionne les mèches en une masse : remaillage voxel, lissage, allègement."""
    ob = mesh_from_bm(name, bm)
    bpy.context.view_layer.objects.active = ob
    r = ob.modifiers.new('remesh', 'REMESH')
    r.mode = 'VOXEL'
    r.voxel_size = voxel
    r.adaptivity = 0.0
    sm = ob.modifiers.new('smooth', 'CORRECTIVE_SMOOTH')
    sm.iterations = smooth_iter
    sm.use_only_smooth = True
    d = ob.modifiers.new('dec', 'DECIMATE')
    d.ratio = ratio
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    old = ob.data
    ob.data = me
    bpy.data.meshes.remove(old)
    smooth(ob)
    return ob


# Réglages des coiffures (numéros de l'app). hl : lisière (F, S, B en degrés, pointes des mèches) ;
# flow : d'où partent les mèches ('crown' sommet arrière, 'part' raie, 'front' avant vers l'arrière) ;
# fringe : frange ('blunt' droite, 'curtain' rideau, 'swept' sur le côté, 'bowl' bol) ; long : z de fin des longueurs.
HAIRSTYLES = {
    1: dict(hl=(58, 92, 140), shaved=True),
    2: dict(hl=(80, 98, 130), flow='crown', fringe='bowl', w=0.17, t=0.1),
    3: dict(hl=(70, 95, 130), flow='crown', fringe='swept', w=0.17, t=0.1, sweep=28, cowlick=True),
    4: dict(hl=(64, 95, 130), flow='part', part=-34, w=0.18, t=0.1),
    5: dict(hl=(66, 95, 128), flow='crown', spikes=True, w=0.15, t=0.1),
    6: dict(hl=(54, 95, 132), flow='front', w=0.18, t=0.08, quiff=True),
    7: dict(hl=(70, 96, 130), flow='part', part=0, fringe='curtain', w=0.17, t=0.1),
    8: dict(hl=(84, 100, 130), flow='crown', fringe='blunt', w=0.17, t=0.1),
    9: dict(hl=(58, 92, 140), shaved=True, crest=True),
    10: dict(hl=(70, 100, 139), curly=True),
    11: dict(hl=(82, 104, 104), flow='crown', fringe='bowl', w=0.17, t=0.1, long=-0.78),
    12: dict(hl=(64, 104, 104), flow='part', part=-34, w=0.18, t=0.1, long=-0.82),
    13: dict(hl=(70, 104, 104), flow='part', part=0, fringe='curtain', w=0.17, t=0.1, long=-1.3),
    14: dict(hl=(64, 104, 104), flow='part', part=-34, w=0.18, t=0.1, long=-1.75),
    15: dict(hl=(84, 104, 104), flow='crown', fringe='blunt', w=0.17, t=0.1, long=-1.75),
    16: dict(hl=(68, 104, 104), flow='part', part=-40, fringe='swept', sweep=30, w=0.18, t=0.1, long=-1.6, sidelock=True),
    17: dict(hl=(56, 95, 132), flow='bun', bun=(160, 22), w=0.18, t=0.08),
    18: dict(hl=(62, 95, 130), flow='part', part=0, w=0.17, t=0.09, buns=True),
    19: dict(hl=(84, 98, 130), flow='crown', fringe='blunt', w=0.17, t=0.1, tails=True),
    20: dict(hl=(68, 96, 130), flow='pony', fringe='swept', sweep=30, w=0.17, t=0.09),
    21: dict(hl=(64, 110, 150), curly=True, afro=True),
    22: dict(hl=(70, 104, 104), curly=True, long=-1.6),
    23: dict(hl=(70, 104, 104), flow='part', part=0, fringe='curtain', w=0.17, t=0.1, long=-0.82),
}


def wrap(a):
    return (a + 180) % 360 - 180


def build_hair(num, spec):
    name = f'hair_{num}'
    rnd = random.Random(num * 11 + 5)
    bm = bmesh.new()
    F, S_, B = spec['hl']
    hl = hairline_of(F, S_, B)
    w, t = spec.get('w', 0.17), spec.get('t', 0.1)
    longz = spec.get('long')
    fringe = spec.get('fringe')
    flow = spec.get('flow', 'crown')
    part = spec.get('part', 0)

    if spec.get('curly'):
        return build_curly(num, spec)
    shaved = spec.get('shaved', False)

    def end_of(ph, inset=2.0):
        """Pointe de la mèche sur la lisière (ou un peu au-dessus). Avec une raie de côté, le grand côté
        balaie le front en diagonale (la lisière descend en s'éloignant de la raie)."""
        th = hl(math.radians(ph)) - math.radians(inset)
        if flow == 'part' and part and abs(wrap(ph)) < 70:
            away = wrap(ph - part) * (1 if part < 0 else -1)
            if away > 0:
                th += math.radians(min(20.0, away * 0.28)) * smooth01((70 - abs(wrap(ph))) / 30)
        return unit_dir(th, math.radians(ph))

    # 1) Couche principale : des mèches tout autour de la tête
    step = 11 if longz is not None else 13
    front_open = 40 if fringe else 0  # la frange a ses propres mèches
    for k in range(0 if shaved or flow == 'front' else int(360 / step)):
        ph = -180 + step * (k + 0.5) + rnd.uniform(-2, 2)
        if abs(wrap(ph)) < front_open:
            continue
        is_long = longz is not None and abs(wrap(ph)) > 62
        end = end_of(ph, 0 if is_long else 3)
        if is_long:
            end = unit_dir(math.radians(100), math.radians(ph))
        if flow == 'crown' or (flow == 'part' and False):
            start = unit_dir(math.radians(14), math.radians(178))
            start = slerp(start, end, 0.08)
        elif flow == 'part':
            # La raie : du front (theta 45) au sommet (theta 8), sur l'azimut `part` ; les mèches partent de là
            u = abs(wrap(ph - part)) / 180
            start = unit_dir(math.radians(45 - 37 * u), math.radians(part + (3 if wrap(ph - part) > 0 else -3)))
        elif flow == 'front':
            start = unit_dir(math.radians(F + 6), math.radians(ph * 0.25))
            end = end_of(ph if abs(wrap(ph)) > 60 else 180 - (0 if abs(ph) < 1 else 0) + ph * 0.6, 3)
        elif flow in ('bun', 'pony'):
            tie = spec.get('bun', (165, 26)) if flow == 'bun' else (168, 30)
            start = unit_dir(math.radians(tie[1]), math.radians(tie[0]))
        else:
            start = unit_dir(math.radians(14), math.radians(178))
        if flow in ('bun', 'pony'):
            start, end = end, start  # de la lisière vers l'attache
        sw = spec.get('sweep', 0) if flow == 'crown' else 0
        lock(bm, start, end, w * (1.15 + rnd.uniform(-0.1, 0.1)) * (1.5 if is_long else 1), t * (1.4 if is_long else 1), lift=0.08, bulge=0.1 + (0.04 if flow == 'crown' else 0.02),
             curl=0.03 if not is_long else 0.0, drop=(longz if is_long else None), splay=0.1, arc=math.radians(sw) * 0.3, tip='blunt' if is_long else 'round')
        # Deuxième couche décalée et un peu plus courte : du volume, des sillons entre les mèches
        ph2 = ph + step / 2
        if abs(wrap(ph2)) < front_open:
            continue
        end2 = end_of(ph2, 6)
        if flow in ('bun', 'pony'):
            lock(bm, end2, start, w * 0.9, t * 0.9, lift=0.09, bulge=0.05)
        else:
            s2 = start if flow != 'part' else unit_dir(math.radians(30), math.radians(part + (3 if wrap(ph2 - part) > 0 else -3)))
            lock(bm, slerp(s2, end2, 0.35), end2, w * 1.1, t * 0.9, lift=0.12, bulge=0.1, curl=0.04)

    if flow == 'front':
        for k in range(26):
            ph = -180 + 360 * (k + 0.5) / 26
            a = abs(wrap(ph))
            if a < 100:
                start = unit_dir(math.radians(F + 2 + 0.1 * a), math.radians(ph))
                ph_b = (180 - a * 0.55) * (1 if ph >= 0 else -1)
            else:
                start = unit_dir(math.radians(16), math.radians(ph * 0.4 + (90 if ph > 0 else -90) * 0))
                ph_b = ph
            end = end_of(ph_b, 3)
            lock(bm, start, end, w * 1.2, t, lift=0.06, bulge=0.07, curl=-0.02, tip='round')

    # 2) Frange
    if fringe:
        if fringe in ('blunt', 'bowl'):
            phs = list(range(-48, 49, 12)) if fringe == 'blunt' else list(range(-50, 51, 14))
            for ph in phs:
                s0 = unit_dir(math.radians(22), math.radians(ph * 0.5))
                e = unit_dir(math.radians(F), math.radians(ph))
                lock(bm, s0, e, w * (1.7 if fringe == 'blunt' else 1.8), t * 1.25, lift=0.09, bulge=0.1, curl=0.0, tip='blunt')
        elif fringe == 'curtain':
            for side in (-1, 1):
                for i, ph in enumerate((8, 22, 36)):
                    s0 = unit_dir(math.radians(36 - 6 * i), math.radians(side * 3))
                    e = unit_dir(math.radians(F - 4 + 6 * i), math.radians(side * (ph + 16)))
                    lock(bm, s0, e, w * 1.4, t * 1.2, lift=0.09, bulge=0.1, curl=0.04)
        elif fringe == 'swept':
            sw = spec.get('sweep', 28)
            for i, ph in enumerate(range(-44, 45, 14)):
                s0 = unit_dir(math.radians(28), math.radians(ph - sw - 10))
                e = unit_dir(math.radians(F - 8 + 0.1 * (ph + 44)), math.radians(ph + sw))
                lock(bm, s0, e, w * 1.4, t * 1.2, lift=0.09, bulge=0.1, curl=0.05, arc=0.15)

    # 3) Volumes particuliers
    if spec.get('spikes'):
        for i in range(24):
            ph = -180 + 15 * i + rnd.uniform(-4, 4)
            th = rnd.uniform(18, 62) if abs(wrap(ph)) > 40 else rnd.uniform(30, 58)
            base = unit_dir(math.radians(th), math.radians(ph))
            p, nrm = surface_point(math.radians(th), math.radians(ph), 0.06)
            up = (nrm + Vector((0, 0, 0.7)) + (Vector((0, -0.5, 0)) if abs(wrap(ph)) < 60 else Vector())).normalized()
            pts = [p - nrm * 0.05 + up * (0.34 * s) for s in (0, 0.25, 0.5, 0.75, 1.0)]
            sweep_tube(bm, pts, [nrm] * len(pts), lambda s: 0.13 * (1 - s ** 1.3) + 0.01, lambda s: 0.09 * (1 - s ** 1.3) + 0.01)
    if spec.get('cowlick'):
        p, nrm = surface_point(math.radians(18), math.radians(170), 0.08)
        pts = [p, p + Vector((0.02, 0.05, 0.12)), p + Vector((0.08, 0.02, 0.24)), p + Vector((0.16, -0.06, 0.28))]
        sweep_tube(bm, pts, [Vector((0, 0, 1))] * 4, lambda s: 0.08 * (1 - s) + 0.01, lambda s: 0.05 * (1 - s) + 0.01)
    if spec.get('quiff'):
        for ph in (-30, -10, 10, 30):
            s0 = unit_dir(math.radians(F - 2), math.radians(ph))
            e = unit_dir(math.radians(24), math.radians(ph * 0.6))
            lock(bm, s0, e, 0.2, 0.12, lift=0.12, bulge=0.12, tip='round')
    if spec.get('sidelock'):
        s0 = unit_dir(math.radians(40), math.radians(-10))
        lock(bm, s0, unit_dir(math.radians(95), math.radians(55)), 0.22, 0.12, lift=0.08, bulge=0.08, drop=-1.5, splay=0.15)
    if flow == 'bun' or spec.get('buns'):
        spots = [spec.get('bun', (160, 22))] if flow == 'bun' else [(70, 34), (-70, 34)]
        r = 0.36 if flow == 'bun' else 0.3
        for (ph, th) in spots:
            p, nrm = surface_point(math.radians(th), math.radians(ph), 0.05)
            c = p + nrm * r * 0.8
            # Boule + mèches enroulées en spirale autour
            teardrop(bm, c, Quaternion(), r * 0.82, r * 0.82, r * 0.82, 0.0)
            ref = Vector((0, 0, 1)) if abs(nrm.z) < 0.9 else Vector((1, 0, 0))
            u = nrm.cross(ref).normalized()
            v = nrm.cross(u).normalized()
            for j in range(3):
                pts, ups = [], []
                for i in range(22):
                    a = 2 * math.pi * (i / 21) * 0.9 + j * 2.1
                    h = -0.5 + i / 21
                    d = (u * math.cos(a) + v * math.sin(a)) * math.sqrt(1 - h * h * 0.6) + nrm * h * 0.7
                    pts.append(c + d.normalized() * r * 0.9)
                    ups.append(d.normalized())
                sweep_tube(bm, pts, ups, lambda s: 0.12 * (1 - 0.6 * smooth01((s - 0.8) / 0.2)), lambda s: 0.08)
    if spec.get('tails') or flow == 'pony':
        ties = [(Vector((-1.03, 0.12, -0.05)), -1), (Vector((1.03, 0.12, -0.05)), 1)] if spec.get('tails') else [(None, 0)]
        for tie_p, sd in ties:
            if flow == 'pony':
                tie_p = surface_point(math.radians(30), math.radians(168), 0.12)[0]
                path = [tie_p, tie_p + Vector((0.08, 0.32, 0.06)), tie_p + Vector((0.2, 0.55, -0.35)), tie_p + Vector((0.18, 0.5, -0.95)), tie_p + Vector((0.08, 0.4, -1.3))]
            else:
                path = [tie_p, tie_p + Vector((sd * 0.16, 0.0, -0.06)), tie_p + Vector((sd * 0.3, 0.03, -0.32)), tie_p + Vector((sd * 0.26, 0.06, -0.62)), tie_p + Vector((sd * 0.14, 0.08, -0.76))]
            for j, off in enumerate((-0.09, 0.0, 0.09)):
                pts = [pp + Vector((0, off, 0)) if sd else pp + Vector((off, 0, 0)) for pp in path]
                ups = [Vector((sd, 0, 0)) if sd else Vector((0, 1, 0))] * len(pts)
                big = 1.0 if sd else 1.15
                sweep_tube(bm, pts, ups, lambda s, big=big: big * (0.16 * (1 - 0.55 * s ** 1.6) + 0.02) * (0.75 + 0.25 * math.sin(math.pi * min(1, 0.3 + s))),
                           lambda s, big=big: big * (0.14 * (1 - 0.55 * s ** 1.6) + 0.02))
            # Élastique
            ax = Vector((sd, 0, 0)) if sd else Vector((0, 0.6, 0.3)).normalized()
            q = Vector((0, 0, 1)).rotation_difference(ax)
            teardrop(bm, tie_p + ax * 0.03, q, 0.1, 0.1, 0.05, 0.0)
    if spec.get('crest'):
        for i, th in enumerate((-58, -44, -30, -16, -2, 12, 26, 40)):
            ph = 0 if th < 0 else 180
            tt = abs(th) + 4
            p, nrm = surface_point(math.radians(tt), math.radians(ph), 0.02)
            up = (nrm + Vector((0, 0.35, 0.6))).normalized()
            pts = [p - nrm * 0.04 + up * (0.38 * s) for s in (0, 0.33, 0.66, 1.0)]
            sweep_tube(bm, pts, [Vector((1, 0, 0))] * 4, lambda s: 0.06 * (1 - s ** 1.3) + 0.01, lambda s: 0.14 * (1 - s ** 1.3) + 0.01)

    hair = fuse(name, bm, smooth_iter=16)
    set_zone_colors(hair, lambda co: ZONES['hair'])
    grooves(hair)
    LOCKS.clear()
    return hair, (F, S_, B)


def curl_loop(bm, p, n, down, R, w, t, turn=1.6, roll=0.0):
    """Boucle : une mèche courte qui sort du crâne et s'enroule sur elle-même (arc de cercle de `turn` tours/2)."""
    side = n.cross(down).normalized()
    d = (down * math.cos(roll) + side * math.sin(roll)).normalized()
    pts, ups = [], []
    N = 20
    for i in range(N):
        a = math.pi * turn * i / (N - 1)
        q = p + n * R * (1 - math.cos(a)) + d * R * math.sin(a) + side * 0.02 * a
        pts.append(q)
        ups.append((n * math.cos(a) - d * math.sin(a)).normalized().cross(side).normalized() if False else side)
    sweep_tube(bm, pts, ups, lambda s: w * (0.85 + 0.15 * math.sin(math.pi * s)) * (1 - 0.35 * smooth01((s - 0.8) / 0.2)),
               lambda s: t * (1 - 0.35 * smooth01((s - 0.8) / 0.2)), seg=12)


def build_curly(num, spec):
    """Bouclés (10, 21, 22) : de vraies boucles enroulées, serrées, fusionnées en une masse bosselée."""
    name = f'hair_{num}'
    rnd = random.Random(num * 7 + 3)
    bm = bmesh.new()
    F, S_, B = spec['hl']
    hl = hairline_of(F, S_, B)
    afro = spec.get('afro')
    layers = [0.04, 0.2, 0.36] if afro else [0.04]
    R0 = 0.11 if not afro else 0.13
    for li, lift0 in enumerate(layers):
        rows = [(4, 2), (18, 7), (32, 11), (46, 14), (60, 16), (74, 18), (88, 19), (102, 19), (116, 18), (130, 16), (144, 13)]
        for ri, (tdeg, cnt) in enumerate(rows):
            th = math.radians(tdeg)
            for k in range(cnt):
                ph = 2 * math.pi * (k + (0.5 if (ri + li) % 2 else 0) + rnd.uniform(-0.2, 0.2)) / cnt
                lim = hl(ph) - (math.radians(4) if not afro else -math.radians(6 * li))
                if th > lim:
                    continue
                # Afro : les couches extérieures s'écartent du visage (ouverture ronde)
                if afro and li and abs(wrap(math.degrees(ph))) < 50 and tdeg > 50 - 14 * li:
                    continue
                p, n = surface_point(th + math.radians(rnd.uniform(-3, 3)), ph, lift0 + 0.02 * rnd.random())
                q = clump_frame(th, ph, n, 0.0, 0.0)
                down = q @ Vector((0, 0, -1))
                sc = 1 + rnd.uniform(-0.15, 0.15)
                curl_loop(bm, p, n, down, R0 * sc, 0.085 * sc, 0.07 * sc, turn=rnd.uniform(1.3, 1.8), roll=rnd.uniform(-1.4, 1.4))
    if spec.get('long') is not None:
        zend = spec['long']
        for k in range(24):
            ph = -180 + 15 * (k + 0.5)
            if abs(wrap(ph)) < 56:
                continue
            phi = math.radians(ph)
            out = Vector((math.sin(phi), -math.cos(phi) * 0.95, 0)).normalized()
            z = 0.0
            j = 0
            while z > zend + 0.12:
                spread = 1.06 + 0.09 * max(0, -z - 0.4)
                p = out * spread + Vector((0, 0, z))
                side = out.cross(Vector((0, 0, -1))).normalized()
                curl_loop(bm, p + side * 0.04 * (1 if j % 2 else -1), out, Vector((0, 0, -1)), 0.11, 0.09, 0.075,
                          turn=rnd.uniform(1.3, 1.7), roll=rnd.uniform(-1.0, 1.0))
                z -= 0.17
                j += 1
    hair = fuse(name, bm, voxel=0.016, ratio=0.3, smooth_iter=6)
    set_zone_colors(hair, lambda co: ZONES['hair'])
    grooves(hair, 0.8)
    LOCKS.clear()
    return hair, (F, S_, B)


# ---------------------------------------------------------------- Corps

TORSO_Y = -0.16


def build_torso():
    prof = [(-0.86, 0.2, 0.2), (-0.93, 0.3, 0.26), (-1.02, 0.36, 0.31), (-1.15, 0.39, 0.33), (-1.35, 0.41, 0.35),
            (-1.58, 0.43, 0.36), (-1.74, 0.445, 0.37), (-1.8, 0.44, 0.365), (-1.83, 0.41, 0.34), (-1.845, 0.3, 0.25)]
    t = lathe('torso', prof, seg=48, cy=TORSO_Y)
    subsurf(t, 1)
    set_zone_colors(t, lambda co: ZONES['shirt'])
    return t


SHOULDER = (0.33, TORSO_Y, -1.1)
CUFF = (0.66, TORSO_Y, -1.73)


def build_arm(s):
    sh = Vector((s * SHOULDER[0], SHOULDER[1], SHOULDER[2]))
    cf = Vector((s * CUFF[0], CUFF[1], CUFF[2]))
    axis = (cf - sh)
    L = axis.length
    # Manche : tube le long de l'axe, plus large à l'épaule
    prof = [(0.06, 0.06, 0.06), (0.0, 0.14, 0.14), (-0.25 * L, 0.135, 0.13), (-0.7 * L, 0.125, 0.12), (-L, 0.125, 0.12), (-L - 0.03, 0.08, 0.08)]
    sleeve = lathe('sleeve', prof, seg=28)
    q = Vector((0, 0, -1)).rotation_difference(axis.normalized())
    sleeve.data.transform(Matrix.Translation(sh) @ q.to_matrix().to_4x4())
    subsurf(sleeve, 1)
    set_zone_colors(sleeve, lambda co: ZONES['shirt'])
    # Main : moufle ronde, doigts vers le bas, pouce vers l'avant et l'intérieur
    hc = cf + axis.normalized() * 0.11
    hand = ellipsoid('hand', hc, (0.12, 0.095, 0.155), q, 24, 16)
    thumb = ellipsoid('thumb', hc + Vector((-s * 0.06, -0.07, 0.03)), (0.045, 0.045, 0.075),
                      Quaternion((0, 1, 0), s * 0.5), 16, 10)
    h = join('hand', [hand, thumb])
    set_zone_colors(h, lambda co: ZONES['skin'])
    arm = join('arm_' + ('R' if s > 0 else 'L'), [sleeve, h])
    return arm, sh


HIP = (0.235, -0.08, -1.86)


def build_leg(s):
    x = s * HIP[0]
    prof = [(-1.8, 0.18, 0.19), (-1.9, 0.185, 0.2), (-2.2, 0.175, 0.19), (-2.4, 0.175, 0.19), (-2.43, 0.14, 0.15)]
    leg = lathe('pants', prof, seg=28, cx=x, cy=HIP[1])
    subsurf(leg, 1)
    set_zone_colors(leg, lambda co: ZONES['pants'])
    # Chaussure : grosse, arrondie, semelle plate
    shoe = ellipsoid('shoe', Vector((x + s * 0.02, HIP[1] - 0.15, -2.46)), (0.22, 0.31, 0.135), None, 32, 18)
    for v in shoe.data.vertices:
        if v.co.z < GROUND + 0.02:
            v.co.z = GROUND + 0.02 + (v.co.z - GROUND - 0.02) * 0.15
    set_zone_colors(shoe, lambda co: ZONES['shoe'])
    out = join('leg_' + ('R' if s > 0 else 'L'), [leg, shoe])
    return out, Vector((x, HIP[1], HIP[2]))


def build_hips():
    prof = [(-1.7, 0.41, 0.34), (-1.82, 0.42, 0.345), (-1.94, 0.38, 0.31), (-2.0, 0.22, 0.2)]
    h = lathe('hips', prof, seg=40, cy=HIP[1])
    subsurf(h, 1)
    set_zone_colors(h, lambda co: ZONES['pants'])
    return h


# ---------------------------------------------------------------- Assemblage

head = build_head()
ears = build_ears()
nose = build_nose()
hairs = []
hairlines = {}
BODY_ONLY = '--body-only' in sys.argv
ONLY = [int(x) for x in sys.argv[sys.argv.index('--hair') + 1].split(',')] if '--hair' in sys.argv else None
if ONLY:
    BODY_ONLY = True  # n'exporte que les coiffures demandées (et le corps)
for num, spec in HAIRSTYLES.items():
    if ONLY is not None and num not in ONLY:
        continue
    if BODY_ONLY and ONLY is None and num != 10:
        continue
    if spec.get('shaved') and not spec.get('crest'):
        hairlines[num] = {'hl': spec['hl'], 'shaved': True}
        continue
    h, hlv = build_hair(num, spec)
    hairs.append(h)
    hairlines[num] = {'hl': hlv, 'shaved': bool(spec.get('shaved'))}
torso = build_torso()
hips = build_hips()
torso = join('torso', [torso, hips])
armR, shR = build_arm(1)
armL, shL = build_arm(-1)
legR, hpR = build_leg(1)
legL, hpL = build_leg(-1)

parts = [head, ears, nose, *hairs, torso, armR, armL, legR, legL]
for h in hairs:
    bake_occlusion([h], [h, head, ears], rays=14, dist=0.35, strength=1.3)
bake_occlusion([head, ears, nose], [head, ears, nose], rays=16, dist=0.35, strength=0.9)
bake_occlusion([torso, armR, armL, legR, legL], [torso, armR, armL, legR, legL, head], rays=16, dist=0.35, strength=0.9)

# Pivots (repère Blender) : épaules, hanches -> métadonnées (le site anime les pièces en bloc)
meta = {
    'ground': GROUND,
    'top': max([(h.matrix_world @ v.co).z for h in hairs if h.name == 'hair_10' for v in h.data.vertices] or [1.22]),
    'hairlines': hairlines,
    'pivots': {'arm_R': list(shR), 'arm_L': list(shL), 'leg_R': list(hpR), 'leg_L': list(hpL)},
    'zones': ZONES,
}
for p in parts:
    p.data.materials.append(bpy.data.materials.get('Bouille') or bpy.data.materials.new('Bouille'))

def export(obs, path):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True,
                              export_yup=True, export_apply=True, export_texcoords=True, export_normals=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_materials='PLACEHOLDER')


# Corps et tête dans un fichier, chaque coiffure dans le sien (chargée seulement si une Bouille la porte)
export([p for p in parts if not p.name.startswith('hair_')], os.path.join(OUT, 'bouille-v2.glb'))
os.makedirs(os.path.join(OUT, 'hair-v2'), exist_ok=True)
for h in hairs:
    if not BODY_ONLY or ONLY:
        export([h], os.path.join(OUT, 'hair-v2', h.name + '.glb'))
META_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'bouille', 'bouille-v2.json')
if BODY_ONLY and os.path.exists(META_PATH):
    # Coiffures non reconstruites : on garde leurs lisières
    with open(META_PATH) as f:
        meta['hairlines'] = {**json.load(f).get('hairlines', {}), **{str(k): v for k, v in meta['hairlines'].items()}}
with open(META_PATH, 'w') as f:
    json.dump(meta, f, indent=1)
print('OK', {p.name: len(p.data.vertices) for p in parts})
