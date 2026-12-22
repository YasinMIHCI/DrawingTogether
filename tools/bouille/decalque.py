"""Étape 2 du dessin 2D des Bouilles : vectorise les passes de rendus.cjs → src/bouille/decalque.json

    python -m pip install numpy scipy pillow potracer
    python tools/bouille/decalque.py <dossier de rendus.cjs>

Pour chaque coiffure, barbe et moustache : `b` masse de derrière, `f` masse de devant, `s` ombres, `l` traits (sillons
et recouvrements de mèches), `g` reflets. Tracés dans le repère du dessin 2D (x = 100 + 62·X, y = 100 − 62·Y), en
quarts d'unité, sur la forme de tête n° 0 : hair2d.ts les ajuste aux autres formes. `heads` : contour de chaque
tête vu de face (rayon tous les 5°).
"""
import json, os, re, sys
import numpy as np
from multiprocessing import Pool
from PIL import Image
from scipy import ndimage as ndi
import potrace

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'bouille', 'decalque.json')
S, HALF, CY, K = 1600, 1.95, -0.25, 62


def img(n):
    return np.asarray(Image.open(f'{SRC}/{n}.png').convert('RGBA')).astype(float)


def depth(n):
    a = img(n)
    return np.where(a[..., 3] > 128, (a[..., 0] + a[..., 1] / 255) / 255 * 4 - 2, np.nan)


def clean(m, blur=2.0, small=500):
    """Bords lissés, miettes et petits trous retirés"""
    m = ndi.gaussian_filter(m.astype(float), blur) > .5
    for inv in (False, True):
        lab, n = ndi.label(m != inv)
        if n:
            size = ndi.sum(np.ones_like(lab), lab, range(1, n + 1))
            bad = np.isin(lab, 1 + np.where(size < small)[0])
            m = m ^ bad
    return m


def trace(m, tol=1.6, turd=60):
    """Tracé en écarts entiers successifs (quarts d'unité) : « x y » de départ puis, par courbe de Bézier, 6 écarts.
    Les contours sont séparés par « ; » (hair2d.ts les relit)."""
    if not m.any():
        return ''

    def q(p):
        x = (p.x / S * 2 - 1) * HALF
        y = CY + (1 - p.y / S * 2) * HALF
        return np.array([round((100 + K * x) * 4), round((100 - K * y) * 4)])
    out = []
    for c in potrace.Bitmap(~m).trace(turdsize=turd, alphamax=1.15, opttolerance=tol):
        cur = q(c.start_point)
        n = [*cur]
        for s in c.segments:
            e = q(s.end_point)
            # Un coin devient deux segments droits, écrits comme des courbes plates
            for tri in ([(cur, q(s.c), q(s.c)), (q(s.c), e, e)] if s.is_corner else [(q(s.c1), q(s.c2), e)]):
                for p in tri:
                    n += [*(p - cur)]
                cur = tri[2]
        out.append(' '.join(map(str, n)).replace(' -', '-'))
    return ';'.join(out)


def one(name):
    a, z = img(name), depth('z-' + name)
    cat = name.split('-')[0]
    full = a[..., 3] > 128
    k, groove, gloss = a[..., 0] / 255, a[..., 1] / 255, a[..., 2] / 255
    head, bodyz = depth('z-tete'), depth('z-corps')
    lim = np.fmax(head, bodyz)
    lim = np.where(np.isnan(lim), -0.34 if cat == 'hair' else -9, lim)
    front = clean(full & (np.nan_to_num(z, nan=-9) > lim), 2.4, 900 if cat == 'hair' else 260)
    out = {'f': trace(front, 2.2)}
    if cat == 'hair':
        back = clean(full, 2.4, 2500)
        back = ndi.binary_fill_holes(back)
        if (back & ~ndi.binary_dilation(front, iterations=9)).sum() > 1500:
            out['b'] = trace(back, 2.5)
    inner = ndi.binary_erosion(front, iterations=3)
    # Ombres : la partie sombre du rendu en deux tons
    shade = clean(front & (k < .42), 4.0, 900)
    out['s'] = trace(shade, 3.0)
    # Traits : sillons de la sculpture et marches de profondeur (une mèche passe devant une autre)
    zf = np.where(full, np.nan_to_num(z, nan=-9), -9)
    near = ndi.grey_dilation(zf, size=(5, 5))
    step = (near - zf > .075) & (zf > -8)
    lines = clean(inner & ((groove > .5) | step), 1.5, 220)
    out['l'] = trace(lines, 2.5, 40)
    hi = clean(inner & (gloss > .55) & ~ndi.binary_dilation(lines, iterations=4), 4.0, 700)
    out['g'] = trace(hi, 3.0)
    out = {q: v for q, v in out.items() if v}
    if cat == 'hair':
        # Cadrage : demi-largeur et haut de la coiffure (unités du dessin)
        ys, xs = np.where(full)
        out['w'] = round(max(abs(xs.min() / S * 2 - 1), abs(xs.max() / S * 2 - 1)) * HALF * K)
        out['t'] = round(100 - K * (CY + (1 - ys.min() / S * 2) * HALF))
    return name, out


if __name__ == '__main__':
    names = sorted(f[:-4] for f in os.listdir(SRC) if re.match(r'(hair|beard|must)-\d+\.png', f))
    with Pool() as pool:
        res = pool.map(one, names, chunksize=1)
    data = {'hair': {}, 'beard': {}, 'must': {}}
    for n, d in res:
        cat, i = n.split('-')
        data[cat][i] = d
    heads = np.array(json.load(open(f'{SRC}/tetes.json')))
    # Contour lissé et rendu symétrique (72 rayons, 0° vers la droite, sens direct)
    heads = (heads + heads[:, (36 - np.arange(72)) % 72]) / 2
    # Menton : le pôle de la carte 3D fait une pointe qui n'existe pas sur la sculpture → lissage plus large en bas
    a = np.abs(np.arange(72) - 54) / 9
    w = np.clip(1.6 - a, 0, 1)
    soft = ndi.gaussian_filter1d(heads, 2.6, axis=1, mode='wrap')
    heads = ndi.gaussian_filter1d(heads, 1.0, axis=1, mode='wrap') * (1 - w) + soft * w
    data['heads'] = [[round(v * K * 4) for v in h] for h in heads.tolist()]
    json.dump(data, open(OUT, 'w'), separators=(',', ':'))
    for c in ('hair', 'beard', 'must'):
        print(c, {i: {q: len(str(v)) for q, v in d.items()} for i, d in sorted(data[c].items(), key=lambda t: int(t[0]))})
    print(os.path.getsize(OUT) // 1024, 'Ko')
