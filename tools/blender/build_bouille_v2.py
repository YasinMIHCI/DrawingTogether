"""Bouille v2, copie de la référence (docs/bouille-refs/01, sculpture Meshy) -> public/models/bouille-v2.glb

Lancer : python -m pip install bpy==5.3.0 ; python tools/blender/build_bouille_v2.py -- public/models
Repère Blender : Z vers le haut, la Bouille regarde vers -Y. Unité = rayon de la tête (225 px sur la planche 1024).
Centre de la tête en (0, 0, 0) ; le sol est à z = GROUND.

Pièces (objets nommés, animées en bloc par le site) :
  head (UV : projection de face, u = x/2 + 0.5, v = z/2 + 0.5), ears, nose, hair_<n>,
  torso, arm_L / arm_R (manche + main, pivot à l'épaule), leg_L / leg_R (jambe + chaussure, pivot à la hanche).
Chaque pièce porte une couleur de sommets : R = zone (voir ZONES), G = occlusion (1 = à l'air, 0 = au fond d'un creux).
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


# Réglages des coiffures (numéros de l'app). hl : lisière (F, S, B en degrés) ; clump : (largeur, longueur, épaisseur) ;
# twist : désordre ; bias : mèches couchées d'un côté ; tilt : mèches relevées ; fringe : (theta, [phi...], taille, twist) ;
# curtain : cheveux qui tombent (z de fin, phi minimal devant) ; curly : boucles ; shaved : rasé (pas de mèches) ;
# spikes : pointes ; crest : crête ; buns / tails / pony : volumes.
HAIRSTYLES = {
    1: dict(hl=(58, 92, 140), shaved=True),
    2: dict(hl=(84, 98, 132), clump=(0.2, 0.32, 0.13), twist=0.08, fringe=(66, list(range(-70, 71, 20)), 0.95, 0.05)),
    3: dict(hl=(72, 96, 132), clump=(0.21, 0.36, 0.14), twist=0.15, bias=0.45, fringe=(60, [-58, -38, -18, 2, 22], 1.0, 0.55), cowlick=True),
    4: dict(hl=(66, 95, 132), clump=(0.22, 0.4, 0.12), twist=0.05, bias=0.6, part=-30),
    5: dict(hl=(70, 95, 128), clump=(0.15, 0.34, 0.12), twist=0.2, spikes=True),
    6: dict(hl=(58, 95, 134), clump=(0.24, 0.44, 0.09), twist=0.02, tilt=0.0, quiff=True),
    7: dict(hl=(72, 96, 132), clump=(0.21, 0.36, 0.13), twist=0.1, fringe=(58, [-62, -44, -26, 26, 44, 62], 1.0, 0.5), part=0),
    8: dict(hl=(86, 100, 132), clump=(0.2, 0.34, 0.13), twist=0.06, fringe=(68, list(range(-72, 73, 16)), 0.85, 0.0)),
    9: dict(hl=(58, 92, 140), shaved=True, crest=True),
    10: dict(hl=(70, 100, 139), clump=(0.2, 0.36, 0.15), twist=0.3, curly=True, fringe=(62, [-56, -34, -12, 10, 32, 54], 1.0, 0.4)),
    11: dict(hl=(84, 100, 120), clump=(0.2, 0.32, 0.13), twist=0.08, fringe=(66, list(range(-70, 71, 20)), 0.95, 0.05), curtain=(-0.8, 60)),
    12: dict(hl=(66, 100, 120), clump=(0.22, 0.4, 0.12), twist=0.05, bias=0.6, part=-30, curtain=(-0.85, 55)),
    13: dict(hl=(72, 100, 120), clump=(0.21, 0.36, 0.13), twist=0.1, fringe=(58, [-62, -44, -26, 26, 44, 62], 1.0, 0.5), part=0, curtain=(-1.35, 58)),
    14: dict(hl=(66, 100, 120), clump=(0.22, 0.4, 0.12), twist=0.05, bias=0.6, part=-30, curtain=(-1.75, 55)),
    15: dict(hl=(86, 100, 120), clump=(0.2, 0.34, 0.13), twist=0.06, fringe=(68, list(range(-72, 73, 16)), 0.85, 0.0), curtain=(-1.75, 64)),
    16: dict(hl=(72, 100, 120), clump=(0.21, 0.38, 0.13), twist=0.15, bias=0.5, fringe=(60, [-58, -38, -18, 2, 22], 1.0, 0.55), curtain=(-1.6, 50), sidelock=True),
    17: dict(hl=(58, 95, 134), clump=(0.24, 0.44, 0.09), twist=0.02, buns=[(150, 28, 0.4)]),
    18: dict(hl=(64, 95, 132), clump=(0.22, 0.4, 0.11), twist=0.05, bias=0.5, part=-20, buns=[(72, 34, 0.32), (-72, 34, 0.32)]),
    19: dict(hl=(86, 98, 132), clump=(0.2, 0.34, 0.13), twist=0.06, fringe=(68, list(range(-72, 73, 16)), 0.85, 0.0), tails=True),
    20: dict(hl=(72, 96, 132), clump=(0.22, 0.4, 0.11), twist=0.1, bias=0.5, fringe=(60, [-58, -38, -18, 2, 22], 1.0, 0.55), pony=True),
    21: dict(hl=(66, 110, 150), clump=(0.24, 0.36, 0.2), twist=0.4, curly=True, afro=True, fringe=(60, [-50, -30, -10, 10, 30, 50], 1.1, 0.4)),
    22: dict(hl=(70, 100, 120), clump=(0.2, 0.34, 0.15), twist=0.35, curly=True, fringe=(62, [-56, -34, -12, 10, 32, 54], 1.0, 0.4), curtain=(-1.6, 55)),
    23: dict(hl=(72, 100, 120), clump=(0.21, 0.36, 0.13), twist=0.1, fringe=(58, [-62, -44, -26, 26, 44, 62], 1.0, 0.5), part=0, curtain=(-0.85, 58)),
}


def build_hair(num, spec):
    """Coiffure en grosses mèches séparées (chacune garde son contour), comme la sculpture Meshy de la référence."""
    name = f'hair_{num}'
    rnd = random.Random(num * 7 + 3)
    bm = bmesh.new()
    F, S_, B = spec['hl']
    hl = hairline_of(F, S_, B)
    w0, l0, t0 = spec.get('clump', (0.2, 0.36, 0.14))
    tw = spec.get('twist', 0.2)
    bias = spec.get('bias', 0.0)
    curly = spec.get('curly', False)
    base_tilt = spec.get('tilt', 0.12)

    def blob(theta, phi, w, l, t, lift=0.08, tilt=0.12, twist=0.0, hang=0.5, fat=0.35):
        p, n = surface_point(theta, phi, lift)
        q = clump_frame(theta, phi, n, tilt, twist)
        down = q @ Vector((0, 0, -1))
        teardrop(bm, p + down * l * hang, q, w, t, l, fat)

    def hang_blob(c, w, l, t, out, fat=0.35, twist=0.0):
        """Mèche qui pend à la verticale (cheveux longs, queues)."""
        down = Vector((0, 0, -1))
        side = out.cross(down).normalized()
        side = (side * math.cos(twist) + down.cross(side) * 0 + out * math.sin(twist) * 0.3).normalized()
        nn = side.cross(down).normalized()
        q = Matrix((side, nn, -down)).transposed().to_quaternion()
        teardrop(bm, c, q, w, t, l, fat)

    if not spec.get('shaved'):
        # Couronnes du sommet vers la lisière
        rows = [(6, 3), (24, 7), (44, 10), (64, 12), (84, 13), (104, 13), (122, 12)]
        tip = 0.4 * l0 / 0.36
        for ri, (tdeg, n) in enumerate(rows):
            th = math.radians(tdeg)
            for k in range(n):
                phi = 2 * math.pi * (k + (0.5 if ri % 2 else 0) + rnd.uniform(-0.12, 0.12) * (1 if curly else 0.4)) / n
                if th + tip > hl(phi):
                    continue
                if 'part' in spec and tdeg < 50 and abs(math.degrees(phi) - spec['part']) < 6:
                    continue
                sc = 1 + rnd.uniform(-0.12, 0.12)
                sp = spec.get('spikes')
                # Mèches couchées vers l'arrière d'un côté de la raie (bias)
                side_tw = bias * (1 if math.sin(phi - math.radians(spec.get('part', 0))) > 0 else -1) if bias else 0
                blob(th, phi, w0 * sc, l0 * sc, t0 * sc, lift=(0.07 if not spec.get('afro') else 0.3 - 0.12 * tdeg / 130) + 0.025 * rnd.random(),
                     tilt=(1.05 if sp else (0.3 if tdeg < 20 else base_tilt)), twist=rnd.uniform(-tw, tw) + side_tw,
                     fat=(-0.35 if sp else 0.35), hang=(0.2 if sp else 0.5))
        if spec.get('afro'):
            # Deuxième couche plus loin du crâne : la grande boule
            for ri, (tdeg, n) in enumerate([(20, 8), (45, 12), (70, 15), (95, 16), (118, 14)]):
                for k in range(n):
                    phi = 2 * math.pi * (k + rnd.uniform(-0.2, 0.2)) / n
                    if math.radians(tdeg) + 0.3 > hl(phi):
                        continue
                    sc = 1 + rnd.uniform(-0.15, 0.15)
                    blob(math.radians(tdeg), phi, 0.26 * sc, 0.34 * sc, 0.24 * sc, lift=0.48 - 0.1 * tdeg / 120, tilt=0.6, twist=rnd.uniform(-0.6, 0.6), fat=0.2, hang=0.2)
    # Frange
    if 'fringe' in spec:
        fth, phis, fs, ftw = spec['fringe']
        for ph in phis:
            phi = math.radians(ph + rnd.uniform(-3, 3))
            sc = fs * (1 + rnd.uniform(-0.08, 0.1))
            t_ = ftw * (1 if ph > (spec.get('part', -999) if 'part' in spec else -999) else -1) if 'part' in spec and spec['part'] == 0 else ftw
            blob(math.radians(fth + rnd.uniform(-2, 2)), phi, 0.19 * sc, 0.3 * sc, 0.13 * sc, lift=0.08, tilt=0.1,
                 twist=(t_ if not curly else rnd.uniform(-ftw, ftw)), hang=0.6, fat=0.45)
    # Cheveux longs : rideau de mèches verticales autour de la tête, dégagé devant le visage
    if 'curtain' in spec:
        zend, front = spec['curtain']
        ncol = 22
        for k in range(ncol):
            ph = -180 + 360 * (k + 0.5) / ncol
            if abs(ph) < front:
                continue
            phi = math.radians(ph)
            out = Vector((math.sin(phi), -math.cos(phi) * 0.95, 0)).normalized()
            r = 1.04 + 0.06 * (1 if curly else 0)
            z = 0.05
            while z > zend + 0.12:
                ll = (0.32 if curly else 0.42) * (1 + rnd.uniform(-0.1, 0.1))
                spread = 1 + 0.12 * max(0, -z - 0.6)  # s'écarte un peu en descendant sur les épaules
                c = Vector((math.sin(phi) * r * spread, -math.cos(phi) * r * 0.95 * spread, z - ll * 0.55))
                hang_blob(c, (0.2 if curly else 0.19), ll, (0.15 if curly else 0.12), out, fat=0.3)
                z -= ll * (0.85 if curly else 0.95)
        if spec.get('sidelock'):
            for i in range(4):
                c = Vector((0.98 - 0.02 * i, -0.45, -0.1 - 0.38 * i))
                hang_blob(c, 0.2, 0.4, 0.14, Vector((0.8, -0.6, 0)).normalized())
    # Pointes de la crête (iroquois)
    if spec.get('crest'):
        for i, (tdeg, ph) in enumerate([(52, 0), (36, 0), (20, 0), (6, 0), (20, 180), (36, 180), (52, 180)]):
            blob(math.radians(tdeg), math.radians(ph), 0.12, 0.36, 0.17, lift=0.05, tilt=1.1, fat=-0.3, hang=0.15)
    # Épi sur le dessus
    if spec.get('cowlick'):
        blob(math.radians(18), math.radians(160), 0.12, 0.3, 0.1, lift=0.1, tilt=1.3, fat=-0.2, hang=0.1)
    # Banane (plaqué)
    if spec.get('quiff'):
        for ph in (-25, 0, 25):
            blob(math.radians(40), math.radians(ph), 0.26, 0.36, 0.2, lift=0.12, tilt=0.9, hang=0.1, twist=0.0)
    # Chignons : boule de mèches enroulées
    for (ph, td, r) in spec.get('buns', []):
        p, n = surface_point(math.radians(td), math.radians(ph), 0.1)
        c = p + n * r * 0.75
        for k in range(9):
            a = 2 * math.pi * k / 9
            for lat in (-0.5, 0.25):
                d = (n * math.sin(lat) + (Vector((math.cos(a), math.sin(a), 0)) - n * n.dot(Vector((math.cos(a), math.sin(a), 0)))).normalized() * math.cos(lat)).normalized()
                hang_blob(c + d * r * 0.6, 0.18 * r / 0.35, 0.3 * r / 0.35, 0.14 * r / 0.35, d, fat=0.2)
        teardrop(bm, c, Quaternion(), r * 0.8, r * 0.8, r * 0.8, 0.0)
    # Couettes
    if spec.get('tails'):
        for s in (-1, 1):
            root = Vector((s * 1.02, 0.1, -0.1))
            pts = [root + Vector((s * 0.22 * i ** 0.7, 0.02 * i, -0.3 * i)) for i in range(4)]
            for i, c in enumerate(pts):
                hang_blob(c, 0.22 - 0.02 * i, 0.32, 0.2 - 0.02 * i, Vector((s, 0, 0)), fat=0.3, twist=0)
            teardrop(bm, root + Vector((s * 0.02, 0, 0.12)), Quaternion((0, 1, 0), math.pi / 2), 0.09, 0.09, 0.05, 0.0)
    # Queue de cheval
    if spec.get('pony'):
        root = Vector((0.2, 0.95, 0.35))
        for i in range(5):
            c = root + Vector((0.05 * i, 0.18 + 0.05 * i, -0.28 * i))
            hang_blob(c, 0.24 - 0.02 * i, 0.34, 0.22 - 0.02 * i, Vector((0.3, 1, 0)).normalized(), fat=0.3)
    hair = mesh_from_bm(name, bm)
    smooth(hair)
    set_zone_colors(hair, lambda co: ZONES['hair'])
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
for num, spec in HAIRSTYLES.items():
    if BODY_ONLY and num != 10:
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
    'top': max((h.matrix_world @ v.co).z for h in hairs if h.name == 'hair_10' for v in h.data.vertices),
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
    if not BODY_ONLY:
        export([h], os.path.join(OUT, 'hair-v2', h.name + '.glb'))
META_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'bouille', 'bouille-v2.json')
if BODY_ONLY and os.path.exists(META_PATH):
    # Coiffures non reconstruites : on garde leurs lisières
    with open(META_PATH) as f:
        meta['hairlines'] = {**json.load(f).get('hairlines', {}), **{str(k): v for k, v in meta['hairlines'].items()}}
with open(META_PATH, 'w') as f:
    json.dump(meta, f, indent=1)
print('OK', {p.name: len(p.data.vertices) for p in parts})
