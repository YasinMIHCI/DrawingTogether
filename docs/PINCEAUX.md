# Pinceaux : où on en est face à Krita et à Paint

Inventaire des outils et options de pinceau de **Krita** (moteur « pixel » et autres moteurs) et de
**Microsoft Paint** (Windows 11), avec ce que l'atelier propose.

- ✅ déjà là : existait avant ce chantier
- 🆕 ajouté : ajouté par ce chantier
- 🟡 en partie : couvert autrement ou en plus simple
- ⏳ pas fait : pas fait, avec la raison

Sources :
[Krita, moteur pixel](https://docs.krita.org/en/reference_manual/brushes/brush_engines/pixel_brush_engine.html),
[Krita, réglages des pinceaux](https://docs.krita.org/en/reference_manual/brushes/brush_settings.html),
[Krita, moteurs de pinceau](https://docs.krita.org/en/reference_manual/brushes/brush_engines.html),
[Microsoft Paint (Wikipédia)](https://en.wikipedia.org/wiki/Microsoft_Paint),
[Paint sur le site de Microsoft](https://www.microsoft.com/windows/paint).

Tous les réglages sont dans **Pinceaux › Options avancées**, rangés en sections :
Pointe, Peinture, Dynamiques, Dispersion et aérographe, Couleur, Texture, Stabilisateur.
Le panneau est le même sur ordinateur (styles Krita et Paint) et sur téléphone.

## Krita : réglages du pinceau

| Krita | Ici | Où / comment |
|---|---|---|
| Pointe automatique ronde | ✅ | Pointe › Ronde, dureté (Softness), rapport (Ratio), angle |
| Pointe automatique carrée | 🆕 | Pointe › Carrée (bord doux réglé par la dureté) |
| Pointes prédéfinies (textures) | ✅ | Bruit, poils, aquarelle, éclaboussure, décorations (étoiles, cœurs…) |
| Pointe « presse-papiers » / importée | 🆕 | Pointe › « Pointe depuis le dessin » (la sélection ou le calque) ou « Pointe depuis une image… » ; le noir peint, le blanc reste transparent |
| Pointe « texte » | ⏳ | Peu utilisée ; on peut écrire un mot puis « Pointe depuis le dessin » |
| Pointe automatique : pointes (spikes), densité, aléatoire | ⏳ | Rarement touchés ; les pointes Bruit et Crayon gras donnent le même grain |
| Opacité, flux (Flow), taille | ✅ | Peinture |
| Espacement (Spacing) | ✅ | Pointe |
| Rotation : fixe, suit le trait, aléatoire, inclinaison | ✅ | Pointe › Angle |
| Miroir (Mirror) | 🆕 | Pointe › « Retourner la pointe au hasard » (chaque tampon peut être inversé) |
| Netteté (Sharpness) / pixel | 🆕 | Pointe › « Pixel net (sans lissage des bords) » : tampons alignés sur les pixels, sans anticrénelage |
| Dispersion (Scatter), nombre de tampons | ✅ | Dispersion et aérographe |
| Variation de taille / d'opacité | ✅ | Dispersion et aérographe |
| Texture (motif) | ✅ papier, 🆕 toile, rugueux, lignes, points | Texture › Texture, grain du papier (force), échelle du grain |
| Couleur : variation TSV (teinte, saturation, valeur) | 🆕 | Couleur › variation de teinte, de saturation, de luminosité ; « Une variation par trait » ou à chaque tampon |
| Couleur : mélange avec la couleur d'arrière-plan (Mix) | 🆕 | Couleur › « Pression → couleur 2 » |
| Couleur : dégradé le long du trait | 🆕 | Couleur › « Couleur 1 ↔ couleur 2 le long du trait » |
| Couleur : assombrir (Darken) | ⏳ | Le mode de fusion « Produit » donne le même effet |
| Aérographe (Airbrush) | 🆕 | Dispersion et aérographe › Aérographe (tampons par seconde quand le pinceau reste en place) |
| Mode de peinture : accumulation (Build up) / lavis (Wash) | 🆕 | Peinture › « Accumulation » (sinon le trait ne dépasse jamais l'opacité choisie, comme le lavis) |
| Mode de fusion du pinceau | 🆕 | Peinture › Fusion (les 17 modes des calques : produit, superposition, éclaircir, couleur…) |
| Préserver l'alpha | ✅ | Verrou de transparence du calque |
| Pinceau masqué (Masked brush) | ⏳ | Demande un second moteur de tampons complet ; la Texture couvre l'usage courant |
| Précision | ⏳ | Réglage interne de Krita, sans objet ici |

### Capteurs (dynamiques)

| Capteur Krita | Ici | Où / comment |
|---|---|---|
| Pression | ✅ | Dynamiques › pression → taille / opacité ; pression simulée à la souris et au doigt |
| Inclinaison (X, Y, direction, élévation) | ✅ | Dynamiques › inclinaison → taille / opacité ; angle « Inclinaison » |
| Vitesse | 🆕 | Dynamiques › vitesse → taille et vitesse → opacité (négatif : plus fin quand on va vite, comme l'encre) |
| Distance / fondu (Fade) | 🆕 | Dynamiques › « Peinture qui s'épuise » (et « Le trait s'affine aussi en s'épuisant ») |
| Angle du trait | ✅ | Pointe › angle « suit le trait » |
| Aléatoire, flou (Fuzzy) | ✅ | Variations de taille, d'opacité et d'angle |
| Début et fin du trait | ✅ | « Affiner le début » / « Affiner la fin » ; 🆕 « Affiner aussi au stylet » |
| Temps | 🟡 | Seulement pour l'aérographe |
| Rotation du stylet, pression tangentielle, perspective | ⏳ | Matériel rare, et les navigateurs ne donnent pas toujours ces valeurs |
| Courbes de capteur modifiables | ⏳ | Remplacées par des curseurs simples (min, force) ; un éditeur de courbes serait lourd sur téléphone |

### Moteurs de pinceau

| Moteur Krita | Ici | Où / comment |
|---|---|---|
| Pixel | ✅ | Tous les pinceaux « Peindre » |
| Color Smudge (étalement) | ✅ | Mode « Étaler », préréglages Mélange (doigt, mélangeur) |
| Sketch (croquis) | 🆕 | Mode « Croquis (fils) » : le trait se relie aux points voisins du même trait (préréglage « Croquis (fils) ») |
| Clone (tampon de duplication) | 🆕 | Mode « Tampon de duplication » : Ctrl+clic (ou le bouton « Choisir la zone à recopier ») pour la source, puis on peint ; la source suit le pinceau |
| Spray | ✅ | Nombre de tampons, dispersion, taille des particules |
| Hatching (hachures) | 🟡 | Texture « Lignes » (préréglage « Hachures ») ; pas de hachures croisées par la pression |
| Bristle / Hairy (poils) | 🟡 | Pointe « Poils » ; pas de simulation de chaque poil |
| Filter (filtre) | 🟡 | Mode « Flouter » ; les autres filtres sont dans le menu Filtres |
| Deform | 🟡 | Outil Fluidifier (pousser, tourner, pincer, gonfler) |
| Quick | ✅ | Pinceau rond simple |
| MyPaint | ⏳ | Format et moteur à part (bibliothèque libmypaint), trop lourd à porter |
| Grid, Curve, Dyna, Particle, Shape, Tangent normal | ⏳ | Moteurs d'effets peu utilisés ; les décorations et la toile d'araignée couvrent une partie |

### Autour du pinceau

| Krita | Ici | Où / comment |
|---|---|---|
| Multibrush : miroir | ✅ | Symétrie gauche-droite, haut-bas |
| Multibrush : symétrie radiale, flocon | 🆕 | Barre d'options › Rayons (2 à 16) ; avec un miroir, cela donne le flocon |
| Lissage du trait | ✅ | Stabilisateur › Lissage |
| Stabilisateur « corde » (lazy brush) | 🆕 | Stabilisateur › Corde : le pinceau ne bouge que quand on tire plus loin que la corde (dessinée à l'écran) |
| Ligne droite depuis la fin du trait (Maj+clic) | 🆕 | Maj+clic avec le pinceau |
| Gomme (E), palette contextuelle | ✅ | Bouton du stylet / touche E ; clic droit = palette ronde |
| Préréglages, pinceaux perso | ✅ | Bibliothèque par catégories, « + » pour dupliquer, nom modifiable |
| Assistants (règles de perspective) | ⏳ | Chantier à part (outils de règle) |
| Mode « enroulé » (wrap-around) | ⏳ | Utile pour les motifs qui se répètent ; à faire avec l'affichage |

## Krita : outils de formes

| Krita | Ici |
|---|---|
| Rectangle, ellipse, ligne, polygone | ✅ |
| Courbe de Bézier | 🆕 (courbe façon Paint : on trace, puis on tire deux fois pour courber) |
| Contour « pinceau » (Outline: Brush) | 🆕 Contour › Pinceau actuel |
| Remplissage couleur d'avant-plan / d'arrière-plan | ✅ Pleine (couleur 1) / 🆕 Contour + fond (couleur 2) |
| Remplissage par motif | 🟡 Fond › une texture (crayon gras, aquarelle…) |

## Microsoft Paint

| Paint | Ici | Où / comment |
|---|---|---|
| Crayon (1 px) | 🆕 | Stylo › Crayon pixel (net, sans lissage) |
| Pinceau | ✅ | Stylo › Plume ronde |
| Pinceau calligraphique | ✅ | Stylo › Calligraphie |
| Plume calligraphique | 🆕 | Stylo › Plume calligraphique (biseau dans l'autre sens) |
| Aérographe | 🆕 | Pulvérisation › Aérographe (Paint) |
| Pinceau à l'huile | 🆕 | Pinceau › Pinceau à l'huile (poils, la peinture s'épuise) |
| Crayon gras (Crayon) | 🆕 | Croquis › Crayon gras |
| Marqueur | 🆕 | Stylo › Marqueur carré (translucide) |
| Crayon naturel | 🆕 | Croquis › Crayon naturel (grain rugueux) |
| Pinceau aquarelle | 🆕 | Pinceau › Aquarelle qui s'épuise |
| Gomme | ✅ | (🆕 gommes carrée et pixel) |
| Remplissage, pipette, texte, loupe | ✅ | Outils |
| 23 formes : ligne, courbe, ovale, rectangle, rectangle arrondi, polygone, triangle, triangle rectangle, losange, pentagone, hexagone, 4 flèches, étoiles à 4, 5 et 6 branches, bulles rectangulaire, ovale et de pensée, cœur, éclair | 🆕 | Style Paint : galerie Formes du ruban ; style Krita : menu « Forme ▾ » ; téléphone : rangée d'icônes |
| Contour : aucun, couleur unie, crayon gras, marqueur, huile, crayon naturel, aquarelle | 🆕 | Contour ▾ (et « pinceau actuel ») |
| Remplissage : aucun, couleur unie, crayon gras, marqueur, huile, crayon naturel, aquarelle | 🆕 | Remplissage ▾ : le fond est hachuré avec le pinceau choisi, sans déborder de la forme |
| Couleur 1 / couleur 2 | ✅ | Deux pastilles, X pour échanger |
| Clic droit = couleur 2 | 🆕 | Style Paint : pinceau, formes et remplissage (le contour prend la couleur 2, le fond la couleur 1) |
| Taille, opacité | ✅ | |
| Maj : ligne à 45°, carré, cercle | ✅ | |
| Calques, sélection, rotation, recadrage | ✅ | (pas des pinceaux) |
| Effacement d'arrière-plan, Cocreator, Image Creator, effacement génératif (IA) | ⏳ | Demandent un service d'IA ; hors du sujet des pinceaux |

## Pas fait, en résumé

- **MyPaint** et les moteurs d'effets rares de Krita (Grid, Curve, Dyna, Particle, Shape, Tangent normal) : beaucoup de travail pour peu d'usage.
- **Simulation des poils** (Bristle) et **pinceau masqué** : on a une pointe « poils » et des textures à la place.
- **Éditeur de courbes** des capteurs : des curseurs simples à la place, plus faciles au doigt.
- **Assistants de perspective** et **mode enroulé** : ce sont des outils d'affichage ou de règle, à faire à part.
- **Rotation du stylet, pression tangentielle** : les navigateurs ne les donnent pas toujours.
- **Outils d'IA de Paint** : ils demandent un service extérieur.
