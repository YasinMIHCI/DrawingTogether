# Lancer une partie depuis Discord (`/dessin`)

Quelqu'un tape `/dessin` dans un salon Discord : le bot répond par un message avec un bouton
**Rejoindre la partie** (lien `#/games/CODE`), et envoie à la personne qui a tapé la commande, à elle seule,
un bouton **Ouvrir la partie (hôte)** (lien `#/games/CODE?host=1`). L'hôte ouvre la partie, choisit le mode
et la lance ; les autres entrent avec le bouton du salon. Rien n'est enregistré côté serveur.

Le bot n'a besoin d'aucune permission dans le serveur Discord (pas de lecture des messages) :
il ne fait que répondre à la commande.

## Installation (une fois, environ 10 minutes)

1. **Discord Developer Portal** → *New Application* (nom : DrawingTogether).
   Noter l'**Application ID** et la **Public Key** (onglet *General Information*).
2. Déployer la fonction Supabase [`supabase/functions/discord`](../supabase/functions/discord/index.ts) :
   ```bash
   supabase secrets set DISCORD_PUBLIC_KEY=<Public Key> APP_URL=https://yasinmihci.github.io/DrawingTogether/
   supabase functions deploy discord --no-verify-jwt
   ```
3. Dans le portail, *General Information* → **Interactions Endpoint URL** :
   `https://<projet>.supabase.co/functions/v1/discord`.
   Discord envoie un test signé à l'enregistrement : il ne passe que si la clé publique est la bonne.
4. Onglet *Bot* → *Reset Token* (à garder secret, il ne sert qu'à l'étape suivante), puis enregistrer la commande :
   ```bash
   DISCORD_APP_ID=<Application ID> DISCORD_BOT_TOKEN=<token> node scripts/discord-register.mjs
   ```
5. Onglet *Installation* : cocher *Guild Install* (scope `applications.commands`) et *User Install*,
   puis ouvrir le lien d'installation pour ajouter l'appli à un serveur (ou à son compte).

## Sécurité

- Chaque requête est vérifiée avec la signature Ed25519 de Discord ; une requête non signée reçoit 401.
- Le jeton du bot ne va **pas** dans la fonction : il ne sert qu'à enregistrer la commande depuis ton ordinateur.
- Le lien d'hôte n'est montré qu'à la personne qui a lancé la commande (message éphémère).

## Pas encore fait : l'Activité Discord

Jouer *dans* Discord (Activité, fenêtre intégrée au salon vocal) demande l'Embedded App SDK, une
correspondance d'adresses (*URL Mappings*) vers le site et vers Supabase, et l'accord de Discord pour
publier l'Activité. C'est un chantier à part ; la commande `/dessin` couvre déjà « créer une partie
depuis Discord » avec un lien.
