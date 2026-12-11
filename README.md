# DrawingTogether

Site de dessin : dessin libre, toile partagée en temps réel (jusqu'à 8 joueurs), jeux de dessin à plusieurs,
et un petit réseau social (comptes, personnage « Bouille », amis, messages, fil, salons publics).
Pinceaux et formes au niveau de Krita et de Paint : [docs/PINCEAUX.md](docs/PINCEAUX.md).
Plan de développement : [PLAN.md](PLAN.md).

## Développement

```bash
npm install
npm run dev      # serveur local
npm test         # tests unitaires
npm run check    # vérification des types
npm run build    # build de production dans dist/
```

## Mise en ligne (GitHub Pages)

Le workflow `.github/workflows/deploy.yml` construit et publie le site à chaque push sur `main`.
À faire une seule fois : **Settings → Pages → Build and deployment → Source : GitHub Actions**.

## Multijoueur (Supabase)

Le temps réel (salles, toile partagée, discussion) passe par Supabase Realtime : rien à configurer.
Le projet et sa clé publique sont dans `src/net/config.ts`.

La **sauvegarde en ligne des toiles partagées** utilise Supabase Storage. À faire une seule fois :
tableau de bord Supabase du projet → **SQL Editor** → **New query** → coller le contenu de
[`supabase/setup.sql`](supabase/setup.sql) → **Run**. Sans cette étape, tout fonctionne sauf la sauvegarde en ligne.

## Comptes et réseau social (Supabase)

Les comptes sont **facultatifs** (pseudo + mot de passe, sans e-mail ; question secrète pour réinitialiser).
À faire une seule fois dans Supabase :

1. **Authentication → Sign In / Providers → Email** : désactiver **Confirm email**.
2. **SQL Editor** : lancer, dans cet ordre, chaque script (tous peuvent être relancés sans risque) :

| Script | Contenu |
|---|---|
| [`social.sql`](supabase/social.sql) | profils, amis, discussions et groupes, publications, « Ouais ! », commentaires, stockage des avatars et dessins |
| [`social-grants.sql`](supabase/social-grants.sql) | droits d'accès aux tables (déjà inclus à la fin de `social.sql`) |
| [`social-2.sql`](supabase/social-2.sql) | Bouille liée au compte, publications texte, compteurs du profil |
| [`social-3.sql`](supabase/social-3.sql) | notifications |
| [`social-4.sql`](supabase/social-4.sql) | salons publics, favoris, signalements, modération |
| [`social-5.sql`](supabase/social-5.sql) | défis de la semaine, humeur des publications |
| [`social-6.sql`](supabase/social-6.sql) | dessins envoyés en message privé : hors du fil |
| [`social-7.sql`](supabase/social-7.sql) | messages : modifier, supprimer, réactions, photos (stockage privé `messages`) |
| [`social-8.sql`](supabase/social-8.sql) | fil « Global » : publications visibles par tout le monde (les anciennes restent réservées aux amis) |
| [`social-9.sql`](supabase/social-9.sql) | « Dessine ta version » (réponses en dessin), time-lapse GIF publié, abonnements Web Push, sauvegarde de la galerie dans le compte (stockage privé `gallery`) |
| [`social-10.sql`](supabase/social-10.sql) | sécurité de la messagerie : un membre ne peut plus se nommer propriétaire d'un groupe ni bloquer la discussion privée de deux autres personnes, on ne peut joindre à un message qu'une publication qu'on a le droit de voir, blocages plus longs après des réponses fausses à la question secrète (voir [docs/SECURITE-MESSAGERIE.md](docs/SECURITE-MESSAGERIE.md)) |
| [`social-11.sql`](supabase/social-11.sql) | publier une image ou une vidéo faite dans une autre appli (vidéos MP4 / MOV / WebM jusqu'à 50 Mo) ; une publication ne peut plus désigner les fichiers d'un autre compte (une image réservée aux amis restait lisible par ce biais) |
| [`social-12.sql`](supabase/social-12.sql) | défi du jour (un petit sujet par jour, en plus du défi de la semaine) |

Pour nommer un modérateur (page « Modération » dans la barre de gauche) :

```sql
insert into public.moderators (user_id) select id from public.profiles where username = 'pseudo' on conflict do nothing;
```

Le fil a deux onglets : **Global** (tout ce qu'on a le droit de voir : publications publiques, salons, amis) et
**Amis** (moi et mes amis). En publiant, on choisit « Tout le monde » (par défaut) ou « Mes amis ». Tant que
`social-8.sql` n'est pas lancé, les nouvelles publications restent réservées aux amis et le fil Global ne montre
que les salons et les amis.

Une publication signalée 3 fois est masquée automatiquement en attendant la modération.
Le site reste utilisable si un script manque : seules les fonctions concernées affichent un message d'installation.

Les scripts se testent sur une base PostgreSQL vide (jamais la vraie) : `supabase/tests/run.sh "postgresql://…"`
les lance tous avec une imitation minimale de Supabase, puis vérifie les droits (`supabase/tests/*.test.sql`).

**Tester sur une base locale** (comptes de test, sans toucher aux vrais) : avec la
[CLI Supabase](https://supabase.com/docs/guides/local-development) et Docker, `supabase start`, lancer les
scripts ci-dessus sur la base locale (`psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f …`),
puis démarrer le site dessus :

```bash
VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_KEY=<clé publishable affichée par supabase start> npm run dev
```

« … écrit » et « Vu » passent par un canal Realtime *broadcast* par discussion (rien n'est enregistré) ;
« Vu » s'appuie sur `last_read_at`, déjà présent depuis `social.sql`.

### Notifications sur le téléphone (Web Push, facultatif)

Pour prévenir même quand le site est fermé (« Bob a répondu à ton dessin ») :

1. Créer une paire de clés : `npx web-push generate-vapid-keys`.
2. Construire le site avec la clé **publique** : variable `VITE_VAPID_PUBLIC_KEY` (sans elle, l'option est cachée).
3. Déployer la fonction [`supabase/functions/push`](supabase/functions/push/index.ts) avec ses secrets
   (la clé **privée** ne va que là) :
   ```bash
   supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=mailto:… PUSH_WEBHOOK_SECRET=…
   supabase functions deploy push --no-verify-jwt
   ```
4. **Database → Webhooks** : à chaque *Insert* sur `public.notifications`, appeler la fonction `push`
   avec l'en-tête `x-push-secret` = la valeur de `PUSH_WEBHOOK_SECRET`.

Chacun active ensuite « Me prévenir sur cet appareil » dans **Réglages**.

### Lancer une partie depuis Discord (facultatif)

La commande `/dessin` crée une partie et poste le lien dans le salon : voir [docs/DISCORD.md](docs/DISCORD.md)
(fonction [`supabase/functions/discord`](supabase/functions/discord/index.ts) et `scripts/discord-register.mjs`).

## Hors ligne / application

La version publiée enregistre un *service worker* (généré à la construction depuis `src/sw-template.js`) :
le dessin libre et la galerie fonctionnent sans connexion, et le site peut être installé
(« Ajouter à l'écran d'accueil » sur téléphone). La toile partagée et les jeux ont besoin d'Internet.

## Applis Android et iOS

Trois façons d'avoir DrawingTogether sur un téléphone :

| | Android | iPhone / iPad |
|---|---|---|
| **Depuis le site** (rien à payer) | Chrome → menu ⋮ → « Installer l'appli », ou le bouton **Réglages → Application** | Safari → Partager → « Sur l'écran d'accueil » (marche à suivre dans **Réglages → Application**) |
| **Fichier à installer** | APK publié à chaque push sur `main` : [dernière version](https://github.com/YasinMIHCI/DrawingTogether/releases/latest/download/DrawingTogether.apk) | — (Apple n'autorise pas l'installation hors App Store / TestFlight) |
| **Boutiques** | Google Play (compte développeur, 25 $ une fois) | App Store (compte Apple Developer, 99 $/an, et un Mac avec Xcode) |

Les applis sont faites avec [Capacitor](https://capacitorjs.com) : le site construit (`dist/`) est embarqué dans
les projets natifs `android/` et `ios/`. Dans les applis, les exports (PNG, GIF, `.dtproj`) passent par la feuille
de partage du téléphone, les notifications de messages sont des notifications locales, et les liens partagés
pointent vers le site public (`PUBLIC_URL` dans `src/lib/platform.ts`).

```bash
npm run app:sync   # construit le site et le copie dans android/ et ios/
npm run android    # ouvre Android Studio
npm run ios        # ouvre Xcode (Mac uniquement)
npm run app:icons  # régénère icônes et écrans de démarrage depuis le logo
```

Le workflow `.github/workflows/apps.yml` construit l'APK (et vérifie que l'appli iOS compile) à chaque pull request,
et publie l'APK dans les *Releases* à chaque push sur `main`.

### Signer l'APK (recommandé)

Sans clé, l'APK est signé avec une clé de test qui change à chaque construction : il faut alors désinstaller
l'ancienne version avant d'installer la nouvelle. Avec une clé à soi, les mises à jour s'installent par-dessus,
et le même workflow produit aussi le fichier `.aab` demandé par Google Play. À faire une seule fois :

```bash
keytool -genkeypair -v -keystore drawingtogether.jks -alias drawingtogether -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 drawingtogether.jks
```

Puis, dans **Settings → Secrets and variables → Actions** du dépôt, créer : `ANDROID_KEYSTORE_BASE64` (le texte
affiché par `base64`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`drawingtogether`) et `ANDROID_KEY_PASSWORD`.
Garder `drawingtogether.jks` et ses mots de passe en lieu sûr (hors du dépôt) : sans eux, impossible de publier une mise à jour.
Le passage de la clé de test à la vôtre change la signature : désinstaller une dernière fois l'ancienne version, ensuite
les mises à jour s'installent par-dessus (dessins et Bouille gardés sur le téléphone).
