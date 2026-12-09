"""Planches 3D Meshy -> pièces de la Bouille pour le site.

Lancer (Blender en module Python + numpy, scipy, pillow) :
    python -m pip install bpy==5.3.0 scipy pillow
    python tools/meshy/extraire.py <dossier des archives .zip de Meshy> [--etapes tetes,cheveux,lunettes,barbes]

Entrées : les 6 archives listées dans planches.PLANCHES (12 têtes par planche).
Sorties :
  public/models/bouille3/tete_<n>.bin   cartes radiales des 12 formes de tête (et tete_moy.bin, la tête moyenne)
  public/models/bouille3/oreilles.glb   une paire d'oreilles par forme (ears_<n>)
  public/models/bouille3/hair_<n>.glb   coiffures (1 à 24), posées sur la tête moyenne
  public/models/bouille3/glasses_<n>.glb, beard_<n>.glb, must_<n>.glb
  src/bouille/bouille3.json             repères (traits du visage, lisières, nez…) lus par le site

Repère des pièces : celui du site (three.js) ; unité = demi-largeur du crâne ; centre de la tête en (0, 0, 0) ;
la Bouille regarde vers +z. Chaque tête Meshy est recalée sur ses yeux (formes de tête) ou ajustée sur la tête
moyenne (autres planches), puis le site adapte chaque pièce à la forme choisie (déplacement radial).
"""
import os, sys, json, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np
from scipy import ndimage
from planches import PLANCHES, Planche, submesh, hsv
from traits import features, classes
from tetes import NT, NP, directions, bvh, cast, inpaint, smooth_map, sample_map
from glb import write_glb, vertex_normals
from raster import raster
from allege import decimate, keep_big, components

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'public', 'models', 'bouille3')
META_PATH = os.path.join(ROOT, 'src', 'bouille', 'bouille3.json')

# Échelle commune : 1 unité = demi-largeur du crâne (≈ 0,095 sur les planches Meshy) ; centre de la tête 0,012 au-dessus des yeux
S = 10.5
DY = 0.012
# Rayons des cartes, quantifiés sur 16 bits
R0, R1 = 0.3, 1.9


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def load_meta():
    if os.path.exists(META_PATH):
        with open(META_PATH) as f:
            return json.load(f)
    return {}


def save_meta(meta):
    with open(META_PATH, 'w') as f:
        json.dump(meta, f, indent=1)


def to_canon(p, faces, f):
    """Repère du site pour une cellule recalée sur ses yeux."""
    (x1, ey, _, _), (x2, _, _, _) = f['eyes']
    vid = np.unique(p.F[faces])
    Vc = p.V[vid]
    up = Vc[Vc[:, 1] > ey]
    return np.array([(x1 + x2) / 2, ey + DY, (up[:, 2].max() + up[:, 2].min()) / 2])


def write_map(path, r):
    q = np.clip(np.round((r - R0) / (R1 - R0) * 65535), 0, 65535).astype('<u2')
    q.tofile(path)


def read_map(path):
    return np.fromfile(path, '<u2').reshape(NT, NP).astype(np.float64) / 65535 * (R1 - R0) + R0


# ------------------------------------------------------------------ Têtes

def flatten_face(Vh, Fh, faces, paint, extra=None, iters=1500):
    """Aplanit les reliefs peints du visage (yeux, nez, bouche, sourcils) : la profondeur vue de face est bouchée
    (équation de Laplace) sous ces zones et les sommets de devant y sont ramenés. Renvoie les sommets modifiés."""
    box = (-1.4, -1.4, 1.4, 1.4)
    size = 360
    ib, zb = raster(Vh, Fh, box, size)
    ok = ib >= 0
    # Trous du rendu par échantillons (triangles plus grands qu'un pixel) : bouchés avec les voisins
    # (un trou dans la peau de devant laisse voir l'arrière du crâne : profondeur bien plus basse que ses voisins)
    full = ndimage.binary_fill_holes(ndimage.binary_closing(ok, iterations=2))
    holes = (full & ~ok) | (ok & (zb < ndimage.maximum_filter(np.where(ok, zb, -9), size=5) - 0.08))
    ok = ok & ~holes
    zv = np.where(ok, zb, 0.0)
    est = ndimage.gaussian_filter(zv, 1.5) / np.maximum(ndimage.gaussian_filter(ok.astype(float), 1.5), 1e-6)
    zb = np.where(holes, est, zb)
    ok = full
    m = np.zeros(ib.shape, bool)
    m[ib >= 0] = paint[faces[ib[ib >= 0]]]
    if extra is not None:
        m |= extra(ib, zb)
    ys, xs = np.mgrid[0:size, 0:size]
    px = box[0] + (xs + 0.5) / size * (box[2] - box[0])
    py = box[3] - (ys + 0.5) / size * (box[3] - box[1])
    m &= (np.abs(px) < 0.95) & (py > -1.05) & (py < 0.75) & (zb > 0.2)
    m = ndimage.binary_dilation(ndimage.binary_closing(m, iterations=3), iterations=11) & ok
    # Le visage est bombé : on bouche l'écart à une surface lisse (polynôme de degré 3 ajusté hors des traits),
    # sinon l'équation de Laplace tendrait une nappe plate entre les bords et creuserait les orbites
    fit = ok & ~m & (zb > 0.2) & (np.abs(px) < 1.0) & (py > -1.1) & (py < 0.8)
    def basis(x, y):
        return np.stack([x ** i * y ** j for i in range(4) for j in range(4 - i)], -1)
    coef = np.linalg.lstsq(basis(px[fit], py[fit]), zb[fit], rcond=None)[0]
    base = basis(px, py) @ coef
    res = np.where(ok, zb - base, 0.0)
    res[m] = 0
    for _ in range(iters):
        avg = (np.roll(res, 1, 0) + np.roll(res, -1, 0) + np.roll(res, 1, 1) + np.roll(res, -1, 1)) / 4
        res[m] = avg[m]
    z = np.where(ok, base + res, 0.0)
    # Puis tout le devant du visage est lissé fortement (orbites, joues gonflées autour des traits) avec un fondu
    front = ok & (zb > 0.2)
    zf = np.where(front, z, 0)
    sm = ndimage.gaussian_filter(zf, 11) / np.maximum(ndimage.gaussian_filter(front.astype(float), 11), 1e-6)
    rect = (np.abs(px) < 0.72) & (py > -0.92) & (py < 0.5)
    w = ndimage.gaussian_filter(rect.astype(float), 10) * front
    z = np.where(front, z * (1 - w) + sm * w, z)
    V = Vh.copy()
    ix = np.clip(((V[:, 0] - box[0]) / (box[2] - box[0]) * size).astype(int), 0, size - 1)
    iy = np.clip(((box[3] - V[:, 1]) / (box[3] - box[1]) * size).astype(int), 0, size - 1)
    sel = (m | (w > 0.01))[iy, ix] & front[iy, ix] & (V[:, 2] > 0.2) & (np.abs(V[:, 2] - z[iy, ix]) < 0.3)
    V[sel, 2] = z[iy, ix][sel]
    return V


def head_map(p, faces, fc_cls, tc, drop=None):
    """Carte radiale d'une tête chauve (cou coupé, traits peints et nez aplanis, oreilles bouchées) + oreilles.
    tc : passage du repère Meshy au repère canonique ; drop : triangles à ignorer (lunettes…), trous bouchés."""
    white, dark, red = fc_cls
    dirs, th, ph = directions()
    TH, PH = np.meshgrid(th, ph, indexing='ij')
    Vh, Fh, _ = submesh(p.V, p.F, faces)
    Vh = tc(Vh)
    # Cou (socle sous le menton) : retiré avant de lancer les rayons
    ymin = Vh[:, 1].min()
    ped = Vh[np.abs(Vh[:, 1] - (ymin + 0.1)) < 0.03]
    nx = (ped[:, 0].min() + ped[:, 0].max()) / 2; rx = (ped[:, 0].max() - ped[:, 0].min()) / 2 * 1.2
    nz = (ped[:, 2].min() + ped[:, 2].max()) / 2; rz = (ped[:, 2].max() - ped[:, 2].min()) / 2 * 1.2
    cen = Vh[Fh].mean(1)
    keep = ~((cen[:, 1] < -0.95) & (((cen[:, 0] - nx) / rx) ** 2 + ((cen[:, 2] - nz) / rz) ** 2 < 1)) & (cen[:, 1] > ymin + 0.06)
    if drop is not None:
        keep &= ~drop
    fsub = faces[keep]
    Vf = flatten_face(Vh, Fh[keep], fsub, white | dark | red)
    tree = bvh(Vf, Fh[keep])
    r, fidx = cast(tree, (0, 0, 0), dirs)
    hole = np.isnan(r)
    r1 = inpaint(r, hole, 600)
    # Oreilles : bosses sur les côtés, bouchées dans la carte
    pad = np.concatenate([r1[:, -8:], r1, r1[:, :8]], 1)
    med = ndimage.median_filter(pad, size=(7, 9), mode='nearest')[:, 8:-8]
    bump = ndimage.binary_dilation(((r1 - med) > 0.025) & (np.abs(np.sin(PH)) > 0.5), iterations=2)
    r2 = smooth_map(inpaint(r1, bump | hole, 1500), 0.7)
    # Devant du visage : lissage plus fort (les creux laissés par les yeux peints se verraient sous la texture)
    w = np.clip((dirs[..., 2] - 0.25) / 0.3, 0, 1) * np.clip((dirs[..., 1] + 0.85) / 0.2, 0, 1) * np.clip((0.55 - dirs[..., 1]) / 0.2, 0, 1)
    r2 = r2 * (1 - w) + smooth_map(r2, 2.2) * w
    # Oreilles : triangles nettement à l'extérieur de la tête lissée, sur les côtés
    out = np.linalg.norm(cen, axis=1) - sample_map(r2, cen)
    ear = keep & (out > 0.012) & (np.abs(cen[:, 0]) > 0.7) & (cen[:, 1] > -0.95) & (cen[:, 1] < 0.45)
    eV, eF = keep_big(*submesh(Vh, Fh, np.nonzero(ear)[0])[:2], min_faces=500, keep=2)
    return r2, (eV, eF)


def stage_heads(src, meta):
    p = Planche(os.path.join(src, find(src, 'visages')), CACHE)
    cls = classes(p.face_colors())
    shapes = []
    maps = []
    ears = []
    for ci in range(12):
        faces = p.cells()[ci]
        f, _, _ = features(p, faces)
        O = to_canon(p, faces, f)
        r, (eV, eF) = head_map(p, faces, cls, lambda X: (X - O) * S)
        maps.append(r)
        # Oreilles allégées, racine enfoncée dans la tête (pas de jour entre l'oreille et le crâne)
        eV, eF = decimate(eV, eF, 900)
        d = np.linalg.norm(eV, axis=1) - sample_map(r, eV)
        root = d < 0.03
        eV[root] -= eV[root] / np.linalg.norm(eV[root], axis=1, keepdims=True) * 0.05
        ears.append((eV, eF))
        c = lambda xy: [round(float((xy[0] - O[0]) * S), 4), round(float((xy[1] - O[1]) * S), 4)]
        info = {
            'eyes': [c(e[:2]) + [round(float(e[3] * S), 4)] for e in f['eyes']],
            'nose': c(f['nose'][:2]) + [round(float(f['nose_size'][0] * S), 4), round(float(f['nose_size'][1] * S), 4)],
            'mouth': c(f['mouth'][:2]) + [round(float((f['mouth'][3] - f['mouth'][2]) * S), 4)],
            'brows': [c(b) for b in f.get('brows', [])],
        }
        shapes.append(info)
        log('tête', ci, 'oreilles', len(eF))
    os.makedirs(OUT, exist_ok=True)
    mean = np.mean(maps, axis=0)
    for i, r in enumerate(maps):
        write_map(os.path.join(OUT, f'tete_{i}.bin'), r)
    write_map(os.path.join(OUT, 'tete_moy.bin'), mean)
    np.save(os.path.join(CACHE, 'tete_moy.npy'), mean)
    write_glb(os.path.join(OUT, 'oreilles.glb'), [
        {'name': f'ears_{i}', 'position': v, 'index': f_}
        for i, (v, f_) in enumerate(ears)
    ])
    meta['heads'] = {'NT': NT, 'NP': NP, 'R0': R0, 'R1': R1, 'shapes': shapes}
    save_meta(meta)


# ------------------------------------------------------------------ Coiffures

# Coiffure n° -> (planche, cellule). 1 (rasé) : peinture seule ; 9 (iroquois) : crête + côtés rasés.
HAIRS = {n: ('courtes', n - 1) for n in range(1, 13)}
HAIRS.update({12 + c + 1: ('longues', c) for c in range(11)})
HAIRS[24] = ('longues', 11)
SHAVED = {1: 'all', 9: 'sides'}


def sheet(src, kind, cache={}):
    if kind not in cache:
        cache[kind] = Planche(os.path.join(src, find(src, kind)), CACHE)
    return cache[kind]


def eyes_of(p, kind):
    from traits import sheet_eyes
    path = os.path.join(CACHE, f'yeux_{kind}.npy')
    if os.path.exists(path):
        return np.load(path)
    e = np.array(sheet_eyes(p))
    np.save(path, e)
    return e


def skull_of(src):
    """Crâne des planches de coiffures : la tête rasée (planche « courtes », cellule 0), dans son repère des yeux."""
    path = os.path.join(CACHE, 'crane_courtes.npy')
    if os.path.exists(path):
        return np.load(path)
    from pieces import eye_frame
    p = sheet(src, 'courtes')
    e = eyes_of(p, 'courtes')
    sc, O = eye_frame(p, p.cells()[0], e[0])
    r, _ = head_map(p, p.cells()[0], classes(p.face_colors()), lambda X: (X - O) * sc)
    np.save(path, r)
    return r


def coverage(V, F, head, dirs, near):
    """Directions où la pièce couvre le crâne (impact à moins de `near` au-dessus de la tête)."""
    tree = bvh(V, F)
    from mathutils import Vector
    flat = dirs.reshape(-1, 3)
    rr = head.reshape(-1)
    out = np.zeros(len(flat), bool)
    for i, d in enumerate(flat):
        loc = tree.ray_cast(Vector((0, 0, 0)), Vector(d), float(rr[i] + near))[0]
        out[i] = loc is not None
    return out.reshape(dirs.shape[:-1])


def hairline(cov, th, ph):
    """Lisière (degrés depuis le haut) devant (φ < 40°), sur le côté (~95°), derrière (> 155°) : bas de la zone
    couverte d'un seul tenant depuis le sommet, colonne par colonne."""
    NT, NP = cov.shape
    low = np.zeros(NP)
    for j in range(NP):
        col = cov[:, j]
        k = 0
        while k < NT and col[k]:
            k += 1
        low[j] = np.degrees(th[min(k, NT - 1)]) if k > 0 else 0.0
    a = np.degrees(np.abs(ph))
    def med(lo, hi):
        m = (a >= lo) & (a < hi)
        return float(np.median(low[m]))
    return [round(min(med(0, 40), 78), 1), round(min(med(80, 110), 112), 1), round(min(med(155, 181), 150), 1)]


def stage_hair(src, meta, only=None):
    from pieces import (fit_frame, smooth_faces, color_mask, visible, to_mean, clearance, bake, head_mesh,
                        zone_colors, groove_from_texture)
    from tetes import directions as dirs_fn
    moy = read_map(os.path.join(OUT, 'tete_moy.bin'))
    skull = skull_of(src)
    dirs, th, ph = dirs_fn()
    Hv, Hf = head_mesh(moy)
    info = meta.get('hair', {})
    for n, (kind, c) in HAIRS.items():
        if only and n not in only:
            continue
        p = sheet(src, kind)
        e = eyes_of(p, kind)
        faces = p.cells()[c]
        tc, err = fit_frame(p, faces, e[c], skull)
        fc = p.face_colors()
        V, F, _ = submesh(p.V, p.F, faces)
        Vc = tc(V)
        h, s_, v = hsv(fc[faces])
        if SHAVED.get(n) == 'all':
            # Rasé : seulement une lisière (la peinture brune sur le crâne)
            paint = smooth_faces(F, len(V), ((h < 45) & (s_ > 0.3) & (v < 0.72)).astype(float), 2) > 0.5
            pv, pf, _ = submesh(Vc, F, np.nonzero(paint)[0])
            pv = to_mean(pv, skull, moy)
            cov = coverage(pv, pf, moy, dirs, 0.08)
            info[str(n)] = {'hl': hairline(cov, th, ph), 'shaved': True, 'geo': False, 'top': round(float(moy.max()), 3)}
            log('coiffure', n, 'rasée', info[str(n)]['hl'])
            continue
        hm = smooth_faces(F, len(V), color_mask(fc[faces], 'hair').astype(float), 2) > 0.5
        cen = Vc[F].mean(1)
        if SHAVED.get(n) == 'sides':
            # Iroquois : les côtés rasés sont peints sur le crâne (au ras de la peau) ; on ne garde que la crête
            gap = np.linalg.norm(cen, axis=1) - sample_map(skull, cen)
            hm &= gap > 0.035
        # Traits du visage peints dans la couleur des cheveux (sourcils, yeux fermés…) : petites taches sur le visage
        lab = components(F[hm], len(V))
        cnt = np.bincount(lab)
        cc = np.zeros((len(cnt), 3))
        np.add.at(cc, lab, cen[hm])
        cc /= np.maximum(cnt, 1)[:, None]
        face_spot = (cnt < 0.05 * hm.sum()) & (np.abs(cc[:, 0]) < 0.75) & (cc[:, 1] > -0.95) & (cc[:, 1] < 0.4) & (cc[:, 2] > 0.2)
        idx = np.nonzero(hm)[0]
        hm[idx[face_spot[lab]]] = False
        hv, hf, used = submesh(Vc, F, np.nonzero(hm)[0])
        lum = (fc[faces][hm] @ np.array([0.3, 0.59, 0.11]))
        hv, hf = keep_big(hv, hf, min_faces=max(300, int(0.01 * len(hf))))
        vis = visible(hv, hf)
        hf = hf[vis]
        u, inv = np.unique(hf, return_inverse=True)
        hv, hf = hv[u], inv.reshape(-1, 3)
        # Crâne caché sous les cheveux : celui de la planche courte, mis à l'échelle si les cheveux le traversent
        # (planche longue : tête un peu plus petite)
        rr = np.linalg.norm(hv, axis=1)
        up = hv[:, 1] / rr > 0.2
        f = 1.0
        if kind == 'longues':
            ratio = rr[up] / sample_map(skull, hv[up])
            f = float(np.clip(np.percentile(ratio, 4) / 1.01, 0.78, 1.0))
        hv = to_mean(hv, skull * f, moy)
        hv = clearance(hv, hf, moy)
        target = 16000 if kind == 'courtes' else 24000
        dv, df = decimate(hv, hf, target)
        dv, df = keep_big(dv, df, min_faces=20)
        ao, N = bake(dv, df, [(Hv, Hf)])
        # Texture : luminance des triangles d'origine gardés (pour les sillons)
        src_v, src_f, _ = submesh(Vc, F, np.nonzero(hm)[0])
        src_v = to_mean(src_v, skull * f, moy)
        groove = groove_from_texture(dv, src_v, src_f, lum)
        col = zone_colors(len(dv), 2, ao, groove)
        write_glb(os.path.join(OUT, f'hair_{n}.glb'), [{'name': f'hair_{n}', 'position': dv, 'normal': N, 'color': col, 'index': df}])
        if SHAVED.get(n) == 'sides':
            # Lisière de la partie rasée : la peinture au ras du crâne
            paint = smooth_faces(F, len(V), ((h < 45) & (s_ > 0.3) & (v < 0.72)).astype(float), 2) > 0.5
            paint &= (np.linalg.norm(cen, axis=1) - sample_map(skull, cen)) < 0.035
            pv, pf, _ = submesh(Vc, F, np.nonzero(paint)[0])
            cov = coverage(to_mean(pv, skull, moy), pf, moy, dirs, 0.08)
        else:
            cov = coverage(dv, df, moy, dirs, 0.45)
        hl = hairline(cov, th, ph)
        info[str(n)] = {'hl': hl, 'shaved': SHAVED.get(n) == 'sides', 'geo': True,
                        'top': round(float(dv[:, 1].max()), 3), 'bottom': round(float(dv[:, 1].min()), 3)}
        log('coiffure', n, kind, c, 'ajustement', round(err, 4), 'crâne', round(f, 3), 'triangles', len(df), 'lisière', hl)
        meta['hair'] = info
        save_meta(meta)
    meta['hair'] = info
    fix_hairlines(meta)
    save_meta(meta)


def fix_hairlines(meta):
    """Coiffures très gonflées (afro…) : la lisière se mesure plus loin du crâne ; iroquois : celle du rasé."""
    from tetes import directions as dirs_fn
    sys.path.insert(0, HERE)
    moy = read_map(os.path.join(OUT, 'tete_moy.bin'))
    dirs, th, ph = dirs_fn()
    info = meta['hair']
    for k, v in info.items():
        if not v.get('geo') or v.get('shaved'):
            continue
        if min(v['hl'][0], v['hl'][1] - 30) < 40:
            V, F = read_glb_mesh(os.path.join(OUT, f'hair_{k}.glb'))
            hl = hairline(coverage(V, F, moy, dirs, 1.2), th, ph)
            v['hl'] = [max(a, b) for a, b in zip(v['hl'], hl)]
            log('lisière', k, v['hl'])
    if '9' in info and '1' in info and info['9']['hl'][0] < 1:
        info['9']['hl'] = list(info['1']['hl'])


def read_glb_mesh(path):
    """Positions et triangles du premier maillage d'un .glb écrit par glb.py."""
    import struct
    b = open(path, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    js = json.loads(b[20:20 + jl])
    blob = b[20 + jl + 8:]
    def acc(i, n):
        a = js['accessors'][i]
        v = js['bufferViews'][a['bufferView']]
        dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a['componentType']]
        return np.frombuffer(blob, dt, a['count'] * n, v.get('byteOffset', 0))
    pr = js['meshes'][0]['primitives'][0]
    V = acc(pr['attributes']['POSITION'], 3).reshape(-1, 3).astype(np.float64)
    F = acc(pr['indices'], 1).reshape(-1, 3).astype(np.int64)
    return V, F


# ------------------------------------------------------------------ Lunettes, barbes, moustaches

# Verres : (teinte, opacité). Clairs : un voile ; solaires : sombres.
LENSES = {1: ('#dfeaf2', 0.16), 2: ('#dfeaf2', 0.16), 3: ('#dfeaf2', 0.16), 4: ('#dfeaf2', 0.16), 5: ('#dfeaf2', 0.16),
          6: ('#dfeaf2', 0.16), 7: ('#2b2522', 0.86), 8: ('#2b2522', 0.86), 9: ('#5a3a3a', 0.72), 10: ('#9a9aa4', 0.5),
          11: ('#dfeaf2', 0.16), 12: ('#8ea0b8', 0.42)}
# Barbes : n° -> (cellule, partie) ; « bas » = sous la bouche seulement ; 1 et 2 : barbes de trois jours (peinture)
BEARDS = {1: (0, 'peint'), 2: (1, 'peint'), 3: (2, 'tout'), 4: (3, 'tout'), 5: (4, 'tout'), 6: (9, 'bas'), 7: (10, 'tout'), 8: (11, 'tout')}
MUSTS = {1: (5, 'tout'), 2: (6, 'tout'), 3: (7, 'tout'), 4: (8, 'tout'), 5: (9, 'haut')}


def sheet_frame(src, kind, ref, drop_nonskin=False):
    """Crâne d'une planche de têtes chauves (cellule `ref`) et yeux de ses 12 têtes."""
    from pieces import eye_frame, smooth_faces
    from traits import sheet_eyes, skin_class
    p = sheet(src, kind)
    path = os.path.join(CACHE, f'yeux_{kind}.npy')
    if os.path.exists(path):
        e = np.load(path)
    else:
        e = np.array(sheet_eyes(p, crop=False))
        np.save(path, e)
    path = os.path.join(CACHE, f'crane_{kind}.npy')
    if os.path.exists(path):
        return p, e, np.load(path)
    fs = p.cells()[ref]
    sc, O = eye_frame(p, fs, e[ref])
    fc = p.face_colors()
    drop = None
    if drop_nonskin:
        drop = ~(smooth_faces(p.F[fs], len(p.V), (skin_class(fc[fs]) | classes(fc[fs])[2]).astype(float), 2) > 0.5)
    r, _ = head_map(p, fs, classes(fc), lambda X: (X - O) * sc, drop=drop)
    np.save(path, r)
    return p, e, r


def outside(p, faces, tc, skull, min_gap):
    """Triangles de la cellule (repère canonique) nettement hors du crâne, et leurs centres."""
    V, F, _ = submesh(p.V, p.F, faces)
    Vc = tc(V)
    cen = Vc[F].mean(1)
    gap = np.linalg.norm(cen, axis=1) - sample_map(skull, cen)
    return Vc, F, cen, gap > min_gap


def finish(V, F, moy, skull, target, zone, roots=True, ao_occ=None):
    """Pièce découpée (repère de son crâne) -> tête moyenne, racines enfoncées, allégée, couleurs de sommets."""
    from pieces import to_mean, clearance, bake, zone_colors, head_mesh
    V = to_mean(V, skull, moy)
    if roots:
        V = clearance(V, F, moy, margin=0.008, root_rings=2, root_depth=0.02, near=0.05)
    dv, df = decimate(V, F, target)
    dv, df = keep_big(dv, df, min_faces=12)
    ao, N = bake(dv, df, ao_occ or [head_mesh(moy)], maxd=0.3)
    return dv, df, N, zone_colors(len(dv), zone, ao)


def stage_glasses(src, meta, only=None):
    from pieces import fit_frame, smooth_faces, head_mesh
    from traits import skin_class
    moy = read_map(os.path.join(OUT, 'tete_moy.bin'))
    p, e, skull = sheet_frame(src, 'lunettes', 0, drop_nonskin=True)
    fc = p.face_colors()
    info = meta.get('glasses', {})
    for n in range(1, 13):
        if only and n not in only:
            continue
        faces = p.cells()[n - 1]
        tc, err = fit_frame(p, faces, e[n - 1], skull)
        Vc, F, cen, out = outside(p, faces, tc, skull, 0.03)
        f2 = fc[faces]
        sk = smooth_faces(F, len(Vc), (skin_class(f2) | classes(f2)[2]).astype(float), 2) > 0.5
        # Devant, les yeux sculptés dépassent un peu du visage : verres et monture sont bien plus loin
        # (sauf la monture, de la couleur des branches, qui peut passer tout près)
        gap = np.linalg.norm(cen, axis=1) - sample_map(skull, cen)
        front = (cen[:, 2] > 0.3) & (np.abs(cen[:, 0]) < 0.85)
        m = out & ~sk & (cen[:, 1] > -1.0) & (cen[:, 2] > -0.6)
        arm = m & (np.abs(cen[:, 0]) > 0.85)
        fcol = np.median(f2[arm], axis=0) if arm.sum() > 20 else np.median(f2[m], axis=0)
        framey = smooth_faces(F, len(Vc), (np.linalg.norm(f2 - fcol, axis=1) < 0.16).astype(float), 2) > 0.5
        m &= framey | ~front | (gap > 0.1)
        gv, gf, _ = submesh(Vc, F, np.nonzero(m)[0])
        lab = components(gf, len(gv))
        cnt = np.bincount(lab)
        gv, gf = keep_big(gv, gf, min_faces=max(200, int(0.06 * cnt.max())))
        # Monture : couleur des branches (côtés) ; verres : le reste
        gcen = gv[gf].mean(1)
        tree_src = np.nonzero(m)[0]
        from scipy.spatial import cKDTree
        kd = cKDTree(cen[tree_src])
        _, idx = kd.query(gcen)
        col = f2[tree_src[idx]]
        arms = np.abs(gcen[:, 0]) > 0.85
        frame_c = np.median(col[arms], axis=0) if arms.sum() > 20 else np.median(col, axis=0)
        dist = np.linalg.norm(col - frame_c, axis=1)
        is_frame = smooth_faces(gf, len(gv), (dist < 0.16).astype(float), 3) > 0.5
        meshes = []
        for name, sel, zone in (('frame', is_frame, 6), ('lens', ~is_frame, 7)):
            if sel.sum() < 30:
                continue
            v_, f_, _ = submesh(gv, gf, np.nonzero(sel)[0])
            dv, df, N, colr = finish(v_, f_, moy, skull, 7000 if name == 'frame' else 2500, zone, roots=False)
            meshes.append({'name': f'glasses_{n}_{name}', 'position': dv, 'normal': N, 'color': colr, 'index': df})
        write_glb(os.path.join(OUT, f'glasses_{n}.glb'), meshes)
        tint, alpha = LENSES[n]
        info[str(n)] = {'frame': '#%02x%02x%02x' % tuple(int(round(c * 255)) for c in frame_c), 'tint': tint, 'alpha': alpha}
        log('lunettes', n, 'ajustement', round(err, 4), ' / '.join(f"{m_['name']} {len(m_['index'])}" for m_ in meshes))
    meta['glasses'] = info
    save_meta(meta)


def stage_beards(src, meta, only=None):
    from pieces import fit_frame, smooth_faces, color_mask
    from scipy import ndimage as ndi
    moy = read_map(os.path.join(OUT, 'tete_moy.bin'))
    p, e, skull = sheet_frame(src, 'barbes', 0)
    fc = p.face_colors()
    info = meta.get('beards', {'beard': {}, 'must': {}})
    for kind, table in (('beard', BEARDS), ('must', MUSTS)):
        for n, (c, part) in table.items():
            if only and n not in only:
                continue
            faces = p.cells()[c]
            tc, err = fit_frame(p, faces, e[c], skull)
            f2 = fc[faces]
            if part == 'peint':
                # Barbe de trois jours : points sombres sur la peau, vus de face -> masque (png) posé sur le visage
                Vc, F, cen, _ = outside(p, faces, tc, skull, 0)
                from pieces import to_mean
                Vm = to_mean(Vc, skull, moy)
                box = (-1.3, -1.3, 1.3, 1.3)
                ib, zb = raster(Vm, F, box, 512)
                ok = ib >= 0
                h, s_, v = hsv(f2)
                dot = (v < 0.55) & (s_ > 0.25) & ((h < 40) | (h > 340))
                img = np.zeros(ib.shape)
                img[ok] = dot[ib[ok]]
                ys, xs = np.mgrid[0:512, 0:512]
                py = box[3] - (ys + 0.5) / 512 * 2.6
                img *= (py < -0.3) & (zb > 0.0)
                # bouche (trait sombre allongé) retirée : grande tache
                lab, nl = ndi.label(ndi.binary_dilation(img > 0))
                for k, sl in enumerate(ndi.find_objects(lab)):
                    if sl is not None and (sl[1].stop - sl[1].start > 16 or (lab[sl] == k + 1).sum() > 150):
                        img[sl][lab[sl] == k + 1] = 0
                from PIL import Image
                Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), 'L').save(os.path.join(OUT, f'stubble_{n}.png'), optimize=True)
                info[kind][str(n)] = {'paint': True, 'box': list(box)}
                log('barbe', n, 'peinte', int(img.sum()), 'points')
                continue
            Vc, F, cen, out = outside(p, faces, tc, skull, -0.06)
            m = smooth_faces(F, len(Vc), color_mask(f2, 'hair').astype(float), 2) > 0.5
            m &= out & (cen[:, 1] < 0.05)
            # Sourcils et yeux peints de la couleur des poils : petites taches au milieu du visage
            lab = components(F[m], len(Vc))
            cnt = np.bincount(lab)
            cx = np.bincount(lab, np.abs(cen[m][:, 0])) / np.maximum(cnt, 1)
            cy = np.bincount(lab, cen[m][:, 1]) / np.maximum(cnt, 1)
            spot = (cy > -0.3) & (cx < 0.75)
            idx = np.nonzero(m)[0]
            m[idx[spot[lab]]] = False
            if part != 'tout':
                # Bouc + moustache (cellule 9) : séparés à la hauteur de la bouche
                lab = components(F[m], len(Vc))
                cnt = np.bincount(lab)
                cy = np.bincount(lab, cen[m][:, 1]) / np.maximum(cnt, 1)
                mouth_y = np.median(cen[m][:, 1])
                keep_lab = cy < mouth_y if part == 'bas' else cy >= mouth_y
                idx = np.nonzero(m)[0]
                m[idx[~keep_lab[lab]]] = False
            bv, bf, _ = submesh(Vc, F, np.nonzero(m)[0])
            bv, bf = keep_big(bv, bf, min_faces=150)
            dv, df, N, colr = finish(bv, bf, moy, skull, 12000 if kind == 'beard' else 6000, 8)
            write_glb(os.path.join(OUT, f'{kind}_{n}.glb'), [{'name': f'{kind}_{n}', 'position': dv, 'normal': N, 'color': colr, 'index': df}])
            info[kind][str(n)] = {'paint': False}
            log(kind, n, 'cellule', c, 'ajustement', round(err, 4), 'triangles', len(df))
    meta['beards'] = info
    save_meta(meta)


# ------------------------------------------------------------------ Utilitaires

def find(src, kind):
    for name, k in PLANCHES.items():
        if k == kind:
            if os.path.exists(os.path.join(src, name)):
                return name
            if os.path.isdir(os.path.join(src, name[:-4])):
                return name[:-4]
    raise FileNotFoundError(kind)


CACHE = os.path.join(ROOT, 'tools', 'meshy', '.cache')

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    src = args[0]
    steps = 'tetes,cheveux,lunettes,barbes'
    if '--etapes' in sys.argv:
        steps = sys.argv[sys.argv.index('--etapes') + 1]
    if '--cache' in sys.argv:
        CACHE = sys.argv[sys.argv.index('--cache') + 1]
    meta = load_meta()
    for st in steps.split(','):
        log('étape', st)
        only = [int(x) for x in sys.argv[sys.argv.index('--seul') + 1].split(',')] if '--seul' in sys.argv else None
        {'tetes': stage_heads, 'cheveux': lambda a, b: stage_hair(a, b, only), 'lunettes': lambda a, b: stage_glasses(a, b, only),
         'barbes': lambda a, b: stage_beards(a, b, only), 'lisieres': lambda a, b: (fix_hairlines(b), save_meta(b))}[st](src, meta)
    log('fini')
