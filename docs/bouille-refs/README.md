# Références visuelles des Bouilles

Images de concept générées avec Higgsfield (modèle Nano Banana Pro, plan gratuit : d'où le filigrane).
Ce sont des **références à reproduire en 3D**, pas des images à mettre dans l'app.

| Fichier | Rôle |
|---|---|
| `01-planche-boucles-REFERENCE.webp` | **Référence retenue** : rendu, matière, cheveux en grosses masses arrondies, visage, proportions. |
| `02-planche-meches.webp` | Secondaire : netteté du contour et des yeux. |
| `03-coiffures-courtes-a.webp`, `04-coiffures-courtes-b.webp` | Coiffures courtes (planche A), deux variantes. Ordre de lecture = coiffures de l'app : rasé, bol, mèche sur le côté, raie sur le côté, hérissé, plaqué en arrière, rideau, frange droite, iroquois, bouclé court, bol + carré, carré avec raie. |
| `05-coiffures-longues.webp` | Coiffures longues et attachées (planche B, générée avec Gemini) : mi-longs rideau, longs raie, longs frange, longs sur le côté, chignon, deux chignons, couettes, queue de cheval, afro, longs bouclés, carré rideau, courts ondulés. |
| `06-coiffures-longues-chatgpt.webp` | Même planche B générée avec ChatGPT : moins fidèle à la liste (boucles partout), mais bonne référence de **matière des boucles**. |

## Ce qu'on garde de la référence
- Tête ronde ≈ 40 % de la hauteur, petit corps, jambes courtes, mains arrondies avec un pouce.
- Rendu cartoon ombré en aplats doux, contour fin brun foncé.
- Cheveux en grosses masses arrondies, ombre plus foncée entre les masses.
- Visage : grands yeux bruns brillants avec deux reflets blancs, sourcils fins, petit nez rond, joues roses, sourire simple.

## Prompt de la planche de personnage
```text
Character turnaround sheet of an original stylized avatar character called a "Bouille", for a friendly drawing app for all ages.
Three views side by side, same character, same scale, aligned on the same ground line: front view, side view (profile facing right), back view.
Proportions: very large round head (about 40% of total height), small simple body, short legs, small rounded hands with a thumb.
Face: large expressive eyes with highlights, simple curved smile, small nose, soft blush on cheeks.
Hair: short messy brown hair, built as a few big smooth clumps, no individual strands.
Outfit: plain yellow long-sleeve top, blue trousers, brown shoes.
Style: cel-shaded cartoon with clean outlines.
Neutral standing pose, arms slightly away from the body, relaxed.
Plain flat light grey background, soft even studio lighting, no cast shadows except a small contact shadow under the feet.
No text, no labels, no watermark, no logo, no frame, no extra characters.
```
Format 16:9.

## Images pour Meshy (`meshy/`)
Les trois vues de `01-planche-boucles-REFERENCE.webp`, découpées sur fond blanc uni (sans ligne de sol, ombre ni filigrane), 1024 × 1024 :
`bouille-face.png`, `bouille-profil.png`, `bouille-dos.png`. À importer dans Meshy « Multi-Image to 3D », **la face en premier**.

Les 23 coiffures découpées une par une (et leurs variantes) ne sont pas dans le dépôt (trop lourdes) :
les refaire avec `python tools/meshy/decouper.py <dossier>`.

## Yeux (`yeux.webp`)
Planche des 12 styles d'yeux, dans l'ordre de l'app (de gauche à droite, ligne par ligne) : ronds brillants,
petits ronds, amande, endormis, étincelles, heureux (fermés), cils, étonnés, paupière plate, inquiets, eye-liner,
ovales pleins. Redessinés en vecteur dans `src/bouille/eyes.ts`, utilisés tels quels par le dessin 2D **et** par le
visage de la Bouille 3D (la texture du visage est le même dessin, placé sur la tête sculptée).

## Planches 3D Meshy → pièces du site (`public/models/bouille3`)
Les 6 archives de Meshy (12 têtes par planche : `bouille`, `courtes`, `longues`, `lunettes`, `visages`, `barbes`) ne
sont pas dans le dépôt. Les pièces du site en sont tirées par :
```bash
python -m pip install bpy==5.3.0 scipy pillow
python tools/meshy/extraire.py <dossier des .zip> --etapes tetes,cheveux,lunettes,barbes,lisieres [--seul 3,7] [--cache <dossier>]
```
- **Têtes** (planche `visages`) : 12 cartes radiales `tete_<n>.bin` (rayon selon la direction, 72 × 128, uint16) et
  la tête moyenne `tete_moy.bin` ; reliefs peints (yeux, nez, bouche) aplanis ; oreilles à part (`oreilles.glb`).
  Repères des traits de chaque tête (yeux, nez, bouche, sourcils) dans `src/bouille/bouille3.json`.
- **Coiffures** 1 à 12 (planche `courtes`), 13 à 24 (planche `longues`) ; **lunettes** 1 à 12 (monture + verres) ;
  **barbes** 1 à 8 (1 et 2 : barbes de trois jours en texture `stubble_<n>.png`) et **moustaches** 1 à 5 (planche `barbes`).
  Chaque pièce est recalée sur la tête moyenne ; sur le site, elle suit la forme de tête choisie en glissant le
  long des rayons (lunettes : pièce rigide mise à la largeur de la tête).
- Couleurs de sommets : zone (canal rouge), occlusion cuite (vert), sillons entre les mèches (bleu).

Limites connues : verres clairs presque absents de certaines montures (la planche les rend transparents), verre du
masque (lunettes 12) un peu bosselé, lisières des coiffures estimées (cuir chevelu assombri sous les mèches).

## Corps 3D et dessin 2D (`tools/bouille`)
- **Corps** : `python tools/bouille/corps.py` sculpte le pull, les mains, le jean et les baskets (volumes fusionnés puis
  maillés) et écrit `public/models/bouille3/corps.glb`.
- **Dessin 2D** : décalqué des pièces 3D, pour que les deux personnages se ressemblent. Avec le site lancé
  (`npm run dev`), `rendus.cjs` photographie chaque coiffure, barbe et moustache (contour, ombre, lumière, mèches),
  puis `decalque.py` vectorise ces images dans `src/bouille/decalque.json` (lu par `hair2d.ts`). À refaire si une pièce 3D change.
