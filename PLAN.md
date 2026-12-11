# DrawingTogether — Plan de développement

> Document de travail. Chaque tâche a un identifiant (ex. `T2.3`) pour que tu puisses me dire précisément quoi faire : « fais T1.1 à T1.4 ».
> Les points marqués **❓** attendent ta réponse (voir la section *Questions ouvertes* en bas). Je ne commencerai pas une tâche qui dépend d'un ❓ avant ta réponse.

---

## 1. Vision

Un site web (hébergé sur **GitHub Pages**) autour du dessin, avec :

1. **Toile partagée** : un joueur héberge une salle, les autres la rejoignent avec un code/lien et dessinent ensemble en temps réel sur une grande toile.
2. **Jeux de « téléphone dessiné »** : chaque mode de jeu de tes captures devient un jeu séparé, accessible depuis l'accueil.
3. **Un vrai logiciel de dessin** dans le navigateur :
   - **Ordinateur** : interface type logiciel de bureau (Krita / Paint) — barre de menus, boîte à outils, panneaux ancrés (calques, couleurs, options d'outil).
   - **Mobile / tablette** : interface tactile calquée sur l'ergonomie de tes captures (barre d'outils en bas, panneaux qui montent du bas, roue chromatique, panneau de calques latéral, curseurs taille/opacité).

**Identité visuelle** : on reprend les *mécaniques* de jeu et l'*ergonomie* des interfaces, mais avec nos propres noms de modes, icônes, textes, couleurs et mascotte — pas de copie du logo, des illustrations ou de la charte graphique des applis existantes.

---

## 2. Contraintes techniques et architecture

### 2.1 GitHub Pages = site 100 % statique
GitHub Pages ne peut pas exécuter de serveur. Pour le multijoueur il faut donc **un service temps réel externe**. **Décision : option B avec Supabase (Realtime)** — le site reste sur GitHub Pages, Supabase gère le temps réel. Pour mémoire :

| Option | Principe | + | − |
|---|---|---|---|
| **A. WebRTC pair-à-pair (PeerJS)** — *recommandé* | Le navigateur de l'hôte *est* le serveur de la salle. Un serveur public gratuit sert uniquement à mettre les joueurs en relation. | Gratuit, aucun compte, colle à « une personne héberge la salle ». | Si l'hôte ferme l'onglet, la salle s'arrête. Certains réseaux (4G, réseaux d'entreprise) bloquent le P2P → ~10 % de connexions échouent sans serveur relais (TURN), qui est payant ou à héberger. |
| **B. Base temps réel (Firebase ou Supabase)** | Tous les joueurs se synchronisent via une base cloud. | Fonctionne sur tous les réseaux, la salle survit au départ de l'hôte, possibilité de sauvegarder la toile. | Nécessite un compte (gratuit avec quotas) et une clé publique dans le code ; quotas à surveiller si beaucoup de joueurs. |

Le code réseau sera isolé derrière une interface `Transport` pour pouvoir changer d'option plus tard sans tout réécrire.

### 2.2 Pile technique proposée ❓(Q8)
- **Vite + TypeScript** (build), déployé automatiquement sur Pages via **GitHub Actions**.
- **UI** : Svelte 5 (validé).
- **Dessin** : Canvas 2D (+ WebGL plus tard si besoin de perfs pour les pinceaux texturés), **Pointer Events** (souris, doigt, stylet avec pression/inclinaison).
- **Stockage local** : IndexedDB (sauvegarde des dessins, palettes, réglages).

### 2.3 Organisation du code
```
src/
  engine/      moteur de dessin (calques, pinceaux, outils, historique) — sans UI
  ui/desktop/  interface ordinateur
  ui/mobile/   interface mobile/tablette
  net/         transport réseau, salles, synchronisation
  games/       moteur de partie générique + un fichier par mode
  pages/       accueil, lobby, toile partagée, partie, album
```
Le **moteur de dessin est unique** : les deux interfaces (bureau / mobile) et tous les jeux l'utilisent. La sélection de l'interface se fait automatiquement (taille d'écran + type de pointeur), avec un bouton pour forcer l'autre.

### 2.4 Synchronisation du dessin
- On n'envoie pas des images mais des **traits** (points + réglages du pinceau) : léger et rejouable.
- L'hôte numérote les traits → tout le monde obtient exactement le même résultat.
- Un joueur qui arrive en cours reçoit une image de la toile + les traits récents.
- Annuler/rétablir **par joueur** sur la toile partagée (j'annule mes traits, pas ceux des autres).

---

## 3. Phases et tâches

### Phase 0 — Fondations
- ✅ **T0.1** Projet Vite + TS + structure de dossiers, lint, tests unitaires (Vitest).
- ✅ **T0.2** Déploiement GitHub Pages via GitHub Actions (à chaque push sur `main`).
- ✅ **T0.3** Page d'accueil minimale (choix : Toile partagée / Jeux / Dessin libre) + choix pseudo + avatar dans une liste (pas de compte).
- ✅ **T0.4** Détection bureau/mobile + bascule manuelle ; gestion du viewport mobile (empêcher le zoom/scroll du navigateur sur la toile).
- ✅ **T0.5** Système de traduction **français + anglais** (langue du navigateur par défaut, sélecteur manuel).

### Phase 1 — Moteur de dessin (cœur)
- ✅ **T1.1** Toile : taille du document, fond, zoom, déplacement, **rotation**, ajustement à l'écran.
- ✅ **T1.2** Calques : ajouter, supprimer, dupliquer, réordonner, masquer, opacité, verrouillage, fusion, modes de fusion (normal, multiplier, superposition…), calque de fond.
- ✅ **T1.3** Historique annuler/rétablir (par commandes, limite mémoire).
- ✅ **T1.4** Moteur de pinceau : tampons interpolés, lissage (stabilisateur), pression → taille/opacité, couleur, taille, opacité.
- ✅ **T1.5** Bibliothèque de pinceaux par catégories (comme tes captures) :
  - *Stylo* : plume fine, plume réaliste, plume ronde, plume épaisse, stylo texturé, stylo croquis, calligraphie, feutre précis, feutre.
  - *Croquis* : crayon, porte-mine, fusain, craie grasse, pastel, craie.
  - *Pinceau* : aquarelle circulaire, pinceau plat, aquarelle diluée, aquarelle humide, aquarelle brute, éclaboussures, pinceau mouillé, mélangeur rond, gouache.
  - *Pulvérisation* : doux (aérographe), pulvérisation, gouttelettes, bruit, pulvérisation floue.
  - *Mélange* : mélange de couleurs, flou, doigt (estompe), mélangeur de peinture, mélangeur fibreux, mélangeur texturé.
  - *Décoration* : étoiles, cœurs, étincelles, fleurs, bulles, feuilles · *Gomme* : dure, douce, texturée.
  - Réglages par pinceau + « réinitialiser les options ». Pinceaux personnalisés (« + ») en phase ultérieure.
- ✅ **T1.6** Outils : gomme, remplissage (pot de peinture, tolérance), pipette, formes (ligne, rectangle, ellipse, polygone), texte.
- ✅ **T1.7** Sélection (rectangle, lasso, baguette magique) + déplacer/transformer (redimensionner, pivoter, retourner).
- ✅ **T1.8** Filtres : luminosité/contraste, teinte/saturation, flou, inverser, niveaux de gris. *(Liquéfier et « Effet » plus tard : T1.10)*
- ✅ **T1.9** Nouveau dessin (choix de la taille), import d'image (bouton, glisser-déposer, coller), export PNG/JPG, sauvegarde automatique dans le navigateur, fichier projet `.dtproj` avec calques.
- ✅ **T1.10** Avancé : liquéfier, effets (sépia, postériser, mosaïque, bruit, netteté), pinceaux personnalisés (« Mes pinceaux »).

### Phase 2 — Interface ordinateur : **deux interfaces au choix, Krita par défaut**
L'utilisateur bascule entre « Style Krita » et « Style Paint » dans les réglages (choix mémorisé).
- ✅ **T2.1** Barre de menus (Fichier, Édition, Image, Calque, Sélection, Filtres, Affichage).
- ✅ **T2.2** Boîte à outils verticale à gauche + barre d'options de l'outil en haut.
- ✅ **T2.3** Panneaux ancrés à droite : couleurs (roue + carré, HSV/RVB, hex, palettes), pinceaux, calques, navigateur.
- ✅ **T2.4** Raccourcis clavier (B pinceau, E gomme, G remplir, I pipette, U figure, T texte, M sélection, V transformer, L liquéfier, [ ] taille, X/D couleurs, Tab panneaux, Ctrl+Z/Y, Ctrl+O/S, Ctrl+J/E calques, 4/5/6 rotation…). Liste complète : Aide → Raccourcis clavier (Maj+?).
- ✅ **T2.5** Panneaux redimensionnables / repliables, thème clair/sombre.
- ✅ **T2.6** Interface « Style Paint » : ruban en haut (presse-papiers, image, outils, pinceaux, formes, taille, couleurs), toile au centre, barre d'état en bas.
- ✅ **T2.7** Sélecteur de style d'interface (Krita / Paint / Mobile) dans les réglages.

### Phase 3 — Interface mobile / tablette (d'après tes captures)
- ✅ **T3.1** Écran plein toile, en haut : retour, annuler/rétablir, galerie/aperçu, menu « … ».
- ✅ **T3.2** Curseurs rapides taille + opacité au-dessus de la barre du bas (avec valeur numérique).
- ✅ **T3.3** Barre du bas à 5 boutons : bascule pinceau/gomme · outils · pinceaux · couleur · calques.
- ✅ **T3.4** Panneau **Outils** (grille : déplacer/transformer, sélection, liquéfier, figure, filtres, pinceau, gomme, remplir, pipette, effet).
- ✅ **T3.5** Panneau **Pinceaux** : catégories à gauche, liste avec aperçu du trait à droite, flèche → réglages du pinceau.
- ✅ **T3.6** Panneau **Couleur** : couleur principale/secondaire, hex modifiable, roue + carré, onglets « palettes » (ajout de couleurs) et « curseurs » (HSV / RVB), transparent.
- ✅ **T3.7** Panneau **Calques** latéral (vignettes, +, menu …, fond).
- ✅ **T3.8** Gestes : pincer = zoom/rotation, 2 doigts tap = annuler, 3 doigts tap = rétablir, appui long = pipette, rejet de la paume avec stylet.
- ✅ **T3.9** Mise en page tablette (panneaux plus larges, éventuellement côte à côte en paysage).

### Phase 4 — Réseau et salles
- ✅ **T4.1** Couche `Transport` Supabase Realtime (canaux *broadcast* pour les traits, *presence* pour la liste des joueurs). Seule la clé publique `anon` va dans le code, jamais la clé `service_role`.
- ✅ **T4.2** Créer une salle (code court + lien d'invitation + QR code), rejoindre, quitter.
- ✅ **T4.3** Lobby : liste des joueurs avec avatars, hôte (couronne), places vides, **8 joueurs max**.
- ✅ **T4.4** Outils de l'hôte : exclure un joueur, verrouiller la salle, mot de passe, transférer l'hôte. (Salles privées par code / lien / QR ; pas de liste publique.)
- ✅ **T4.5** Reconnexion après coupure, gestion du départ de l'hôte.

### Phase 5 — Toile partagée
- ✅ **T5.1** Grande toile synchronisée, curseurs des autres joueurs avec leur pseudo.
- ✅ **T5.1b** Taille de cadre modulable : l'hôte choisit la taille à la création (préréglages, ex. 4000×3000 par défaut pour 8 joueurs) et peut l'agrandir en cours de partie (ajout de place sur les bords) ; les joueurs naviguent librement (zoom/déplacement + mini-carte).
- ✅ **T5.2** Un calque par joueur (décision) : chacun ne dessine que sur le sien, « annuler » n'agit que sur ses propres traits.
- ✅ **T5.3** Arrivée en cours de partie (rattrapage de l'état).
- ✅ **T5.4** Export de la toile ; sauvegarde en ligne (Supabase Storage) par l'hôte toutes les 15 s, une seule sauvegarde par salle (remplacée à chaque fois) ; salles récentes à rouvrir. Nécessite `supabase/setup.sql`.
- ✅ **T5.5** Discussion (chat) dans la salle.

### Phase 6 — Jeux de téléphone dessiné
- ✅ **T6.1** Moteur de partie générique : « chaînes » qui tournent entre joueurs, étapes (écrire / dessiner / regarder), minuteur, attribution sans répétition, gestion des absents.
- ✅ **T6.2** Écran de configuration avec deux onglets : **Préréglages** (les modes) et **Personnalisations** ❓(Q2).
- ✅ **T6.3** Écrans d'étape : saisie de phrase, dessin, attente des autres. **Dessin : éditeur simplifié par défaut** (quelques pinceaux, gomme, remplissage, couleurs, annuler) **+ bouton pour passer à l'éditeur complet**.
- ✅ **T6.4** **Album de fin** : révélation chaîne par chaîne, réactions, téléchargement (image/GIF).
- ✅ **T6.5** Un sous-tâche par mode (voir tableau ci-dessous).

| ID | Mode (nom provisoire) | Ce que j'ai compris | Statut |
|---|---|---|---|
| ✅ T6.5.1 | Normal → « Téléphone dessiné » | Alternance écrire → dessiner → décrire → dessiner… jusqu'à la fin du tour. | ✅ compris |
| ~~T6.5.2~~ | Imitation (reporté) | Reproduire le dessin précédent ; le temps diminue à chaque tour. Le dessin d'origine est-il visible pendant qu'on dessine ou seulement quelques secondes ? Point de départ : phrase ou dessin ? | ❓ Q2 |
| ✅ T6.5.3 | Animation → « Flip-book » | Chaque joueur dessine l'image suivante en voyant la précédente en transparence ; le résultat est une animation. | ✅ compris (nb d'images, vitesse ❓) |
| ~~T6.5.4~~ | Brise-glace (reporté) | « Une seule phrase, poser des questions » — mécanique exacte ? | ❓ Q2 |
| ✅ T6.5.5 | Cadavre exquis | Chacun dessine une partie d'un personnage en ne voyant que le bas du dessin précédent ; résultat assemblé verticalement. | ✅ compris |
| ✅ T6.5.6 | Complément → « Gribouillis » (gribouillis de départ tiré au hasard) | On commence par quelques traits, le suivant complète/interprète. | ✅ compris (qui fait les traits de départ ? joueur ou aléatoire ❓) |
| ✅ T6.5.7 | Chef-d'œuvre → « Atelier libre » | Un seul tour, un seul dessin, sans limite de temps. | ✅ compris |
| ✅ T6.5.8 | Histoire → « Histoire à la chaîne » | Écriture seule : chacun continue l'histoire en ne voyant que la phrase précédente. | ✅ compris |
| ~~T6.5.9~~ | Pièce manquante (reporté) | « Dessin pas fini, chaque tour une partie est ajoutée et une autre perdue » — qu'est-ce qui est perdu exactement ? | ❓ Q2 |
| ~~T6.5.10~~ | Secret (reporté) | Comme Normal, mais les dessins/phrases sont cachés pendant la partie — on dessine à l'aveugle ? | ❓ Q2 |
| ✅ T6.5.11 | Co-op → « Fresque à relais » | À partir d'une phrase, chaque joueur ajoute sa contribution au même dessin. | ✅ compris |
| ~~T6.5.12~~ | Score (reporté) | Un point quand le sens est conservé — qui juge (vote des joueurs, l'auteur de la phrase) ? | ❓ Q2 |
| ~~T6.5.13~~ | Sandwich (reporté) | Description non visible sur la capture. | ❓ Q2 |
| — | Modes ❓ ci-dessus et suite de la liste | **Reportés** : non implémentés pour l'instant. | ⏸ |

### Phase 7 — Finitions
- ✅ **T7.1** Galerie locale « Mes dessins » : plusieurs dessins avec miniatures, ouvrir, renommer, dupliquer, supprimer, importer un projet.
- ✅ **T7.2** Sons synthétisés (tours de jeu, chrono, album, discussion, arrivées) et animations, désactivables (Réglages ; animations réduites suivant le système par défaut).
- ✅ **T7.3** Performances : cache des calques pendant le dessin (×2,3 plus fluide sur une toile 4000×3000 à 8 calques), résolution d'écran plafonnée à 2×, pages chargées à la demande. Testé sur Chromium (ordinateur, téléphone et tablette émulés) ; tests sur vrais appareils Android / iOS à faire de ton côté.
- ✅ **T7.4** Accessibilité (audit axe-core sans erreur : contrastes, titres, libellés, structure) ; site installable (PWA) et utilisable hors ligne pour le dessin libre et la galerie.

### Phase 8 — Comptes et réseau social (facultatif pour l'utilisateur)
- ✅ **T8.1** Comptes pseudo + mot de passe (sans e-mail) ; question secrète choisie à l'inscription pour réinitialiser le mot de passe (5 essais ratés → blocage 15 min). Script `supabase/social.sql`.
- ✅ **T8.2** Profil : nom affiché, bio, avatar importé (photo recadrée) ou dessiné ; avatar visible aussi dans les salles et les jeux.
- ✅ **T8.3** Amis : recherche par pseudo, demandes envoyées/reçues, retirer.
- ✅ **T8.4** Messages entre amis en direct, groupes (créer, renommer, ajouter/retirer des membres, quitter), non-lus et badges.
- ✅ **T8.5** Fil de dessins : partager depuis la galerie (visible par les amis + discussions choisies), j'aime, commentaires, page profil `#/u/<pseudo>`.
- ✅ **T8.6** Test de bout en bout (2 comptes : inscription, amis, messages, groupe, mot de passe oublié).

### Phase 9 — Interface façon réseau social de console (style inspiré, visuels originaux)
Choix : couleur principale verte vive (teinte propre au site), barre de navigation **à gauche** (aussi sur téléphone), salons publics **oui**.
- ✅ **T9.1** Base visuelle : fond clair quadrillé de carrés arrondis, cartes blanches très arrondies, bandeaux en dégradé à damier, thème sombre.
- ✅ **T9.2** Barre latérale gauche : Mon profil, Fil d'activité, Salons, Créer (dessin/toile/jeux), Messages, Notifications, Retour ; badges.
- ✅ **T9.3** Accueil « place publique » : tuiles brillantes des modes, Bouilles des amis qui se baladent, bulles avec leurs derniers dessins.
- ✅ **T9.4** Fil d'activité : avatar à gauche, carte-bulle (pseudo, « il y a 3 min », dessin/texte), « Ouais ! » + commentaires, bouton flottant « Publier ».
- ✅ **T9.5** Publications texte ou petit dessin fait sur place (SQL : image facultative + texte).
- ✅ **T9.6** Profil : en-tête (Bouille, nom, @pseudo, bio, amis), onglets Publications / Ouais.
- ✅ **T9.7** Notifications (demandes d'ami, Ouais, commentaires, groupes) — table + déclencheurs SQL.
- ✅ **T9.8** Salons publics par thème : à la une, nouveaux, favoris ; signaler + modération.
- ✅ **T9.9** Harmonisation des autres pages (les éditeurs de dessin ne changent pas).

### Phase 10 — Créateur de « Bouille » (personnage, buste ou corps entier)
- ✅ **T10.1** Moteur SVG en couches : visage, teint, coiffure avant/arrière, sourcils, yeux, nez, bouche, oreilles, barbe, moustache, lunettes, joues/rides, corps + vêtement ; réglages taille/hauteur/écart/rotation/miroir ; Bouille = petit JSON.
- ✅ **T10.2** Bibliothèque de parties (≈ 12 visages, 40 coiffures, 30 yeux, 20 sourcils, 15 nez, 25 bouches, barbes, moustaches, lunettes) + palettes.
- ✅ **T10.3** Écran de création : grand aperçu à gauche (légère rotation de caméra), onglets + grille d'icônes à droite, curseurs, annuler/rétablir, « Au hasard » ; vue buste ou corps entier.
- ✅ **T10.4** Peinture sur le visage : éditeur pixel 256×256 avec grille, aperçu en direct, palette verticale, symétrie ; copier la peinture d'un ami, retirer.
- ✅ **T10.5** Étape « Crée ta Bouille » à l'inscription ; modifiable depuis le profil ; aussi possible sans compte (gardée sur l'appareil).
- ✅ **T10.6** Expressions (neutre, contente, surprise, triste) utilisées dans le fil, les jeux et l'accueil.
- ✅ **T10.7** Stockage : colonne `bouille` (JSON) dans `profiles` (`social-2.sql`), peintures en PNG dans le bucket `avatars`, image de la Bouille comme avatar.

Ordre : T9.1–T9.2 → T10.1–T10.3 → T10.5, T9.4, T9.6 → T10.4 → T9.3 → T10.6, T9.5, T9.7, T9.9 → T9.8.

### Phase 11 — Améliorations
- ✅ **T11.1** Audit : contrastes (accessibilité), pas de débordement sur téléphone, README d'installation.
- ✅ **T11.2** « Publier… » directement depuis l'éditeur (menu Fichier, panneau Fichier sur mobile, Ctrl+Maj+P).
- ✅ **T11.3** Défis de la semaine dans le salon « Défis du moment » (un thème par semaine, semaines précédentes). Script `social-5.sql`.
- ✅ **T11.4** Humeur choisie en publiant : la Bouille de l'auteur prend l'expression choisie dans le fil.
- ✅ **T11.5** Second audit d'ergonomie et de fonctionnement (téléphone, tablette, ordinateur) et corrections : toile entière entre les barres sur téléphone, lobby avec « Lancer » toujours visible, fenêtres qui se ferment avec Échap, atelier lisible à 1024 px… Détail et reste à faire : [docs/AUDIT-ERGONOMIE.md](docs/AUDIT-ERGONOMIE.md).
- ✅ **T11.6** Reste à faire de l'audit n° 2 : fenêtre maison à la place de `confirm`/`alert`/`prompt`, toile partagée cadrée sous la pastille de salle, « Retour » de l'atelier vers la page d'origine, galerie sur deux colonnes sur téléphone, Échap annule un filtre ; écrans connectés testés avec des comptes de test sur une base Supabase locale.

### Phase 12 — Bouille en 3D (three.js)
- ✅ **T12.1** Tête en volume (profil = forme du visage 2D), traits du visage plaqués (expressions, peinture), oreilles, lunettes, corps (cou, torse, bras, mains, jambes, chaussures ; grandeur, carrure), rotation au doigt, choix 2D / 3D dans le créateur. Cheveux provisoires.
- ✅ **T12.1b** Corps modélisé dans Blender (`tools/blender/build_body.py` → `public/models/bouille-body.glb`) : une seule pièce, cou fixe, formes Grandeur / Carrure (réglage plus marqué), couleurs par zone.
- ✅ **T12.1c** Peinture sur 4 zones (visage, arrière de la tête, corps devant, dos), au choix sur une feuille 2D ou directement sur le modèle 3D.
- ✅ **T12.2** Les 24 coiffures en 3D (`src/bouille/hair3d.ts`) : surfaces sculptées (mèches en relief, franges et pointes découpées, raies), volumes (chignons, couettes, queue, pointes, crête, afro).
- ✅ **T12.1d** Calques 2D façon « feuille » (devant / derrière la tête et le corps) : le dessin dépasse de la silhouette ; peinture 3D en plein écran sur téléphone.
- ✅ **T12.3** Images 3D de la Bouille partout (place de l'accueil, fil, salles, jeux, barre de gauche, avatar du compte), rendues par un moteur 3D partagé et mises en cache ; dessin 2D en attendant ou sans 3D.
- ✅ **T12.4** Pièces 3D tirées des planches Meshy (`tools/meshy/extraire.py` → `public/models/bouille3`, `src/bouille/bouille3.json`) : 12 formes de tête (cartes radiales) avec leurs oreilles, 24 coiffures, 12 lunettes, 8 barbes (dont 2 de trois jours), 5 moustaches. Chaque pièce suit la forme de tête choisie. 12 yeux 2D d'après `docs/bouille-refs/yeux.webp` (`src/bouille/eyes.ts`), communs au dessin 2D et au visage 3D. Lunettes, barbes, moustaches 2D redessinées d'après la 3D. Bouilles v1 reprises (modèle le plus proche). L'ancien moteur (tête calculée, `hair3d.ts`, `bouille-body.glb`) est retiré : tout passe par `v2.ts`.
- ✅ **T12.5** Grandeur et Carrure en 3D (`BouilleV2.bodyShape`) : mêmes crans que le dessin 2D ; le corps s'allonge sous les épaules, mains et chaussures gardent leur taille, la carrure élargit le torse et écarte bras et jambes. La peinture et les calques du corps suivent ; les guides de dessin restent calés sur le corps d'origine.
- ✅ **T12.6** Chaque réglage du créateur a un effet (contrôle automatique de tous les modèles, couleurs et réglages, en 2D et en 3D) : 10 nez en 3D (`NOSES` dans `v2.ts`), 10ᵉ nez 2D, position (hauteur, écart) de tous les détails, détails près des yeux visibles en 3D, masque 2D valide ; l'éditeur cache les réglages sans effet (partie absente, bouche sans lèvres, yeux fermés). Tests : SVG valides, chaque réglage change le dessin.

### Phase 13 — Venir d'une autre appli, l'école et Discord
- ✅ **T13.1** Galerie protégée : stockage persistant demandé au navigateur et rappel de sauvegarde.
- ✅ **T13.2** Premier lancement « Tu viens de quelle appli ? » (Procreate, Ibis, Krita, Photoshop…) : interface, raccourcis et gestes réglés en conséquence ; raccourcis personnalisables ; page « Où est l'outil X ? » (`#/tools`).
- ✅ **T13.3** Export et import PSD avec les calques.
- ✅ **T13.4** Inclinaison du stylet ; toiles plus grandes selon la mémoire de l'appareil ; rendu plus rapide (cache des calques différé, copie de sauvegarde du trait par tuiles). Pas de WebGL : Canvas 2D est déjà accéléré par la carte graphique, le vrai gain viendrait de pinceaux sur la carte graphique (chantier à part).
- ✅ **T13.5** Publier une image ou une vidéo faite ailleurs (onglet « Fichier », partage depuis le téléphone vers le site installé, métadonnées retirées) — `social-11.sql`.
- ✅ **T13.6** Partager la partie en vidéo (MP4/WebM) ou en GIF, format vertical pour Instagram / TikTok, sans marque.
- ✅ **T13.7** Mode classe (`#/class`) : le prof ouvre une classe, les élèves entrent avec un code et leur prénom, sans compte ; consigne, minuteur, pause, mosaïque en direct, dessin montré à la classe, dessins ramassés en .zip.
- ✅ **T13.8** Défi du jour en plus du défi de la semaine — `social-12.sql`.
- ✅ **T13.9** Commande Discord `/dessin` (fonction `supabase/functions/discord`, voir `docs/DISCORD.md`). Reste à faire : l'Activité Discord (jeu dans la fenêtre de Discord).

### Phase 14 — Pinceaux au niveau de Krita et de Paint
Inventaire complet et ce qui reste à faire : [docs/PINCEAUX.md](docs/PINCEAUX.md).
- ✅ **T14.1** Moteur : mode de fusion du pinceau, accumulation / lavis, variation de couleur (teinte, saturation, luminosité), mélange vers la couleur 2, vitesse → taille / opacité, peinture qui s'épuise, aérographe, pointe retournée au hasard, pixel net, stabilisateur « corde », textures (toile, rugueux, lignes, points), pointes carrée, crayon gras et depuis une image ou le dessin.
- ✅ **T14.2** Moteurs Croquis (fils) et Tampon de duplication ; symétrie radiale (mandala, flocon) ; Maj+clic = ligne droite depuis la fin du trait.
- ✅ **T14.3** Pinceaux de Paint (crayon pixel, plume calligraphique, aérographe, huile, crayon gras, marqueur, crayon naturel, aquarelle) et nouveaux préréglages façon Krita.
- ✅ **T14.4** Réglages du pinceau rangés en sections, les mêmes sur ordinateur et sur téléphone.
- ✅ **T14.5** Les 23 formes de Paint (courbe, étoiles, flèches, bulles, cœur, éclair…), contour + fond couleur 2, contour et fond texturés au pinceau ; clic droit = couleur 2 dans le style Paint.

### Ordre conseillé
`Phase 0 → Phase 1 (T1.1–T1.6) → Phase 3 (mobile) et Phase 2 (desktop) en parallèle → Phase 4 → Phase 5 → Phase 6 → reste de la Phase 1 → Phase 7`.
Ainsi tu as très vite une appli de dessin utilisable sur téléphone, puis la toile partagée, puis les jeux.

---

## 4. Questions ouvertes

- **Q2 — Modes de jeu** : règles des modes reportés (Imitation, Brise-glace, Pièce manquante, Secret, Score, Sandwich) et onglet **Personnalisations**. Je peux aussi proposer des règles à valider.

Questions tranchées (décision prise et réalisée) :
- **Q1 — Multijoueur** : Supabase (temps réel, comptes facultatifs, sauvegarde des salles).
- **Q3 — Limites** : 8 joueurs par salle ; toile partagée 4000×3000 par défaut, agrandissable par l'hôte.
- **Q4 — Langues** : français et anglais.
- **Q5 — Joueurs** : pseudo + Bouille (personnage créé dans l'appli), comptes facultatifs.
- **Q6 — Nom** : DrawingTogether ; couleur principale verte vive (Phase 9).
- **Q7 — Salles** : privées par code / lien / QR avec mot de passe possible ; salons publics par thème.
- **Q8 — Technique** : Vite + TypeScript + Svelte.
- **Q9 — Adresse** : GitHub Pages (`https://<pseudo>.github.io/DrawingTogether/`), plus les applis Android et iOS.
- **Q10 — Toile partagée** : un calque par joueur, sauvegarde en ligne par l'hôte.
- **Q11 — Bureau** : les deux interfaces, Krita par défaut.
- **Q12 — Pinceaux** : catégories crayon, croquis, peinture, aérographe, fondu, décoration, gomme.
- **Q13 — Dessin pendant les jeux** : éditeur simplifié par défaut, bouton vers l'éditeur complet.
