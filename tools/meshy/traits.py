"""Repères du visage peint par Meshy (yeux, nez, bouche, sourcils), lus sur une vue de face de la cellule."""
import numpy as np
from scipy import ndimage
from planches import hsv
from raster import raster, pix_to_xy


def classes(fc):
    h, s, v = hsv(fc)
    white = (s < 0.2) & (v > 0.72)
    dark = v < 0.42
    red = (s > 0.5) & (v > 0.6) & ((h < 30) | (h > 340))
    return white, dark, red


def skin_class(fc):
    h, s, v = hsv(fc)
    return (h > 8) & (h < 40) & (s > 0.15) & (s < 0.6) & (v > 0.62)


def color_image(p, ib, k=5):
    """Couleurs de la vue (indices de triangles), filtrées (médiane) : la texture Meshy est piquetée de points blancs."""
    m = ib >= 0
    img = np.ones(ib.shape + (3,))
    img[m] = p.face_colors()[ib[m]]
    return ndimage.median_filter(img, size=(k, k, 1))


def face_box(p, faces, size=500):
    """Cadre (repère Meshy, vue de face) du visage : la plus grande tache de peau, élargie."""
    V, F = p.V, p.F
    Vc = V[np.unique(F[faces])]
    lo, hi = Vc.min(0), Vc.max(0)
    box = (lo[0] - 0.01, lo[1] - 0.01, hi[0] + 0.01, hi[1] + 0.01)
    ib, _ = raster(V, F, box, size, 0, faces)
    img = color_image(p, ib)
    sk = skin_class(img.reshape(-1, 3)).reshape(ib.shape) & (ib >= 0)
    sk = ndimage.binary_opening(sk, iterations=2)
    lab, n = ndimage.label(sk)
    k = np.argmax(ndimage.sum(sk, lab, range(1, n + 1))) + 1
    ys, xs = np.nonzero(lab == k)
    x0, y1 = pix_to_xy(xs.min(), ys.min(), box, ib.shape[1], ib.shape[0])
    x1, y0 = pix_to_xy(xs.max(), ys.max(), box, ib.shape[1], ib.shape[0])
    mx, my = (x1 - x0) * 0.12, (y1 - y0) * 0.12
    return (x0 - mx, y0 - my, x1 + mx, y1 + my)


def features(p, faces, size=700, crop=False):
    """Repères (repère Meshy) d'une tête vue de face : yeux (centre, rayon), nez, bouche, sourcils.
    crop : cadrer d'abord le visage (planches avec buste et cheveux) et chercher les yeux dans les trous de la peau."""
    V, F = p.V, p.F
    if crop:
        box = face_box(p, faces)
    else:
        Vc = V[np.unique(F[faces])]
        lo, hi = Vc.min(0), Vc.max(0)
        box = (lo[0] - 0.01, lo[1] - 0.01, hi[0] + 0.01, hi[1] + 0.01)
    ib, zb = raster(V, F, box, size, 0, faces)
    H, W = ib.shape
    fc = p.face_colors()
    white, dark, red = classes(fc)
    m = ib >= 0
    W_ = np.zeros(ib.shape, bool); D_ = np.zeros(ib.shape, bool); R_ = np.zeros(ib.shape, bool)
    W_[m] = white[ib[m]]; D_[m] = dark[ib[m]]; R_[m] = red[ib[m]]
    if crop:
        img = color_image(p, ib)
        w2, d2, r2 = classes(img.reshape(-1, 3))
        W_, D_, R_ = (w2.reshape(ib.shape) & m), (d2.reshape(ib.shape) & m), (r2.reshape(ib.shape) & m)
    eyes = []
    if crop:
        # Yeux : les deux plus grands trous ronds de la peau du visage (blanc + iris), dans sa moitié haute
        S_ = (skin_class(img.reshape(-1, 3)).reshape(ib.shape) | R_) & m
        S_ = ndimage.binary_closing(S_, iterations=1)
        holes = ndimage.binary_fill_holes(S_) & ~S_ & (W_ | D_)
        holes = ndimage.binary_opening(ndimage.binary_closing(holes, iterations=2), iterations=1)
        # ou : l'anneau blanc autour de l'iris, refermé puis rempli
        ring = ndimage.binary_fill_holes(ndimage.binary_closing(ndimage.binary_opening(W_), iterations=6))
        cand = []
        for mask in (holes, ring):
            lab, n = ndimage.label(mask)
            for k in range(1, n + 1):
                ys, xs = np.nonzero(lab == k)
                if len(xs) < 200:
                    continue
                w, h = xs.max() - xs.min() + 1, ys.max() - ys.min() + 1
                fill = len(xs) / (w * h)
                if 0.6 < w / h < 1.6 and fill > 0.55 and ys.mean() < H * 0.75:
                    cand.append((xs.min(), xs.max(), ys.min(), ys.max(), len(xs)))
        cand.sort(key=lambda e: -e[4])
        # deux trous de taille voisine, à la même hauteur
        for i in range(len(cand)):
            for j in range(i + 1, len(cand)):
                a, b = cand[i], cand[j]
                if abs((a[2] + a[3]) - (b[2] + b[3])) / 2 < (a[3] - a[2]) * 0.4 and min(a[4], b[4]) / max(a[4], b[4]) > 0.6:
                    eyes = [a, b]
                    break
            if eyes:
                break
    else:
        # Yeux : grandes taches blanches (le blanc de l'œil entoure l'iris) dans la moitié haute du visage
        wm = ndimage.binary_closing(W_, iterations=3)
        lab, n = ndimage.label(wm)
        sizes = ndimage.sum(wm, lab, range(1, n + 1))
        order = np.argsort(sizes)[::-1]
        for k in order[:6]:
            ys, xs = np.nonzero(lab == k + 1)
            if len(xs) < 30:
                continue
            eyes.append((xs.min(), xs.max(), ys.min(), ys.max(), len(xs)))
            if len(eyes) == 2:
                break
    out = {}
    if len(eyes) == 2:
        eyes.sort(key=lambda e: e[0])
        res = []
        for (x0, x1, y0, y1, _) in eyes:
            # Œil = blanc + iris sombre dans son cadre
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            ex, ey = pix_to_xy(np.array(cx), np.array(cy), box, W, H)
            r = max(x1 - x0, y1 - y0) / 2 / W * (box[2] - box[0])
            zz = zb[int(cy), int(cx)]
            res.append((float(ex), float(ey), float(zz), float(r)))
        out['eyes'] = res
    # Nez : la tache rouge la plus centrale (les joues sont sur les côtés)
    lab, n = ndimage.label(R_)
    best = None
    if 'eyes' in out:
        mid_x = (out['eyes'][0][0] + out['eyes'][1][0]) / 2
    for k in range(1, n + 1):
        ys, xs = np.nonzero(lab == k)
        if len(xs) < 15:
            continue
        x, y = pix_to_xy(xs.mean(), ys.mean(), box, W, H)
        d = abs(x - mid_x) if 'eyes' in out else 0
        if best is None or d < best[0]:
            best = (d, float(x), float(y), float(zb[int(ys.mean()), int(xs.mean())]), xs.min(), xs.max(), ys.min(), ys.max())
    if best:
        out['nose'] = best[1:4]
        out['nose_size'] = ((best[5] - best[4]) / W * (box[2] - box[0]), (best[7] - best[6]) / H * (box[3] - box[1]))
    # Bouche : traits sombres sous le nez, au centre
    if 'nose' in out:
        ny = out['nose'][1]
        ys, xs = np.nonzero(D_)
        xx, yy = pix_to_xy(xs, ys, box, W, H)
        sel = (yy < ny - 0.005) & (np.abs(xx - out['nose'][0]) < 0.05)
        if sel.any():
            out['mouth'] = (float(np.median(xx[sel])), float(yy[sel].mean()), float(xx[sel].min()), float(xx[sel].max()))
    # Sourcils : traits sombres au-dessus des yeux
    if 'eyes' in out:
        ys, xs = np.nonzero(D_)
        xx, yy = pix_to_xy(xs, ys, box, W, H)
        brows = []
        for (ex, ey, _, r) in out['eyes']:
            sel = (yy > ey + r * 0.9) & (yy < ey + r * 3) & (np.abs(xx - ex) < r * 1.6)
            if sel.any():
                brows.append((float(xx[sel].mean()), float(yy[sel].mean())))
        out['brows'] = brows
    out['box'] = box
    return out, ib, zb


def sheet_eyes(p, size=600, crop=True):
    """Yeux des 12 têtes d'une planche (repère Meshy). Là où la détection échoue ou détonne, les yeux sont retrouvés
    par corrélation de l'image du visage avec une tête bien détectée de la même planche (même visage peint)."""
    res = []
    for c in range(12):
        f, _, _ = features(p, p.cells()[c], crop=crop)
        res.append(f.get('eyes'))
    sp = np.array([e[1][0] - e[0][0] if e else np.nan for e in res])
    rr = np.array([(e[0][3] + e[1][3]) / 2 if e else np.nan for e in res])
    med = np.nanmedian(sp)
    good = [c for c in range(12) if res[c] and abs(sp[c] - med) < 0.04 * med and abs(res[c][0][3] - res[c][1][3]) < 0.25 * rr[c]
            and abs(res[c][0][1] - res[c][1][1]) < 0.2 * rr[c]]
    if not good:
        raise RuntimeError('aucune tête de référence pour les yeux')
    # Référence : la détection la plus proche de la médiane
    ref = min(good, key=lambda c: abs(sp[c] - med))
    (ax, ay, _, ar), (bx, by, _, br) = res[ref]
    r = (ar + br) / 2
    pad = r * 1.6
    tb = (ax - pad, min(ay, by) - pad, bx + pad, max(ay, by) + pad)
    px = (tb[2] - tb[0]) / 200  # taille d'un pixel
    def view(c, box):
        ib, zb = raster(p.V, p.F, box, int(round((box[2] - box[0]) / px)), 0, p.cells()[c])
        g = color_image(p, ib, 3).mean(-1)
        g[ib < 0] = 1
        return g, zb
    T, _ = view(ref, tb)
    T = (T - T.mean()) / (T.std() + 1e-9)
    out = []
    for c in range(12):
        if c in good:
            out.append(res[c])
            continue
        # Recherche autour de la même place dans la cellule (décalage de grille : centre des cellules)
        cr = p.V[np.unique(p.F[p.cells()[ref]])].mean(0)
        cc = p.V[np.unique(p.F[p.cells()[c]])].mean(0)
        dx, dy = cc[0] - cr[0], cc[1] - cr[1]
        m = r * 3
        sb = (tb[0] + dx - m, tb[1] + dy - m, tb[2] + dx + m, tb[3] + dy + m)
        I, zb = view(c, sb)
        th, tw = T.shape
        best = (-9, 0, 0)
        from numpy.lib.stride_tricks import sliding_window_view
        win = sliding_window_view(I, (th, tw))[::2, ::2]
        mu = win.mean((-1, -2)); sd = win.std((-1, -2)) + 1e-9
        ncc = ((win - mu[..., None, None]) * T).mean((-1, -2)) / sd
        iy, ix = np.unravel_index(np.argmax(ncc), ncc.shape)
        iy, ix = iy * 2, ix * 2
        ox = sb[0] + ix * px - tb[0]
        oy = (sb[3] - iy * px) - tb[3]
        eyes = []
        for (ex, ey, _, er) in res[ref]:
            x, y = ex + ox, ey + oy
            jx = int((x - sb[0]) / px); jy = int((sb[3] - y) / px)
            eyes.append((float(x), float(y), float(zb[min(max(jy, 0), zb.shape[0] - 1), min(max(jx, 0), zb.shape[1] - 1)]), float(er)))
        out.append(eyes)
    return out
