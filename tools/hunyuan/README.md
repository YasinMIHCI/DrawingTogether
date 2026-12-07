# Modèles Hunyuan 3D → Bouille v2

Les coiffures (`public/models/hair-v2/hair_2.glb` à `hair_23.glb`) et le corps de `public/models/bouille-v2.glb`
(torse, bras, jambes) viennent de modèles faits avec [Hunyuan 3D](https://3d.hunyuan.tencent.com/) (qualité haute,
export OBJ gratuit). La tête, les oreilles et le nez restent ceux de `tools/blender/build_bouille_v2.py` :
le visage est dessiné par le site.

## Les exports utilisés (à la racine du dépôt)

| Fichier | Contenu |
|---|---|
| `20261208025355_ddb81c04.zip` | Planche A : coiffures 1 à 12 (rasé … carré avec raie) |
| `20261208023610_e72d5a97.zip` | Planche B : coiffures 13 à 23, puis « courts ondulés » (inutilisée pour l'instant) |
| `20261208014450_6c91cecb.zip` | La Bouille entière (haut jaune, pantalon bleu, chaussures) : le corps |

Une planche est une grille de 4 × 3 têtes, lue de gauche à droite puis de haut en bas, dans l'ordre des coiffures
de l'app (voir `docs/bouille-refs/README.md`). Chaque zip contient un `.obj` (2 millions de triangles) et ses textures.

## Relancer

Il faut un Python 3.13 avec Blender en module :

```bash
python -m pip install bpy==5.3.0 numpy scipy pillow
```

```bash
mkdir -p travail
python tools/hunyuan/importer.py 20261208025355_ddb81c04.zip travail/planche_a.npz
python tools/hunyuan/importer.py 20261208023610_e72d5a97.zip travail/planche_b.npz
python tools/hunyuan/importer.py 20261208014450_6c91cecb.zip travail/bouille.npz
python tools/hunyuan/coiffures.py --planche travail/planche_a.npz:1 --planche travail/planche_b.npz:13:1.6 --styles 2-23
python tools/hunyuan/corps.py travail/bouille.npz
```

(`travail/` n'est pas à versionner.) Compter environ 1 minute par import, 30 secondes par coiffure, 2 minutes pour le corps.
`--styles 4,9` ne refait que ces coiffures ; `coiffures.py` peut tourner en plusieurs fois.

Les scripts écrivent directement :
- `public/models/hair-v2/hair_<n>.glb` (environ 25 000 triangles chacun) ;
- `public/models/bouille-v2.glb` (seules les pièces du corps changent) ;
- `src/bouille/bouille-v2.json` : lisières des coiffures (`hairlines`), haut du bouclé court (`top`), sol (`ground`), pivots des bras et des jambes.

## Ce que font les scripts

- `importer.py` : soude les sommets en double le long des coutures de la texture (sinon le maillage allégé s'ouvre en fentes),
  allège à 400 000 triangles, relève la couleur de la texture sous chaque triangle.
- `coiffures.py` : pour chaque tête de la planche, garde les triangles « cheveux » (couleur), pose le visage sur la tête v2
  (recalage échelle + position), écarte les cheveux du crâne, ferme la coque, calcule l'occlusion et la lisière.
  Planche B : Hunyuan a aplati les têtes d'avant en arrière, d'où l'étirement `:1.6` (réglé sur la profondeur des oreilles).
- `corps.py` : pose le visage sur la tête v2, descend le corps pour que le col arrive au cou, sépare les bras (distance à l'os
  du bras) et les jambes (coupe sous l'entrejambe), bouche chaque coupe par un dôme et colore par zone.
- `commun.py` : outils partagés (couleurs, soudure, voisinage, recalage, occlusion, export).

## Nouvelle planche

Garder le même cadrage que les planches actuelles : têtes de face, même fond, cheveux brun foncé, peau claire
(les classes se font à la couleur). Une coiffure plus longue que la case peut déborder sur la voisine : laisser de la marge.
