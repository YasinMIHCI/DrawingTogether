# Audit d'ergonomie — DrawingTogether

## Audit n° 3 — 11 décembre 2026 : messages, publications et avatars sur téléphone

Parti de deux captures d'écran sur téléphone (profil d'un membre au pseudo long, publication avec ses commentaires).

**Méthode.** Base Supabase locale (jamais celle de production) remplie de données pièges : pseudo de 17 lettres, pseudo
et nom affiché de 20 et 40 « W » (la lettre la plus large), titres, textes, commentaires, messages et liens sans aucune
espace, texte `<script>…</script>`, Bouille enregistrée en 3D, réponse à une publication, groupe au nom très long.
Détecteur automatique de **tout élément qui sort de la boîte de son parent** (pas seulement de l'écran), sur 19 pages ×
4 largeurs (360, 390, 820, 1280 px) × 3 comptes, commentaires ouverts.

### Corrigé

| Prio | Problème constaté | Correction |
|---|---|---|
| **P1** | **Carte de publication qui déborde** (image, commentaires, « Envoyer » et drapeau sortaient à droite de la carte dès qu'on ouvrait les commentaires). La bulle était une grille sans largeur de colonne : sa colonne s'élargissait au contenu (largeur naturelle du champ de commentaire + bouton, mot très long). | Colonne bornée à la bulle (`grid-template-columns: minmax(0, 1fr)`), champ de commentaire qui ne force plus de largeur, coupure des mots trop longs dans toute la bulle (`src/ui/social/PostCard.svelte`). |
| **P1** | **Pas la même Bouille partout** : le profil, les commentaires, les messages, les amis, les notifications, le compte et les bulles de message montraient la **capture PNG** prise à l'enregistrement de la Bouille (parfois en 3D, parfois d'une ancienne version), alors que les publications et le menu dessinaient la Bouille en direct (en 2D par défaut). À l'inverse, une photo choisie comme avatar était remplacée par la Bouille dans les publications et les parties. | Une seule règle, dans `PlayerAvatar` : la photo ou le dessin importé s'il y en a un, sinon la Bouille dessinée en direct (2D ou 3D selon le réglage de celui qui regarde), sinon un avatar dessiné (varié selon le membre au lieu de toujours le même). Les profils sont toujours lus avec leur Bouille (`src/social/api.ts`), et ce composant sert sur toutes ces pages ; bouton « Ouais ! » et choix de l'humeur passent aussi par le rendu commun. Règle testée (`src/social/avatarRule.ts`, `tests/social.test.ts`). |
| **P2** | **Pseudo coupé au milieu** en haut du profil (« NordinezLaMergu / ez ») ; un pseudo sans espace (« @wwww… ») élargissait même la page. | Colonne du panneau bornée, pseudo long un peu plus petit, avatar de 72 px sur téléphone ; la coupure reste le dernier recours (`src/pages/Profile.svelte`). |
| **P2** | **Drapeau « Signaler » seul à gauche** sur une deuxième ligne. | Signaler / masquer / supprimer groupés et toujours collés à droite, même renvoyés à la ligne. |
| **P2** | **Date d'une publication qui sortait de la carte** (« il y a 1 minute » écrasé par l'étiquette du pseudo). | La date ne rétrécit plus : c'est le pseudo qui se termine par « … ». |
| **P2** | Même défaut ailleurs : **notifications** (pseudo sans espace), **dessin partagé dans une discussion** (sous le bouton « … »), **nom d'expéditeur** très long dans un groupe, **titre** de publication sans espace, **bulle de la place** d'accueil (mot coupé net), listes de la page Publication et de la modération ; sur ordinateur, **colonne de droite** (défis, amis) élargie par un ami au nom très long : la page faisait 1730 px de large. | Colonnes bornées, `overflow-wrap: anywhere` ou « … » selon le cas (`Notifications`, `Messages`, `Plaza`, `Post`, `Moderation`, `SocialAside`). |
| **P3** | Lien vers une discussion dont on ne fait plus partie : « Problème de connexion, réessaie. » | « Cette discussion n'existe plus, ou tu n'en fais plus partie. » (`conversationInfo`, `Messages`). |

**À noter.** Le texte `<script>alerte('dz');</script>` visible sur la capture est affiché tel quel, comme du texte : c'est
le comportement voulu (Svelte échappe tout texte saisi), rien n'est exécuté.

## Audit n° 2 — 10 décembre 2026

Refait après les ajouts de décembre (messagerie complète, glisser entre onglets, Bouilles 3D, Web Push…).

**Méthode.** Les 18 écrans parcourus automatiquement sur téléphone (iPhone 13, 390 px), tablette (820 px) et ordinateur
(1280 px) : erreurs console, débordements horizontaux, contrôle axe-core (WCAG 2.1 A/AA + bonnes pratiques). Puis de
vrais parcours au doigt, à la souris et au clavier : dessiner, annuler, ouvrir chaque panneau, retrouver le dessin dans la
galerie ; créer une toile partagée sur ordinateur et la rejoindre depuis un téléphone (le trait de l'invité arrive bien
chez l'hôte) ; créer une partie ; remplir l'inscription ; menus, raccourcis et fenêtres de l'atelier à 1024, 1280 et
1440 px, styles « Complète » et « Simple ». Les écrans réservés aux comptes (fil, messages, amis, profil…) ont été relus
dans le code : aucun compte de test n'a été créé dans la base Supabase de production.

**Résultat après corrections** : 0 erreur axe, 0 débordement, 0 erreur ni avertissement console sur les 54 combinaisons
écran × appareil ; `svelte-check` sans avertissement ; 106 tests (dont 2 nouveaux sur le cadrage de la toile).

### Corrigé

| Prio | Problème constaté | Correction |
|---|---|---|
| **P1** | **Toile cachée sous les outils sur téléphone et tablette.** La toile était ajustée à tout l'écran : le haut passait sous la barre (Retour, Annuler, Publier) et environ un tiers du bas sous les curseurs et la barre d'outils. Il fallait déplacer la toile pour voir le bas de son dessin (même chose dans la toile partagée). | L'éditeur connaît la zone recouverte (`Editor.fitInsets`), mesurée par l'interface mobile ; la toile s'affiche entière entre les barres, à l'ouverture comme avec « Ajuster » (`src/engine/editor.ts`, `src/ui/mobile/MobileUI.svelte`, test `tests/fitInsets.test.ts`). |
| **P1** | **Lobby : « Lancer la partie » / « Ouvrir la toile » à trois écrans de défilement** sur téléphone, après 7 cases « Vide », la liste des modes (qui défilait elle-même dans la page) et les réglages de l'hôte. | Barre d'actions collée en bas de l'écran (Quitter · Lancer), places libres regroupées en une case « 7 places libres », liste des modes sans défilement imbriqué sur téléphone (`src/ui/room/RoomLobby.svelte`, `src/ui/games/ModePicker.svelte`). |
| **P1** | **Page blanche si une page ne se charge pas** (connexion coupée, ou ancien onglet ouvert pendant qu'une nouvelle version du site est publiée : ses fichiers n'existent plus). | Message « Cette page n'a pas pu se charger… » avec un bouton Recharger (`src/App.svelte`). |
| **P2** | **Échap ne fermait aucune fenêtre** (raccourcis clavier, nouveau dessin, publier, taille de la toile, texte, avatar, messagerie…) ; le focus clavier n'entrait pas dans la fenêtre et Tab partait derrière. | Action commune `use:modal` : focus dans la fenêtre, Tab qui y reste, Échap qui ferme sans déclencher les raccourcis de l'atelier, focus rendu au bouton d'origine (`src/lib/modal.ts`, appliquée aux 16 fenêtres). Échap referme aussi les panneaux de l'atelier mobile (tablette avec clavier). |
| **P2** | **Atelier à 1024 px : menus chevauchés** par les boutons d'atelier (« Filtres », « Affichage », « Aide » passaient sous les icônes) ; **barre d'options coupée** à droite jusqu'à 1314 px, sans indice qu'elle défile (le bouton de symétrie Haut-bas était invisible à 1280 px). | Sous 1200 px, « Télécharger » et « Mes dessins » en icônes (nom en info-bulle), menus resserrés, la rangée passe à la ligne au lieu de se chevaucher ; la barre d'options passe à la ligne au lieu de cacher des réglages (`AppActions`, `MenuBar`, `KritaUI`, `ToolOptionsBar`). |
| **P2** | **Inscription sur téléphone : l'erreur apparaissait en haut de la page**, hors de vue sous le long formulaire (« Les deux mots de passe sont différents »), et rien ne permettait de vérifier ce qu'on tape alors qu'il n'y a pas d'e-mail de secours. | Message juste au-dessus du bouton (et ramené dans la vue) ; case « Afficher le mot de passe » ; pas de majuscule ni de correction automatique dans les mots de passe (`src/pages/Account.svelte`). |
| **P2** | **Deux aides de première visite en même temps** sur l'accueil (bulles « Premiers pas » et astuce « Touche une Bouille ») qui se recouvraient sur téléphone. | L'astuce de la place attend la fin des bulles (`src/lib/onboarding.svelte.ts`). |
| **P2** | **Sélecteur 2D / 3D sur le nom de la tuile « Mes dessins »** (téléphone). | Placé en haut à gauche de la place, hors des tuiles (`src/ui/home/Plaza.svelte`). |
| **P2** | **Publication supprimée depuis sa page : `history.back()`** pouvait faire sortir du site quand on y était arrivé par une notification. | Retour au fil (`src/pages/Post.svelte`). |
| **P3** | Profil, publication et salon : **page vide pendant le chargement** ; un compteur indisponible bloquait l'affichage du profil. | « Chargement… », profil affiché même sans compteurs. |
| **P3** | Sans compte : profil, publication et salon **sans titre de page** (h1) ; onglets « Tous / ★ Favoris » affichés pour rien. | Titre et texte d'accueil adaptés (`RequireAccount heading/topic`) ; onglets cachés sans compte. |
| **P3** | **Boutons dans le titre `h1`** (Salons : « Salons Tous ★ Favoris » ; Messages ; Notifications) : les lecteurs d'écran lisaient les boutons comme titre. | Bandeau `div.band` avec le `h1` dedans (`src/app.css`). |
| **P3** | Toile partagée : « Sauvegarde supprimée » affiché en **rouge comme une erreur** ; une image illisible à l'import échouait sans rien dire. | Message d'information vert ; « Impossible de lire cette image ». |
| **P3** | Galerie (ordinateur) : « ✏️ Continuer » coupé sur deux lignes. | Bouton sur une ligne, cartes un peu plus larges. |
| **P3** | Contraste insuffisant de « Passer » dans les bulles (blanc à 85 %) ; sous-titres de l'éditeur de Bouille en `h3` sans `h2` ; titre d'onglet absent sur « Tester mon stylet » ; avertissement Svelte `assignment_value_stale` à chaque page (`src/lib/screen.svelte.ts`) ; « Tout effacer » des notifications sans gestion d'erreur. | Corrigés. |

### Reste à faire de l'audit n° 2 — corrigé le 11 décembre 2026

| Problème | Correction |
|---|---|
| **Fenêtres du navigateur** (`confirm`, `alert`, `prompt`) pour 26 actions : supprimer un dessin, un message ou une publication, exclure un joueur, retirer un ami, quitter un groupe, publier sans compte, renommer une palette, copier un lien… Elles avaient l'air étrangères au site et austères dans l'appli Android/iOS. | Fenêtre maison commune (`src/lib/dialog.svelte.ts` : `ask`, `tell`, `askText`, `showCopy` ; affichée par `src/components/DialogHost.svelte`). Le bouton dit l'action (« Supprimer », « Retirer », « Quitter le groupe »…) ; pour une action destructrice il est rouge et le focus part sur « Annuler » ; Échap ou un clic à côté annule ; « Copier » pour les liens à partager. Plus aucun appel natif dans le code. |
| **Toile partagée** : la pastille de la salle (code, joueurs, discussion) recouvrait ~50 px du haut de la toile. | La page dit à l'atelier quelle hauteur la pastille recouvre (`coverTop`) ; « Ajuster » et l'ouverture cadrent la toile en dessous, sur téléphone comme sur ordinateur (`src/pages/Shared.svelte`, `src/ui/EditorView.svelte`, `MobileUI`). |
| **« Retour » de l'atelier** menait toujours à l'accueil. | Le routeur retient d'où l'on vient (`router.from`) ; le bouton ramène à cette page et la nomme (« Mes dessins », « Fil », « Retour : Mes dessins » en info-bulle), sinon à l'accueil (`src/lib/backTarget.ts`, test dans `tests/router.test.ts`). Le menu Fichier garde « Retour à l'accueil ». |
| **Galerie sur téléphone** : un dessin par ligne. | Deux colonnes sous 520 px ; « Continuer » et « Publier » l'un sous l'autre, « Renommer / Dupliquer / Supprimer » en icônes (nom en info-bulle et pour les lecteurs d'écran). |
| **Fenêtre flottante d'un filtre** : Échap ne l'annulait pas. | Échap annule l'aperçu sur ordinateur (même avec le curseur dans un champ de la fenêtre) et sur téléphone (le panneau se ferme) (`src/engine/editor.ts`, `Dialogs.svelte`, `MobileUI`). |
| **Écrans connectés jamais testés en vrai.** | Testés avec 3 comptes sur une base Supabase **locale** (Docker, scripts SQL du dépôt) ; la base de production n'a reçu aucune requête (coupée dans le navigateur de test). Voir ci-dessous. |

**Écrans connectés.** Parcours testés entre un téléphone et un ordinateur : inscription, mauvais mot de passe puis
connexion, demande d'ami et acceptation, notification, message privé reçu en direct avec « Vu », suppression d'un
message, groupe à trois puis « Quitter le groupe », dessin publié depuis l'atelier, « Ouais ! » et commentaire (avec
leurs notifications), profils, salons, signalement puis page Modération, « Tout effacer » des notifications,
suppression d'une publication. Tout fonctionne. Passage automatique connecté (14 pages × 3 appareils) : 0 erreur axe,
0 débordement, 0 erreur console. Corrigé au passage :

- **Page d'une publication sans titre** (`h1`) : bandeau « Publication » avec un lien « ← Fil » (on y arrive souvent
  par une notification).
- **Champ de message écrasé sur petit téléphone** : à 320 px il ne restait que 65 px pour écrire. Sous 420 px, dessin,
  photo et émojis sont rangés derrière un bouton « ＋ » ; texte d'aide plus court (« Ton message… »).
- **Tester sur une base locale** : `VITE_SUPABASE_URL` et `VITE_SUPABASE_KEY` permettent de lancer le site sur une base
  de test sans toucher à la configuration de production (README, « Tester sur une base locale »).

**Résultat** : 54 combinaisons écran × appareil sans compte et 42 avec compte, sans erreur axe, débordement ni erreur
console ; `svelte-check` sans avertissement ; 107 tests.

---

## Audit n° 1 — 1er décembre 2026

Décembre 2026. Parcours de tous les écrans sur téléphone (iPhone 13, 390 px) et sur ordinateur (1280 px), sans compte
puis avec le code ; contrôle automatique d'accessibilité (axe-core, WCAG 2 A/AA). Les écrans réservés aux comptes
(fil, amis, messages…) n'ont été vus que dans leur état « non connecté ».

Priorités : **P1** gêne réelle ou bloquante · **P2** friction fréquente · **P3** finition.

### Déjà corrigé dans ce lot

| Problème | Correction |
|---|---|
| **Accueil sur téléphone dézoomé** : la carte « invité » sous la place (6 avatars en grille) imposait ~500 px de large, toute la page débordait à droite sur un écran de 390 px. | Grille d'avatars qui rétrécit, colonne principale bornée (`src/components/ProfileCard.svelte`, `src/pages/Home.svelte`). |
| **Les Bouilles cachaient les tuiles** : depuis qu'on peut toucher une Bouille, une Bouille passant devant « Fil » ou « Ma Bouille » volait le tap. | Les tuiles passent toujours devant les Bouilles (`src/ui/home/Plaza.svelte`). |

### P1 — à traiter en premier

> **Appliqué (décembre 2026)** : les 5 points ci-dessous sont corrigés.
> 1. Téléphone : barre d'onglets en bas (Accueil, Fil, Messages, Moi, Plus) et panneau « Plus » pour le reste ; plus de
>    bouton « Retour » sur téléphone (`src/components/Sidebar.svelte`, variable CSS `--tab-h`).
> 2. Sans compte : chaque écran social explique ce qu'il apporte, avec « Créer un compte » (ouvre directement
>    l'inscription), « Se connecter » et un chemin sans compte (`src/ui/social/RequireAccount.svelte`).
> 3. et 4. Toile partagée / Jeux / accueil : la carte « Ton profil » est remplacée par une ligne « Tu joues en tant
>    que … » ; la Bouille sert d'avatar, le visage emoji n'est plus qu'un secours replié ; Rejoindre arrive tout de
>    suite, et cliquer sans pseudo met le champ en avant au lieu d'un bouton grisé (`src/components/IdentityRow.svelte`).
> 5. Éditeur de Bouille : « ✓ Enregistrer » seul en action principale, « ✕ Annuler » discret.

1. **La barre latérale mange l'écran du téléphone.** Sur 390 px, la barre fait 76 px (20 % de la largeur) ; la place
   n'a plus que 282 px et les tuiles, les Bouilles et les cartes sont serrées. Les 9 entrées + « Retour » ne tiennent
   pas en hauteur sur les petits téléphones. → Sur téléphone, passer à une **barre d'onglets en bas** avec 4–5 entrées
   (Accueil, Dessiner, Fil, Messages, Plus…) et ranger le reste (Communautés, Galerie, Notifications, Réglages) derrière
   « Plus ».
2. **Cinq écrans en impasse sans compte.** Fil, Communautés, Amis, Messages et Notifications n'affichent qu'un
   « Connecte-toi » générique, alors qu'ils sont dans la navigation principale. → Pour un invité : soit les regrouper
   sous une seule entrée « Social », soit montrer un aperçu (exemple de fil, défi de la semaine, ce qu'on gagne à créer
   un compte) avec le bouton d'inscription. Le fil le fait déjà à moitié (bandeau du défi) : c'est la bonne direction.
3. **Deux identités qui se concurrencent.** Sur « Toile partagée » et « Jeux », on demande un pseudo, puis « Créer ma
   Bouille », puis un **avatar emoji** (12 visages). La Bouille est maintenant l'identité du site partout ailleurs (place,
   fil, salles) : l'avatar emoji devient un doublon déroutant. → Utiliser la Bouille comme avatar ; l'emoji seulement en
   secours tant qu'aucune Bouille n'existe.
4. **Rejoindre une partie est sous le pli sur téléphone.** Sur « Toile partagée » et « Jeux », la carte « Ton profil »
   arrive d'abord ; « Rejoindre » (champ code + bouton) est en bas de l'écran, et « Créer » encore plus bas. Or la
   personne qui arrive avec un code veut juste le taper. → Mettre **Rejoindre / Créer en premier**, le profil replié en
   une ligne (« Tu joues en tant que Léa · Modifier »). Pré-remplir le code s'il est dans le lien.
5. **Éditeur de Bouille : « Terminé » et « Quitter » côte à côte.** Deux boutons de sortie, « － Quitter » coloré comme
   une action positive, sans dire ce qui arrive aux changements (une confirmation n'apparaît qu'au clic). → Un seul
   bouton principal « Enregistrer » ; la sortie sans enregistrer en lien discret « Annuler » (ou une croix).

### P2 — frictions fréquentes

> **Appliqué (décembre 2026)** :
> 6. Astuce à la première visite de la place (toucher, puis rester appuyé), rangée avec « Compris » ou au premier appui long.
> 7. Rangée d'onglets de l'éditeur de Bouille estompée du côté où il en reste ; l'onglet choisi défile dans la vue.
> 8. Titre de l'onglet du navigateur : « Page · DrawingTogether ».
> 9. « Retour » (ordinateur) remonte d'un niveau : publication → fil, salon → salons, profil → amis, conversation → messages.
> 10. Réglages : « Complète / Simple / Tactile », avec une phrase et un petit schéma de chaque disposition.
> 11. Grand écran (≥ 1100 px) : colonne de droite sur Fil, Salons et Notifications (défi de la semaine, amis, raccourcis).
> 12. Dessin sur téléphone : le nom de l'outil s'affiche un instant au-dessus de la barre à chaque toucher.

6. **Gestes de la place invisibles.** Toucher une Bouille (geste) et appui long (fiche) ne sont signalés nulle part.
   → Une bulle d'astuce la première fois (« Touche une Bouille… reste appuyé pour voir sa fiche »), rangée ensuite.
7. **Onglets de l'éditeur de Bouille coupés sans indice** sur téléphone (« Visage, Peinture, Cheveux, Sourcils, Yeu… »).
   → Dégradé ou flèche en bord de rangée pour montrer qu'elle défile ; le bon rôle d'onglets (voir 13).
8. **Titre de l'onglet toujours « DrawingTogether ».** Historique, onglets du navigateur et lecteurs d'écran ne disent
   pas où l'on est. → `document.title = "Fil · DrawingTogether"` à chaque changement de route.
9. **Bouton « Retour » de la barre** : il refait l'historique du navigateur (déjà sur le geste/bouton système du
   téléphone) et peut sortir du site si l'on est arrivé par un lien. → Le retirer sur téléphone, ou le transformer en
   « remonter d'un niveau » (post → fil, conversation → messages).
10. **Réglages : « Bureau — style Krita / style Paint »** parle aux connaisseurs. → Nommer par l'usage : « Complet
    (beaucoup d'outils) », « Simple », « Tactile », avec une petite image de chaque disposition.
11. **Ordinateur : beaucoup de vide.** Les pages sociales sont limitées à 760 px au centre d'un écran de 1280 px+, avec
    la barre à gauche ; le regard fait des allers-retours. → Sur grand écran, une 2ᵉ colonne utile (amis en ligne,
    défi de la semaine, suggestions) plutôt qu'une page plus large.
12. **Outils de dessin sur téléphone uniquement en icônes** (pinceau, gomme, seau, calques) sans libellé ni info-bulle
    au premier lancement. → Libellé sous l'outil actif, ou appui long = nom de l'outil.

### P3 — accessibilité et finitions (axe-core)

> **Appliqué (décembre 2026)** : axe ne signale plus rien sur aucune page (téléphone et ordinateur).
> 13. Éditeur de Bouille : groupe de boutons « pressés » au lieu d'un faux `tablist`, vue 3D avec texte alternatif,
>     page dans un `main` avec un `h1`.
> 14. `h1` sur Messages (sans compte) et sur Dessin (masqué visuellement).
> 15. « Rejoindre » désactivé en gris neutre, avec « Entre le code à 6 caractères donné par l'hôte ».
> 16. Liste « Sur la place » des Bouilles qui ont un profil, invisible à la souris et visible dès qu'on y arrive au
>     clavier ; elle ouvre la même fiche, et le focus revient à sa place à la fermeture.

13. **Éditeur de Bouille** — 1 erreur critique et 3 sérieuses : la rangée `.tabs` a `role="tablist"` sans enfants
    `role="tab"` ; `aria-label` interdit sur l'aperçu `.preview` (div sans rôle) ; la vue 3D `.b3d` a `role="img"` sans
    texte alternatif ; une quinzaine de blocs hors de tout repère (`main`/`region`).
14. **Messages sans `h1`** quand on n'est pas connecté (les autres pages en ont un) ; **Dessin** n'a pas de `h1` du tout.
15. **Bouton « Rejoindre » désactivé** en vert pâle : on le prend pour un bouton actif mal rendu. → Gris neutre + texte
    d'aide (« Entre le code à 6 caractères »).
16. **La place n'est pas utilisable au clavier** : les Bouilles sont décoratives (`aria-hidden`) — normal — mais les
    fiches de profil ne sont accessibles qu'à l'appui long. → Les amis de la place devraient aussi être listés
    (liste « Sur la place maintenant ») ou joignables depuis la page Amis.
17. Cibles tactiles : rien sous 24 px hors cases radio natives ; l'ensemble est correct.

### Ce qui marche bien

- Identité visuelle forte et cohérente (bandeaux verts, tuiles en verre, Bouilles 3D partout).
- Les textes de compte rassurent (« Le compte est facultatif »), les choix de langue/thème/animations réduites sont
  clairs et respectés.
- Galerie : état vide accueillant avec un appel à l'action unique.
- Contrastes des textes revus (couleurs `--*-text` ≥ 4,5:1) ; aucune erreur axe sur la plupart des pages.

### Ordre conseillé

1. Navigation téléphone (1, 9) — c'est elle qui change le plus la sensation de l'app.
2. Parcours « rejoindre avec un code » (4, 3, 15) — le chemin le plus court vers le dessin à plusieurs.
3. Invités (2) puis découverte des gestes (6).
4. Éditeur de Bouille (5, 7, 13) et le reste.
