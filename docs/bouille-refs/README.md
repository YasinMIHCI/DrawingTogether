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

## Modèles 3D (Hunyuan 3D)
Les planches de coiffures (A et B) et la Bouille entière ont été passées dans [Hunyuan 3D](https://3d.hunyuan.tencent.com/)
(qualité haute, export OBJ). Les trois zips sont à la racine du dépôt ; les coiffures 2 à 23 et le corps du site en sont tirés
avec `tools/hunyuan/` (voir son README). La planche B contient aussi des « courts ondulés », pas encore dans l'app.

## Images pour Meshy (`meshy/`)
Les trois vues de `01-planche-boucles-REFERENCE.webp`, découpées sur fond blanc uni (sans ligne de sol, ombre ni filigrane), 1024 × 1024 :
`bouille-face.png`, `bouille-profil.png`, `bouille-dos.png`. À importer dans Meshy « Multi-Image to 3D », **la face en premier**.

Les 23 coiffures découpées une par une (et leurs variantes) ne sont pas dans le dépôt (trop lourdes) :
les refaire avec `python tools/meshy/decouper.py <dossier>`.
