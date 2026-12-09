# Planches 2D à faire avec ChatGPT

But : redessiner la Bouille 2D dans le style de la planche d'yeux (`../yeux.webp`), qui a bien marché. Chaque planche
me sert de modèle : je redessine chaque élément en vecteur dans l'app (comme les yeux), recolorable, avec les mêmes
numéros que la 3D.

## Comment faire, pour chaque planche
1. Ouvre une **nouvelle conversation** ChatGPT (sinon il recopie la planche précédente).
2. Joins les images **dans cet ordre** : d'abord `00-tete-de-base.png` (c'est l'« image 1 » des prompts), puis le
   guide de la planche (l'« image 2 »).
3. Colle le prompt de la planche **en entier** et envoie.
4. Vérifie la planche (liste ci-dessous). Si un point ne va pas, demande une correction (phrases prêtes plus bas) ou
   régénère.
5. Télécharge l'image avec le bouton de téléchargement (pas de capture d'écran) et envoie-la-moi en disant son
   numéro, par exemple « planche 1 ». Tu peux m'en envoyer une ou plusieurs à la fois, je commence dès la première.

Astuce : quand une planche de coiffures te plaît, joins-la en image 3 pour les suivantes et ajoute à la fin du prompt :
`Image 3 is a previous sheet: match its drawing style exactly.`

## Vérifier une planche avant de me l'envoyer
- le bon nombre de cases, dans le bon ordre (compare avec le guide) ;
- la même tête dans toutes les cases : même taille, même place, mêmes yeux ;
- vue de face, tête droite ;
- fond blanc uni, aucun chiffre ni texte, pas de filigrane ;
- rien qui déborde d'une case sur l'autre.

Pas besoin que ce soit parfait : un détail raté dans une case, je le corrige en redessinant.

## Ordre conseillé
Les coiffures d'abord : c'est ce qui change le plus l'allure de la Bouille.

| N° | Planche | Cases | Images à joindre |
|---|---|---|---|
| 1 | Coiffures 1 à 6 | 6 | `00-tete-de-base.png` puis `01-guide-coiffures-1-6.png` |
| 2 | Coiffures 7 à 12 | 6 | `00-tete-de-base.png` puis `02-guide-coiffures-7-12.png` |
| 3 | Coiffures 13 à 18 | 6 | `00-tete-de-base.png` puis `03-guide-coiffures-13-18.png` |
| 4 | Coiffures 19 à 24 | 6 | `00-tete-de-base.png` puis `04-guide-coiffures-19-24.png` |
| 5 | Formes de visage | 12 | `00-tete-de-base.png` puis `05-guide-formes-visage.png` |
| 6 | Sourcils | 12 | `00-tete-de-base.png` puis `06-guide-sourcils.png` |
| 7 | Nez | 10 (+ 2 idées) | `00-tete-de-base.png` |
| 8 | Bouches | 16 | `00-tete-de-base.png` puis `08-guide-bouches.png` |
| 9 | Barbes | 8 | `00-tete-de-base.png` puis `09-guide-barbes.png` |
| 10 | Moustaches et détails du visage | 5 + 7 | `00-tete-de-base.png` puis `10-guide-moustaches.png` |
| 11 | Lunettes | 12 | `00-tete-de-base.png` puis `11-guide-lunettes.png` |
| 12 | Expressions | 6 | `00-tete-de-base.png` puis `12-guide-expressions.png` |
| 13 | Corps | 5 | `00-tete-de-base.png` puis `13-guide-corps.png` |

## Corrections (à écrire dans la même conversation)
- `The head must be exactly the same in every cell: same size, same position, same face as image 1.`
- `Remove every number and every piece of text.`
- `Strict front view: the head must face the viewer, not turned to the side.`
- `The background must be pure flat white, with no lines or borders between the cells.`
- `Cell 5 is wrong: it must be <ce qu'elle doit montrer>. Keep the other cells as they are.`

ChatGPT redessine toute l'image à chaque correction : si c'est moins bien qu'avant, garde la version précédente et
régénère plutôt que d'enchaîner les corrections.

## Correspondance avec l'app
- Coiffures, dans l'ordre de lecture : planche 1 = coiffures 1 à 6 de l'app, planche 2 = 7 à 12, planche 3 = 13 à
  18, planche 4 = 19 à 24. La coiffure 0 (chauve) n'a pas besoin de dessin.
- Barbes 1 à 8, moustaches 1 à 5, lunettes 1 à 12 : mêmes numéros que dans l'app (0 = aucune).
- Détails du visage : cases 6 à 12 de la planche 10 = détails 1 à 7 de l'app.
- Nez : cases 1 à 10 = nez 1 à 10 de l'app ; les cases 11 et 12 sont des idées en plus.
- Couleurs : les codes (#5A3425 pour le brun des cheveux, etc.) ne servent qu'à garder des planches homogènes ; l'app
  recolore chaque partie.
- Les guides montrent la Bouille 3D actuelle, ou l'ancien dessin 2D pour les sourcils, les bouches et les
  expressions.

## Les prompts

### Planche 1 : Coiffures 1 à 6
Images : `00-tete-de-base.png` puis `01-guide-coiffures-1-6.png`

```text
Create a sheet of 6 hairstyles for the cartoon character of image 1, in a grid of 3 columns x 2 rows.

FRAMING: in every cell, the head of image 1 with a short neck and the top of the shoulders in a plain medium-blue T-shirt (#2F6FD0), so long hair can rest on the shoulders. The head (top of the bald skull to the chin) is about 45% of the cell height and the chin is at about 62% of the cell height, leaving room above the head. Exactly the same head size and position in all 6 cells.

HAIR: all hairstyles in the same medium-dark brown (#5A3425) with a darker brown shadow (#3E2318) between the locks and under the fringe. Hair is drawn as a few big smooth rounded locks with clean shapes, not as thin strands. A fringe may cover the forehead and the eyebrows but never the eyes. The ears stay visible unless the hairstyle covers them.

CELLS (image 2 shows the same 6 hairstyles in 3D, in the same order; follow its shapes and the side of the partings):
1. Buzz cut: very short shaved hair, a thin flat layer hugging the top of the skull, with a neat hairline on the forehead and short sideburns; its colour is lighter (the brown mixed with the skin colour).
2. Bowl cut: a rounded helmet of hair with a thick straight fringe just above the eyebrows, covering the top half of the ears; the edge is made of a few rounded locks.
3. Side-swept fringe: short hair with a big fringe swept to one side, a small tuft sticking up on top, short on the sides.
4. Side part: short neat hair with a clear parting on one side, the top combed over to the other side in one smooth wave, short sides.
5. Spiky: short hair pulled up into 7 to 9 pointed spikes all over the top, short sides.
6. Slicked back: short hair combed up and back from the forehead into a rounded quiff, the whole forehead visible, short sides.

RULES (very important):
- Image 1 is the base character. In every cell redraw exactly this head: same bald head shape, same skin colour, same big round shiny brown eyes, same eyebrows, same small round nose, same pink cheeks, same small smile, same ears. Nothing changes from one cell to the next except the hairstyle.
- Strict front view, looking straight at the viewer, perfectly symmetrical head (no tilt, no three-quarter view).
- Image 2 only shows which item goes in which cell. Do NOT copy its rendering style or its numbers.
- Drawing style of image 1: clean 2D cartoon, flat colours with one darker shadow tone and at most one small highlight, crisp edges, thin even dark-brown outline (#3B2418) around every shape. No airbrush gradients, no texture, no realistic shading.
- Pure flat white background (#FFFFFF). No cast shadow, no ground, no frame, no grid lines, no borders between cells.
- No text, no numbers, no letters, no labels, no signature, no watermark anywhere.
- Equal cells, evenly spaced; each drawing centred in its cell with white space around it; nothing crosses into a neighbouring cell. Reading order: left to right, then top to bottom.
- Landscape image, 1536 x 1024 pixels.
```

### Planche 2 : Coiffures 7 à 12
Images : `00-tete-de-base.png` puis `02-guide-coiffures-7-12.png`

```text
Create a sheet of 6 hairstyles for the cartoon character of image 1, in a grid of 3 columns x 2 rows.

FRAMING: in every cell, the head of image 1 with a short neck and the top of the shoulders in a plain medium-blue T-shirt (#2F6FD0), so long hair can rest on the shoulders. The head (top of the bald skull to the chin) is about 45% of the cell height and the chin is at about 62% of the cell height, leaving room above the head. Exactly the same head size and position in all 6 cells.

HAIR: all hairstyles in the same medium-dark brown (#5A3425) with a darker brown shadow (#3E2318) between the locks and under the fringe. Hair is drawn as a few big smooth rounded locks with clean shapes, not as thin strands. A fringe may cover the forehead and the eyebrows but never the eyes. The ears stay visible unless the hairstyle covers them.

CELLS (image 2 shows the same 6 hairstyles in 3D, in the same order: its labels 7 to 12 are cells 1 to 6 here; follow its shapes and the side of the partings):
1. Curtains: medium-short hair with a middle parting; two curved locks fall on each side of the forehead like open curtains; the sides cover the top of the ears.
2. Straight fringe: short rounded hair with a blunt straight fringe cut just above the eyebrows; the sides are cut straight at mid-ear height.
3. Mohawk: shaved sides (a thin light layer, like a buzz cut) and a tall crest of hair along the middle of the head, from the forehead to the back, made of 3 or 4 big rounded spikes pointing up.
4. Short curly: short hair made of many small round curls, a rounded volume on top, ears visible.
5. Bowl bob: a bob down to the chin with a thick straight fringe above the eyebrows; the sides fall straight past the ears to the jaw and the ends curl slightly inwards.
6. Side-parted bob: a chin-length bob with a deep side parting; a large swoop of hair crosses the forehead and the ends curl inwards at the jaw.

RULES (very important):
- Image 1 is the base character. In every cell redraw exactly this head: same bald head shape, same skin colour, same big round shiny brown eyes, same eyebrows, same small round nose, same pink cheeks, same small smile, same ears. Nothing changes from one cell to the next except the hairstyle.
- Strict front view, looking straight at the viewer, perfectly symmetrical head (no tilt, no three-quarter view).
- Image 2 only shows which item goes in which cell. Do NOT copy its rendering style or its numbers.
- Drawing style of image 1: clean 2D cartoon, flat colours with one darker shadow tone and at most one small highlight, crisp edges, thin even dark-brown outline (#3B2418) around every shape. No airbrush gradients, no texture, no realistic shading.
- Pure flat white background (#FFFFFF). No cast shadow, no ground, no frame, no grid lines, no borders between cells.
- No text, no numbers, no letters, no labels, no signature, no watermark anywhere.
- Equal cells, evenly spaced; each drawing centred in its cell with white space around it; nothing crosses into a neighbouring cell. Reading order: left to right, then top to bottom.
- Landscape image, 1536 x 1024 pixels.
```

### Planche 3 : Coiffures 13 à 18
Images : `00-tete-de-base.png` puis `03-guide-coiffures-13-18.png`

```text
Create a sheet of 6 hairstyles for the cartoon character of image 1, in a grid of 3 columns x 2 rows.

FRAMING: in every cell, the head of image 1 with a short neck and the top of the shoulders in a plain medium-blue T-shirt (#2F6FD0), so long hair can rest on the shoulders. The head (top of the bald skull to the chin) is about 45% of the cell height and the chin is at about 62% of the cell height, leaving room above the head. Exactly the same head size and position in all 6 cells.

HAIR: all hairstyles in the same medium-dark brown (#5A3425) with a darker brown shadow (#3E2318) between the locks and under the fringe. Hair is drawn as a few big smooth rounded locks with clean shapes, not as thin strands. A fringe may cover the forehead and the eyebrows but never the eyes. The ears stay visible unless the hairstyle covers them.

CELLS (image 2 shows the same 6 hairstyles in 3D, in the same order: its labels 13 to 18 are cells 1 to 6 here; follow its shapes and the side of the partings):
1. Medium curtains: wavy hair down to the shoulders with a middle parting; curtain locks frame the face and the ends rest on the shoulders.
2. Long side part: long smooth hair falling past the shoulders, with a side parting and a large swoop over the forehead.
3. Long with fringe: long straight hair falling past the shoulders on both sides of the face, with a straight blunt fringe above the eyebrows.
4. Long swept to one side: long wavy hair with a big wavy volume falling over one shoulder; the other side is shorter.
5. Top bun: hair gathered into one big round bun on top of the head, with a short wavy fringe and a few locks in front of the ears.
6. Two buns: two round buns on top of the head, one on each side, with a fringe across the forehead.

RULES (very important):
- Image 1 is the base character. In every cell redraw exactly this head: same bald head shape, same skin colour, same big round shiny brown eyes, same eyebrows, same small round nose, same pink cheeks, same small smile, same ears. Nothing changes from one cell to the next except the hairstyle.
- Strict front view, looking straight at the viewer, perfectly symmetrical head (no tilt, no three-quarter view).
- Image 2 only shows which item goes in which cell. Do NOT copy its rendering style or its numbers.
- Drawing style of image 1: clean 2D cartoon, flat colours with one darker shadow tone and at most one small highlight, crisp edges, thin even dark-brown outline (#3B2418) around every shape. No airbrush gradients, no texture, no realistic shading.
- Pure flat white background (#FFFFFF). No cast shadow, no ground, no frame, no grid lines, no borders between cells.
- No text, no numbers, no letters, no labels, no signature, no watermark anywhere.
- Equal cells, evenly spaced; each drawing centred in its cell with white space around it; nothing crosses into a neighbouring cell. Reading order: left to right, then top to bottom.
- Landscape image, 1536 x 1024 pixels.
```

### Planche 4 : Coiffures 19 à 24
Images : `00-tete-de-base.png` puis `04-guide-coiffures-19-24.png`

```text
Create a sheet of 6 hairstyles for the cartoon character of image 1, in a grid of 3 columns x 2 rows.

FRAMING: in every cell, the head of image 1 with a short neck and the top of the shoulders in a plain medium-blue T-shirt (#2F6FD0), so long hair can rest on the shoulders. The head (top of the bald skull to the chin) is about 45% of the cell height and the chin is at about 62% of the cell height, leaving room above the head. Exactly the same head size and position in all 6 cells.

HAIR: all hairstyles in the same medium-dark brown (#5A3425) with a darker brown shadow (#3E2318) between the locks and under the fringe. Hair is drawn as a few big smooth rounded locks with clean shapes, not as thin strands. A fringe may cover the forehead and the eyebrows but never the eyes. The ears stay visible unless the hairstyle covers them.

CELLS (image 2 shows the same 6 hairstyles in 3D, in the same order: its labels 19 to 24 are cells 1 to 6 here; follow its shapes and the side of the partings):
1. Pigtails: two puffy wavy bunches tied low on each side of the head, just below the ears, with a straight fringe.
2. Ponytail: hair pulled back into a ponytail; from the front we see a side-swept fringe, and the ponytail shows behind the head on one side, falling down to the shoulder.
3. Afro: a big round afro, a full ball of tight curls all around the head; the ears are hidden.
4. Long curly: long hair made of big loose curls falling past the shoulders on both sides, middle parting.
5. Curtain bob: a wavy chin-length bob with curtain bangs (middle parting, two curved locks framing the forehead) and volume on the sides.
6. Short wavy: short, wavy, voluminous hair that stops at the jaw, with a wavy fringe swept to one side.

RULES (very important):
- Image 1 is the base character. In every cell redraw exactly this head: same bald head shape, same skin colour, same big round shiny brown eyes, same eyebrows, same small round nose, same pink cheeks, same small smile, same ears. Nothing changes from one cell to the next except the hairstyle.
- Strict front view, looking straight at the viewer, perfectly symmetrical head (no tilt, no three-quarter view).
- Image 2 only shows which item goes in which cell. Do NOT copy its rendering style or its numbers.
- Drawing style of image 1: clean 2D cartoon, flat colours with one darker shadow tone and at most one small highlight, crisp edges, thin even dark-brown outline (#3B2418) around every shape. No airbrush gradients, no texture, no realistic shading.
- Pure flat white background (#FFFFFF). No cast shadow, no ground, no frame, no grid lines, no borders between cells.
- No text, no numbers, no letters, no labels, no signature, no watermark anywhere.
- Equal cells, evenly spaced; each drawing centred in its cell with white space around it; nothing crosses into a neighbouring cell. Reading order: left to right, then top to bottom.
- Landscape image, 1536 x 1024 pixels.
```

### Planche 5 : Formes de visage
Images : `00-tete-de-base.png` puis `05-guide-formes-visage.png`

```text
Create a sheet of 12 face shapes for the cartoon character of image 1, in a grid of 4 columns x 3 rows.

FRAMING: like image 1, the bald head with only a short neck. The head stays bald. In all 12 cells the eyes, eyebrows, nose, smile, cheeks and ears are identical and at exactly the same place and size; only the outline of the head and of the jaw changes.

CELLS (image 2 shows the same 12 shapes in 3D, in the same order; follow its outlines):
1. Round: a wide round head with a soft rounded chin.
2. Oval: a little taller than wide, rounded chin.
3. Narrow egg: a narrow, slightly longer head, the chin narrower than the forehead.
4. Square: flat top, straight sides, a wide square jaw with rounded corners.
5. Heart: a wide forehead with a small dip in the middle of the top of the head, a narrow chin.
6. Soft pear: a bit wider at the cheeks than at the top, round chin.
7. Wide cheekbones: widest at eye level, the jaw narrowing to a soft chin.
8. Wide jaw: full cheeks and a wide rounded jaw.
9. Small oval: narrower and rounder, small chin.
10. Rectangle: a tall head, flat top, straight sides, square jaw.
11. Wide and short: a wide round head with a short flat jaw.
12. Chubby: big round cheeks bulging at the bottom of the face, wide jaw.

RULES (very important):
- Image 1 is the base character. In every cell redraw exactly this head: same bald head shape, same skin colour, same big round shiny brown eyes, same eyebrows, same small round nose, same pink cheeks, same small smile, same ears. Nothing changes from one cell to the next except the outline of the head.
- Strict front view, looking straight at the viewer, perfectly symmetrical head (no tilt, no three-quarter view).
- Image 2 only shows which item goes in which cell. Do NOT copy its rendering style or its numbers.
- Drawing style of image 1: clean 2D cartoon, flat colours with one darker shadow tone and at most one small highlight, crisp edges, thin even dark-brown outline (#3B2418) around every shape. No airbrush gradients, no texture, no realistic shading.
- Pure flat white background (#FFFFFF). No cast shadow, no ground, no frame, no grid lines, no borders between cells.
- No text, no numbers, no letters, no labels, no signature, no watermark anywhere.
- Equal cells, evenly spaced; each drawing centred in its cell with white space around it; nothing crosses into a neighbouring cell. Reading order: left to right, then top to bottom.
- Landscape image, 1536 x 1024 pixels.
```

### Planche 6 : Sourcils
Images : `00-tete-de-base.png` puis `06-guide-sourcils.png`

```text
Create a sheet of 12 eyebrow styles for the cartoon character of image 1, in a grid of 4 columns x 3 rows.

FRAMING: each cell is a close-up of the same face, from the top of the bald head down to just below the nose, with exactly the same framing in all 12 cells. Only the eyebrows change; eyes, nose and cheeks stay identical. The eyebrows are dark brown (#5A3425) and mirror-symmetrical left/right.

CELLS (image 2 shows the same 12 eyebrows in an older, simpler drawing, in the same order; redraw them nicer, in the style of image 1):
1. Thin arched: a thin, gently arched line.
2. Natural: medium thickness, soft arch (like image 1).
3. Thick soft: thick, almost straight, rounded ends.
4. High arch: medium thickness, clearly arched, placed a bit higher.
5. Angry: thick straight brows slanting down towards the nose.
6. Worried: brows slanting up towards the nose.
7. Short dashes: short flat little bars.
8. Bushy: thick bushy brows with a jagged, spiky top edge.
9. Round thick: a thick rounded arch, like a little rainbow.
10. Block: very thick straight brows with rounded corners.
11. Sharp: thick near the nose, thinning to a pointed tip that flicks up and out.
12. Dots: small round oval dots, like little beans, placed high.

RULES (very important):
- Image 1 is the base character. In every cell redraw exactly this head: same bald head shape, same skin colour, same big round shiny brown eyes, same eyebrows, same small round nose, same pink cheeks, same small smile, same ears. Nothing changes from one cell to the next except the eyebrows.
- Strict front view, looking straight at the viewer, perfectly symmetrical head (no tilt, no three-quarter view).
- Image 2 only shows which item goes in which cell. Do NOT copy its rendering style or its numbers.
- Drawing style of image 1: clean 2D cartoon, flat colours with one darker shadow tone and at most one small highlight, crisp edges, thin even dark-brown outline (#3B2418) around every shape. No airbrush gradients, no texture, no realistic shading.
- Pure flat white background (#FFFFFF). No cast shadow, no ground, no frame, no grid lines, no borders between cells.
- No text, no numbers, no letters, no labels, no signature, no watermark anywhere.
- Equal cells, evenly spaced; each drawing centred in its cell with white space around it; nothing crosses into a neighbouring cell. Reading order: left to right, then top to bottom.
- Landscape image, 1536 x 1024 pixels.
```

### Planche 7 : Nez
Images : `00-tete-de-base.png`

```text
Create a sheet of 12 noses for the cartoon character of image 1, in a grid of 4 columns x 3 rows.

FRAMING: each cell is a close-up of the same face, from the eyebrows down to the chin, with exactly the same framing in all 12 cells. Only the nose changes; eyes, eyebrows, mouth and cheeks stay identical. The noses are seen from the front, in the skin colour with a slightly darker pinkish shade and a small soft highlight, nostrils only where asked, a thin outline only on the lower edge, like image 1.

CELLS:
1. Small ball: the small round nose of image 1.
2. Wide and flat: a wide, low, flattened nose.
3. Button: a very small round button nose.
4. Long with a drooping tip: a long nose whose rounded tip points slightly down.
5. Wide and round: a big wide round nose with two small nostrils.
6. Pointy: a nose ending in a small point.
7. Big ball: a big round ball nose, like a clown nose but skin-coloured.
8. Long and straight: a long, narrow, straight nose starting between the eyes.
9. Tiny: a tiny dot-like nose.
10. Upturned: a small snub nose with the tip turned up, nostrils visible.
11. and 12. Two more noses of your own invention, in the same style.

RULES (very important):
- Image 1 is the base character. In every cell redraw exactly this head: same bald head shape, same skin colour, same big round shiny brown eyes, same eyebrows, same small round nose, same pink cheeks, same small smile, same ears. Nothing changes from one cell to the next except the nose.
- Strict front view, looking straight at the viewer, perfectly symmetrical head (no tilt, no three-quarter view).
- Drawing style of image 1: clean 2D cartoon, flat colours with one darker shadow tone and at most one small highlight, crisp edges, thin even dark-brown outline (#3B2418) around every shape. No airbrush gradients, no texture, no realistic shading.
- Pure flat white background (#FFFFFF). No cast shadow, no ground, no frame, no grid lines, no borders between cells.
- No text, no numbers, no letters, no labels, no signature, no watermark anywhere.
- Equal cells, evenly spaced; each drawing centred in its cell with white space around it; nothing crosses into a neighbouring cell. Reading order: left to right, then top to bottom.
- Landscape image, 1536 x 1024 pixels.
```

### Planche 8 : Bouches
Images : `00-tete-de-base.png` puis `08-guide-bouches.png`

```text
Create a sheet of 16 mouths for the cartoon character of image 1, in a grid of 4 columns x 4 rows.

FRAMING: each cell is a close-up of the lower half of the same face, from the eyes down to the chin, with exactly the same framing in all 16 cells. Only the mouth changes. Mouth lines are dark brown (#3B2418); the inside of open mouths is dark red-brown (#7A2E2A) with a pink tongue (#E8737A) and white teeth; lips, when asked, are pink (#E0707A).

CELLS (image 2 shows the same 16 mouths in an older, simpler drawing, in the same order; redraw them nicer, in the style of image 1):
1. Gentle smile: a simple curved line, as in image 1.
2. Neutral: a short straight line.
3. Sad: a small downward curve.
4. Happy open: an open smile showing the top teeth and the tongue.
5. Big grin: a wide closed grin showing a row of white teeth.
6. Small "o": a small round open mouth.
7. Smirk: a lopsided smile raised on one side.
8. Cat mouth: a small "w" shape.
9. Lips: full closed pink lips with a soft smile.
10. Tongue out: a small smile with the tip of the tongue sticking out.
11. Laughing: a big open D-shaped laugh with the top teeth and the tongue.
12. Pout: small pink pursed lips, like a little kiss.
13. Wobbly: a wavy, nervous line.
14. Clenched teeth: a rectangle of clenched white teeth.
15. Tiny smile: a very small smile.
16. Surprised: a tall open oval "O".

RULES (very important):
- Image 1 is the base character. In every cell redraw exactly this head: same bald head shape, same skin colour, same big round shiny brown eyes, same eyebrows, same small round nose, same pink cheeks, same small smile, same ears. Nothing changes from one cell to the next except the mouth.
- Strict front view, looking straight at the viewer, perfectly symmetrical head (no tilt, no three-quarter view).
- Image 2 only shows which item goes in which cell. Do NOT copy its rendering style or its numbers.
- Drawing style of image 1: clean 2D cartoon, flat colours with one darker shadow tone and at most one small highlight, crisp edges, thin even dark-brown outline (#3B2418) around every shape. No airbrush gradients, no texture, no realistic shading.
- Pure flat white background (#FFFFFF). No cast shadow, no ground, no frame, no grid lines, no borders between cells.
- No text, no numbers, no letters, no labels, no signature, no watermark anywhere.
- Equal cells, evenly spaced; each drawing centred in its cell with white space around it; nothing crosses into a neighbouring cell. Reading order: left to right, then top to bottom.
- Landscape image, 1536 x 1024 pixels.
```

### Planche 9 : Barbes
Images : `00-tete-de-base.png` puis `09-guide-barbes.png`

```text
Create a sheet of 8 beards for the cartoon character of image 1, in a grid of 4 columns x 2 rows.

FRAMING: in every cell, the head of image 1 with a short neck and the top of the shoulders in a plain medium-blue T-shirt (#2F6FD0), so long beards have room below the chin. Exactly the same head size and position in all 8 cells.

BEARDS: the same medium-dark brown as hair (#5A3425) with a darker shadow (#3E2318), drawn as big rounded tufts, not strands. The mouth always stays visible.

CELLS (image 2 shows the same 8 beards in 3D, in the same order):
1. Stubble: a short three-day stubble, many tiny dots on the jaw, the chin and above the lip.
2. Light stubble: a lighter, sparser stubble, only on the chin and the jaw.
3. Full beard: a full bushy beard with a moustache, covering the cheeks, jaw and chin and going a bit below the chin.
4. Circle beard: a moustache joined to a short beard around the mouth and on the chin.
5. Chinstrap: a thin band of beard following the jawline from ear to ear, no moustache.
6. Goatee: a small pointed beard on the chin only.
7. Sideburns: long sideburns from the ears down to the jaw, nothing else.
8. Big bushy beard: a very big rounded beard with a big moustache, covering the cheeks and going well below the chin.

RULES (very important):
- Image 1 is the base character. In every cell redraw exactly this head: same bald head shape, same skin colour, same big round shiny brown eyes, same eyebrows, same small round nose, same pink cheeks, same small smile, same ears. Nothing changes from one cell to the next except the beard.
- Strict front view, looking straight at the viewer, perfectly symmetrical head (no tilt, no three-quarter view).
- Image 2 only shows which item goes in which cell. Do NOT copy its rendering style or its numbers.
- Drawing style of image 1: clean 2D cartoon, flat colours with one darker shadow tone and at most one small highlight, crisp edges, thin even dark-brown outline (#3B2418) around every shape. No airbrush gradients, no texture, no realistic shading.
- Pure flat white background (#FFFFFF). No cast shadow, no ground, no frame, no grid lines, no borders between cells.
- No text, no numbers, no letters, no labels, no signature, no watermark anywhere.
- Equal cells, evenly spaced; each drawing centred in its cell with white space around it; nothing crosses into a neighbouring cell. Reading order: left to right, then top to bottom.
- Landscape image, 1536 x 1024 pixels.
```

### Planche 10 : Moustaches et détails du visage
Images : `00-tete-de-base.png` puis `10-guide-moustaches.png`

```text
Create a sheet of 12 cells for the cartoon character of image 1, in a grid of 4 columns x 3 rows: 5 moustaches, then 7 face details.

FRAMING: like image 1, the bald head with only a short neck, same size and position in all 12 cells. In cells 6 to 12, remove the pink cheeks of image 1, except in cell 8 where they are the detail.

CELLS 1 to 5, moustaches: the same medium-dark brown as hair (#5A3425) with a darker shadow (#3E2318), the mouth still visible (image 2 shows them in 3D, in the same order):
1. Bushy: a thick bushy moustache with slightly curled ends.
2. Small: a small short moustache just under the nose.
3. Walrus: a big droopy moustache whose ends go down past the corners of the mouth.
4. Handlebar: a moustache with long ends curled upwards.
5. Wide: a long, wide moustache with the tips slightly raised.

CELLS 6 to 12, face details, in a darker shade of the skin colour unless stated:
6. Mole: one small dark-brown dot on the cheek, beside the mouth, on the viewer's right.
7. Freckles: a few small light-brown dots on both cheeks and across the nose.
8. Rosy cheeks: two soft pink ovals on the cheeks.
9. Smile lines: a short curved crease from each side of the nose down towards the corners of the mouth.
10. Tired eyes: a small curved line under each eye.
11. Beauty mark: one small dark-brown dot just under the outer corner of the eye, on the viewer's right.
12. Cheek strokes: two short little lines on each cheek, below the outer corner of the eyes, cartoon style.

RULES (very important):
- Image 1 is the base character. In every cell redraw exactly this head: same bald head shape, same skin colour, same big round shiny brown eyes, same eyebrows, same small round nose, same pink cheeks, same small smile, same ears. Nothing changes from one cell to the next except the moustache or face detail.
- Strict front view, looking straight at the viewer, perfectly symmetrical head (no tilt, no three-quarter view).
- Image 2 only shows which item goes in which cell. Do NOT copy its rendering style or its numbers.
- Drawing style of image 1: clean 2D cartoon, flat colours with one darker shadow tone and at most one small highlight, crisp edges, thin even dark-brown outline (#3B2418) around every shape. No airbrush gradients, no texture, no realistic shading.
- Pure flat white background (#FFFFFF). No cast shadow, no ground, no frame, no grid lines, no borders between cells.
- No text, no numbers, no letters, no labels, no signature, no watermark anywhere.
- Equal cells, evenly spaced; each drawing centred in its cell with white space around it; nothing crosses into a neighbouring cell. Reading order: left to right, then top to bottom.
- Landscape image, 1536 x 1024 pixels.
```

### Planche 11 : Lunettes
Images : `00-tete-de-base.png` puis `11-guide-lunettes.png`

```text
Create a sheet of 12 pairs of glasses worn by the cartoon character of image 1, in a grid of 4 columns x 3 rows.

FRAMING: like image 1, the bald head with only a short neck, same size and position in all 12 cells. The glasses sit on the eyes and their arms go to the ears.

GLASSES: frames in dark charcoal grey (#2B2B2B) with a lighter grey highlight, unless stated. Clear lenses are very light blue-grey and transparent: the eyes stay fully visible behind them.

CELLS (image 2 shows the same 12 glasses in 3D, in the same order):
1. Round: thin round frames.
2. Big round: large rounded frames.
3. Rectangular: thin rectangular frames.
4. Thick square: thick square frames.
5. Panto: round frames with a flat top edge.
6. Cat-eye: frames whose top outer corners rise into points.
7. Aviator: teardrop-shaped aviator sunglasses with a double bridge and dark lenses.
8. Round sunglasses: round frames with dark opaque lenses.
9. Hearts: heart-shaped frames with pink-tinted lenses, eyes visible.
10. Stars: star-shaped frames with lightly tinted lenses, eyes visible.
11. Half-rim: a thick top frame (browline), thin or no frame at the bottom.
12. Ski goggles: one wide visor with a thick frame and a strap going round the head, light blue tint, eyes visible.

RULES (very important):
- Image 1 is the base character. In every cell redraw exactly this head: same bald head shape, same skin colour, same big round shiny brown eyes, same eyebrows, same small round nose, same pink cheeks, same small smile, same ears. Nothing changes from one cell to the next except the pair of glasses.
- Strict front view, looking straight at the viewer, perfectly symmetrical head (no tilt, no three-quarter view).
- Image 2 only shows which item goes in which cell. Do NOT copy its rendering style or its numbers.
- Drawing style of image 1: clean 2D cartoon, flat colours with one darker shadow tone and at most one small highlight, crisp edges, thin even dark-brown outline (#3B2418) around every shape. No airbrush gradients, no texture, no realistic shading.
- Pure flat white background (#FFFFFF). No cast shadow, no ground, no frame, no grid lines, no borders between cells.
- No text, no numbers, no letters, no labels, no signature, no watermark anywhere.
- Equal cells, evenly spaced; each drawing centred in its cell with white space around it; nothing crosses into a neighbouring cell. Reading order: left to right, then top to bottom.
- Landscape image, 1536 x 1024 pixels.
```

### Planche 12 : Expressions
Images : `00-tete-de-base.png` puis `12-guide-expressions.png`

```text
Create a sheet of 6 facial expressions of the cartoon character of image 1, in a grid of 3 columns x 2 rows.

FRAMING: like image 1, the bald head with only a short neck, same size and position in all 6 cells. Only the eyes, eyebrows and mouth change; open eyes keep the style of image 1.

CELLS (image 2 shows the same 6 expressions in an older, simpler drawing, in the same order; redraw them nicer, in the style of image 1):
1. Neutral: exactly image 1.
2. Happy: eyes slightly squinting, eyebrows raised, an open smile showing the tongue.
3. Surprised: eyes wide open with smaller pupils, eyebrows high, a small open "O" mouth.
4. Sad: eyebrows raised in the middle, eyes looking a bit down, a small downward mouth.
5. Angry: eyebrows lowered and slanted towards the nose, eyes narrowed, clenched teeth.
6. Wink: the eye on the viewer's right closed in a curved line, the other open, a smile with the tip of the tongue out.

RULES (very important):
- Image 1 is the base character. In every cell redraw exactly this head: same bald head shape, same skin colour, same big round shiny brown eyes, same eyebrows, same small round nose, same pink cheeks, same small smile, same ears. Nothing changes from one cell to the next except the expression.
- Strict front view, looking straight at the viewer, perfectly symmetrical head (no tilt, no three-quarter view).
- Image 2 only shows which item goes in which cell. Do NOT copy its rendering style or its numbers.
- Drawing style of image 1: clean 2D cartoon, flat colours with one darker shadow tone and at most one small highlight, crisp edges, thin even dark-brown outline (#3B2418) around every shape. No airbrush gradients, no texture, no realistic shading.
- Pure flat white background (#FFFFFF). No cast shadow, no ground, no frame, no grid lines, no borders between cells.
- No text, no numbers, no letters, no labels, no signature, no watermark anywhere.
- Equal cells, evenly spaced; each drawing centred in its cell with white space around it; nothing crosses into a neighbouring cell. Reading order: left to right, then top to bottom.
- Landscape image, 1536 x 1024 pixels.
```

### Planche 13 : Corps
Images : `00-tete-de-base.png` puis `13-guide-corps.png`

```text
Create a sheet of 5 full-body front views of the cartoon character of image 1, side by side in one row of 5 equal columns.

CHARACTER: the bald head of image 1, a small simple body, short legs, small rounded hands with a thumb, arms hanging slightly away from the body. Plain medium-blue long-sleeved T-shirt (#2F6FD0), dark-blue trousers (#2E3E66), brown shoes (#8A4B2A). Neutral standing pose, feet on the same ground line in all 5 columns, the same head size in all 5 columns.

COLUMNS (image 2 shows the same 5 bodies in 3D, in the same order; use it for the proportions only):
1. Normal: the head is about 40% of the total height.
2. Short: a shorter body and shorter legs, same head.
3. Tall: a longer body and longer legs, same head.
4. Slim: same height as 1, narrow shoulders, thin arms and legs.
5. Broad: same height as 1, wide shoulders and chest, thicker arms and legs.

RULES (very important):
- Image 1 is the base character. In every cell redraw exactly this head: same bald head shape, same skin colour, same big round shiny brown eyes, same eyebrows, same small round nose, same pink cheeks, same small smile, same ears. Nothing changes from one cell to the next except the body.
- Strict front view, looking straight at the viewer, perfectly symmetrical head (no tilt, no three-quarter view).
- Image 2 only shows which item goes in which cell. Do NOT copy its rendering style or its numbers.
- Drawing style of image 1: clean 2D cartoon, flat colours with one darker shadow tone and at most one small highlight, crisp edges, thin even dark-brown outline (#3B2418) around every shape. No airbrush gradients, no texture, no realistic shading.
- Pure flat white background (#FFFFFF). No cast shadow, no ground, no frame, no grid lines, no borders between cells.
- No text, no numbers, no letters, no labels, no signature, no watermark anywhere.
- Equal cells, evenly spaced; each drawing centred in its cell with white space around it; nothing crosses into a neighbouring cell. Reading order: left to right, then top to bottom.
- Landscape image, 1536 x 1024 pixels.
```
