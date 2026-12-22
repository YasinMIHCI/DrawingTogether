"""Corps de la Bouille (pull, mains, jean, baskets) → public/models/bouille3/corps.glb

    python -m pip install numpy scikit-image
    python tools/bouille/corps.py

Sculpté par formules (champs de distance) : chaque matière est un volume à part, donc les limites entre peau,
tissu et semelle sont nettes. Repère du site : y vers le haut, la Bouille regarde vers +z, unité = demi-largeur du
crâne, centre de la tête en (0, 0, 0), sol à y = −2,58. Pièces : torso, arm_L, arm_R, leg_L, leg_R (v2.ts les anime
en bloc autour des épaules et des hanches). Couleurs de sommets : rouge = zone, vert = occlusion, bleu = coutures.
"""
import os, sys
import numpy as np
from skimage.measure import marching_cubes

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'meshy'))
from glb import write_glb  # noqa: E402

OUT = os.path.join(HERE, '..', '..', 'public', 'models', 'bouille3', 'corps.glb')
SKIN, SHIRT, PANTS, SHOE, WHITE = 0, 3, 4, 5, 7
ZC = 0.10  # le corps est un peu en avant de l'axe, sous le milieu du crâne


# ---------- Champs de distance (P : (..., 3)) ----------
def v(*a):
    return np.array(a, float)


def ell(P, c, r):
    q = (P - v(*c)) / v(*r)
    k0 = np.linalg.norm(q, axis=-1)
    k1 = np.linalg.norm(q / v(*r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def cone(P, a, b, ra, rb):
    """Capsule dont le rayon passe de ra à rb"""
    a, b = v(*a), v(*b)
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def rbox(P, c, h, r):
    q = np.abs(P - v(*c)) - (v(*h) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(axis=-1), 0) - r


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def ring(P, c, rx, rz, tube, tilt=0.0, flat=1.0):
    """Tore elliptique horizontal ; tilt : penche vers l'avant ; flat > 1 : bande plus haute qu'épaisse"""
    q = P - v(*c)
    y = q[..., 1] + tilt * q[..., 2]
    rho = np.hypot(q[..., 0] / rx, q[..., 2] / rz)
    s = (rx + rz) / 2
    return np.hypot((rho - 1) * s, y / flat) - tube


def profile(P, ys, rx, rz, zc, n=2.3):
    """Volume à section en super-ellipse dont les rayons suivent la hauteur"""
    y = P[..., 1]
    o = np.argsort(ys)
    ys, rx, rz, zc = (np.asarray(a, float)[o] for a in (ys, rx, rz, zc))
    from scipy.interpolate import PchipInterpolator as Pc
    yc = np.clip(y, ys[0], ys[-1])
    ax, az, c = Pc(ys, rx)(yc), Pc(ys, rz)(yc), Pc(ys, zc)(yc)
    rho = (np.abs(P[..., 0] / ax) ** n + np.abs((P[..., 2] - c) / az) ** n) ** (1 / n)
    side = (rho - 1) * np.minimum(ax, az) * 0.9
    return smax(side, np.maximum(ys[0] - y, y - ys[-1]), 0.05)


# ---------- Volumes ----------
def shirt_body(P):
    d = profile(P, [-0.90, -0.97, -1.05, -1.16, -1.32, -1.55, -1.80, -1.99],
                [0.17, 0.27, 0.35, 0.385, 0.385, 0.405, 0.43, 0.425],
                [0.15, 0.20, 0.245, 0.27, 0.29, 0.31, 0.325, 0.315],
                [ZC, ZC, ZC, ZC + .005, ZC + .015, ZC + .03, ZC + .035, ZC + .025])
    # Bord-côte du bas : le tissu se resserre au-dessus
    return smin(d, ring(P, (0, -1.965, ZC + .025), .405, .295, .034, flat=1.5), 0.02)


def collar(P):
    return ring(P, (0, -0.925, ZC + .005), .205, .185, .042, tilt=-0.18, flat=1.15)


def neck(P):
    return cone(P, (0, -0.70, ZC - .04), (0, -1.05, ZC), .155, .165)


def hips(P):
    d = ell(P, (0, -1.98, ZC + .01), (.40, .20, .285))
    return smax(d, P[..., 1] + 1.86, .03)


SH = v(.33, -1.10, .13)   # épaule
WR = v(.655, -1.70, .16)  # poignet
AX = (WR - SH) / np.linalg.norm(WR - SH)


def sleeve(P):
    d = cone(P, SH, WR - AX * .05, .152, .150)
    # Tissu qui se casse au coude : deux plis à peine marqués
    t = (P - SH) @ AX
    d = d + .008 * np.exp(-((t - .37) / .03) ** 2) * (P[..., 0] < .56) + .006 * np.exp(-((t - .46) / .025) ** 2)
    return smax(d, t - (np.linalg.norm(WR - SH) - .045), .03)


def cuff(P):
    q = P - (WR - AX * .055)
    t = q @ AX
    r = np.linalg.norm(q - t[..., None] * AX, axis=-1)
    return np.hypot(np.maximum(np.abs(t) - .03, 0), np.maximum(r - .112, 0)) - .034


HA = v(.735, -1.845, .175)  # paume
SIDE = np.cross(AX, v(0, 0, 1)); SIDE /= np.linalg.norm(SIDE)


def hand(P):
    # Repère de la main : AX vers les doigts, avant (+z) = côté du pouce
    q = P - HA
    a, z, s = q @ AX, q[..., 2], q @ SIDE
    L = np.stack([s, a, z], -1)
    d = ell(L, (0, -.025, 0), (.100, .125, .118))
    d = smin(d, cone(P, WR - AX * .10, HA, .082, .085), .05)
    for i, (zz, ln) in enumerate([(.068, .062), (.023, .080), (-.024, .076), (-.068, .052)]):
        d = smin(d, cone(L, (.004, .04, zz), (-.040, .04 + ln, zz * .9), .052, .047), .012)
    # Pouce vers l'avant
    return smin(d, cone(L, (-.02, -.06, .085), (-.050, .035, .142), .046, .042), .022)


HX = .218


def trouser(P):
    d = cone(P, (HX - .015, -1.93, ZC + .01), (HX, -2.36, ZC - .01), .188, .176)
    t = P[..., 1]
    d = d + .008 * np.exp(-((t + 2.16) / .022) ** 2) + .006 * np.exp(-((t + 2.24) / .02) ** 2)
    return smax(d, -2.415 - t, .03)


def roll(P):
    """Revers du jean"""
    return ring(P, (HX, -2.385, ZC - .01), .160, .160, .034, flat=1.5)


def shoe_plan(P, grow=0.0):
    """Forme vue du dessus : talon rond, bout large et rond"""
    q = P * v(1, 0, 1)
    return smin(cone(q, (HX + .01, 0, -.005), (HX + .02, 0, .16), .150 + grow, .160 + grow),
                cone(q, (HX + .015, 0, .16), (HX + .03, 0, .33), .160 + grow, .172 + grow), .05)


def sole(P):
    return smax(shoe_plan(P, .012), np.abs(P[..., 1] + 2.546) - .034, .022)


def upper(P):
    y = P[..., 1]
    z = P[..., 2]
    # Dessus : haut à la cheville, plus bas vers le bout
    top = -2.335 - .095 * np.clip((z - .08) / .30, 0, 1) ** 1.2
    d = smax(shoe_plan(P, -.008), y - top, .10)
    return smax(d, -2.55 - y, .01)


def toe(P):
    d = smax(upper(P) - .010, (.405 - P[..., 2]) + .25 * (P[..., 1] + 2.5), .012)
    return smax(d, P[..., 1] + 2.455, .012)


def laces(P):
    d = None
    for i in range(3):
        z = .205 + i * .058
        y = -2.330 - .095 * np.clip((z - .08) / .30, 0, 1) ** 1.2 + .000
        e = cone(P, (HX + .02 - .062, y - .012, z), (HX + .02 + .062, y - .012, z + .004), .0155, .0155)
        d = e if d is None else np.minimum(d, e)
    return d


def mirror(f):
    return lambda P: f(P * v(-1, 1, 1))


def head(P):
    return ell(P, (0, -.08, .12), (.95, 1.06, .92))


# ---------- Maillage ----------
def mesh(f, lo, hi, h):
    lo, hi = v(*lo) - 2 * h, v(*hi) + 2 * h
    n = np.ceil((hi - lo) / h).astype(int) + 1
    g = np.stack(np.meshgrid(*[lo[i] + h * np.arange(n[i]) for i in range(3)], indexing='ij'), -1)
    V, F, _, _ = marching_cubes(f(g), 0.0, spacing=(h, h, h))
    V = V + lo
    # Resserre les sommets sur la surface
    for _ in range(3):
        d = f(V)
        V = V - grad(f, V) * d[:, None] * .9
    N = grad(f, V)
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    if (np.einsum('ij,ij->i', fn, N[F].mean(1)) < 0).mean() > .5:
        F = F[:, ::-1]
    area = np.linalg.norm(fn, axis=1)
    return V, F[area > 1e-9], N


def grad(f, V, e=.004):
    g = np.stack([f(V + d) - f(V - d) for d in np.eye(3) * e], -1)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


def occlusion(V, N, scene):
    ao = np.zeros(len(V))
    for d, w in ((.03, .30), (.07, .30), (.14, .24), (.26, .16)):
        P = V + N * d
        s = np.min([f(P) for f in scene], axis=0)
        ao += w * np.clip((d - s) / d, 0, 1)
    return np.clip(1 - ao * .95, 0.05, 1)


def build(name, layers, scene):
    """layers : (volume, zone, bas, haut, pas, volumes qui le recouvrent, couture)"""
    Vs, Fs, Ns, Cs, off = [], [], [], [], 0
    for f, zone, lo, hi, h, cover, seam in layers:
        V, F, N = mesh(f, lo, hi, h)
        # Triangles enfouis sous une autre matière : retirés
        if cover:
            deep = np.min([c(V) for c in cover], axis=0) < -h * 1.6
            F = F[~deep[F].all(1)]
            used = np.unique(F)
            remap = np.full(len(V), -1)
            remap[used] = np.arange(len(used))
            V, N, F = V[used], N[used], remap[F]
        c = np.ones((len(V), 4))
        c[:, 0] = (zone + .5) / 8
        c[:, 1] = occlusion(V, N, scene)
        if seam:
            c[:, 2] = 1 - seam(V)
        Vs.append(V); Fs.append(F + off); Ns.append(N); Cs.append(c)
        off += len(V)
    print(f'{name}: {off} sommets, {sum(map(len, Fs))} triangles')
    return dict(name=name, position=np.vstack(Vs), normal=np.vstack(Ns), color=np.vstack(Cs), index=np.vstack(Fs))


def line(dist, w):
    return np.clip(1.6 - np.abs(dist) / w, 0, 1)


def main():
    torso_scene = [shirt_body, collar, neck, hips, trouser, mirror(trouser), head]
    arm_scene = [sleeve, cuff, hand]
    leg_scene = [trouser, roll, upper, sole]
    parts = [build('torso', [
        (neck, SKIN, (-.18, -1.1, -.15), (.18, -.6, .3), .035, [shirt_body, head], None),
        (collar, SHIRT, (-.27, -1.02, -.16), (.27, -.82, .36), .021, None, None),
        (shirt_body, SHIRT, (-.48, -2.04, -.3), (.48, -.86, .52), .036, None,
         # Bord-côte du bas et raccord du col
         lambda V: np.maximum(line(V[:, 1] + 1.902, .012) * .8, 0)),
        (hips, PANTS, (-.42, -2.2, -.22), (.42, -1.84, .42), .03, [shirt_body], None),
    ], torso_scene)]
    for sfx, m in (('R', lambda f: f), ('L', mirror)):
        def box(lo, hi):
            return ((lo[0], *lo[1:]), (hi[0], *hi[1:])) if sfx == 'R' else ((-hi[0], *lo[1:]), (-lo[0], *hi[1:]))
        sc = [m(f) for f in arm_scene]
        parts.append(build('arm_' + sfx, [
            (m(sleeve), SHIRT, *box((.14, -1.76, -.06), (.84, -.92, .34)), .033, None, None),
            (m(cuff), SHIRT, *box((.44, -1.84, 0), (.84, -1.5, .33)), .021, None, None),
            (m(hand), SKIN, *box((.52, -2.06, 0), (.92, -1.56, .38)), .0175, [m(sleeve), m(cuff)], None),
        ], sc))
        sl = [m(f) for f in leg_scene]
        parts.append(build('leg_' + sfx, [
            (m(trouser), PANTS, *box((0, -2.44, -.12), (.44, -1.72, .32)), .035, None,
             lambda V: line(np.abs(np.abs(V[:, 0]) - HX - .172) + 9 * (V[:, 2] > ZC + .06) + 9 * (V[:, 2] < ZC - .08), .010) * 0),
            (m(roll), PANTS, *box((0, -2.47, -.14), (.44, -2.3, .32)), .021, None, None),
            (m(upper), SHOE, *box((.02, -2.6, -.2), (.44, -2.3, .54)), .026, [m(trouser), m(sole), m(toe)], None),
            (m(toe), WHITE, *box((.02, -2.6, .3), (.46, -2.35, .55)), .024, [m(sole)], None),
            (m(sole), WHITE, *box((.02, -2.62, -.2), (.46, -2.46, .56)), .022, None, None),
            (m(laces), WHITE, *box((.12, -2.5, .1), (.36, -2.3, .32)), .013, None, None),
        ], sl))
    write_glb(OUT, parts, quantize=True)
    print(os.path.getsize(OUT) // 1024, 'Ko')


main()
