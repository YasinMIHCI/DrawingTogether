# Audit d'ergonomie — DrawingTogether

Décembre 2026. Parcours de tous les écrans sur téléphone (iPhone 13, 390 px) et sur ordinateur (1280 px), sans compte
puis avec le code ; contrôle automatique d'accessibilité (axe-core, WCAG 2 A/AA). Les écrans réservés aux comptes
(fil, amis, messages…) n'ont été vus que dans leur état « non connecté ».

Priorités : **P1** gêne réelle ou bloquante · **P2** friction fréquente · **P3** finition.

## Déjà corrigé dans ce lot

| Problème | Correction |
|---|---|
| **Accueil sur téléphone dézoomé** : la carte « invité » sous la place (6 avatars en grille) imposait ~500 px de large, toute la page débordait à droite sur un écran de 390 px. | Grille d'avatars qui rétrécit, colonne principale bornée (`src/components/ProfileCard.svelte`, `src/pages/Home.svelte`). |
| **Les Bouilles cachaient les tuiles** : depuis qu'on peut toucher une Bouille, une Bouille passant devant « Fil » ou « Ma Bouille » volait le tap. | Les tuiles passent toujours devant les Bouilles (`src/ui/home/Plaza.svelte`). |

## P1 — à traiter en premier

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

## P2 — frictions fréquentes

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

## P3 — accessibilité et finitions (axe-core)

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

## Ce qui marche bien

- Identité visuelle forte et cohérente (bandeaux verts, tuiles en verre, Bouilles 3D partout).
- Les textes de compte rassurent (« Le compte est facultatif »), les choix de langue/thème/animations réduites sont
  clairs et respectés.
- Galerie : état vide accueillant avec un appel à l'action unique.
- Contrastes des textes revus (couleurs `--*-text` ≥ 4,5:1) ; aucune erreur axe sur la plupart des pages.

## Ordre conseillé

1. Navigation téléphone (1, 9) — c'est elle qui change le plus la sensation de l'app.
2. Parcours « rejoindre avec un code » (4, 3, 15) — le chemin le plus court vers le dessin à plusieurs.
3. Invités (2) puis découverte des gestes (6).
4. Éditeur de Bouille (5, 7, 13) et le reste.
