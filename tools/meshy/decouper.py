"""Découpe les planches de docs/bouille-refs en images de coiffures sur fond blanc (1024 x 1024) pour Meshy."""
from PIL import Image
import numpy as np, os
from scipy import ndimage
import sys
# Usage : python tools/meshy/decouper.py <dossier de sortie>  (depuis la racine du projet ; demande numpy, pillow, scipy)
OUT = sys.argv[1] if len(sys.argv) > 1 else 'meshy-images'
NAMES=['rase','bol','meche-cote','raie-cote','herisse','plaque-arriere','rideau','frange-droite','iroquois','boucle-court','bol-carre','carre-raie',
       'mi-longs-rideau','longs-raie','longs-frange','longs-cote','chignon','deux-chignons','couettes','queue-de-cheval','afro','longs-boucles','carre-rideau']
os.makedirs(f'{OUT}/coiffures', exist_ok=True); os.makedirs(f'{OUT}/variantes', exist_ok=True)

def cells(path, cols=4, rows=3):
    im = np.array(Image.open(path).convert('RGB')).astype(int)
    h, w, _ = im.shape
    cw, ch = w // cols, h // rows
    bg = im[3, 3]
    for r in range(rows):
        for c in range(cols):
            yield r * cols + c, im[r*ch:(r+1)*ch, c*cw:(c+1)*cw], bg

def export(cell, bg, dst, bottom=None):
    if bottom is not None: cell = cell[:bottom]
    d = np.abs(cell - bg).sum(axis=2) > 40
    # Ne garder que le personnage : la plus grosse tache (et ce qui y est presque collé), pas les morceaux des cases voisines
    lab, n = ndimage.label(ndimage.binary_dilation(d, iterations=2))
    if not n: return
    sizes = ndimage.sum(d, lab, range(1, n + 1))
    keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= sizes.max() * 0.2]) & d
    keep = ndimage.binary_fill_holes(ndimage.binary_dilation(keep, iterations=2))
    ys, xs = np.where(keep)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    crop = cell[y0:y1, x0:x1].copy()
    k = keep[y0:y1, x0:x1]
    near = np.abs(crop - bg).sum(axis=2) < 30
    crop[near | ~k] = 255
    gray = (crop.max(axis=2) - crop.min(axis=2)) < 14
    soft = gray & (crop.max(axis=2) >= 205) & ~near
    crop[soft] = np.clip(crop[soft] + (255 - crop[soft]) * 0.6, 0, 255)
    img = Image.fromarray(crop.astype('uint8'))
    h, w = crop.shape[:2]
    S = int(max(h, w) * 1.18)
    canvas = Image.new('RGB', (S, S), (255, 255, 255))
    canvas.paste(img, ((S - w) // 2, (S - h) // 2))
    canvas.resize((1024, 1024), Image.LANCZOS).save(dst)

R='docs/bouille-refs'
for i, cell, bg in cells(f'{R}/03-coiffures-courtes-a.webp'):
    n = i + 1; export(cell, bg, f'{OUT}/coiffures/coiffure-{n:02d}-{NAMES[n-1]}.png', bottom=192 if n == 12 else None)
for i, cell, bg in cells(f'{R}/05-coiffures-longues.webp'):
    n = i + 13
    if n <= 23: export(cell, bg, f'{OUT}/coiffures/coiffure-{n:02d}-{NAMES[n-1]}.png')
for i, cell, bg in cells(f'{R}/04-coiffures-courtes-b.webp'):
    n = i + 1; export(cell, bg, f'{OUT}/variantes/coiffure-{n:02d}-{NAMES[n-1]}-variante.png', bottom=192 if n == 12 else None)
for i, cell, bg in cells(f'{R}/06-coiffures-longues-chatgpt.webp'):
    n = i + 13
    if n <= 23: export(cell, bg, f'{OUT}/variantes/coiffure-{n:02d}-{NAMES[n-1]}-chatgpt.png')
