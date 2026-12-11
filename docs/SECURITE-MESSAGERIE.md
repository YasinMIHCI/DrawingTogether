# Sécurité de la messagerie — décembre 2026

Revue des règles de la base (RLS), du stockage des photos, des canaux temps réel et de l'affichage des messages.
Chaque attaque a été rejouée avec de faux comptes sur une base Supabase **locale** (jamais la vraie).

## Ce qui protège déjà bien

- **Lire une discussion** : seuls ses membres voient ses messages, ses réactions, sa liste de membres et ses photos
  (stockage privé `messages`, téléchargées avec le compte : aucun lien public). Les nouveaux messages en direct suivent
  les mêmes règles. Les photos sont réenregistrées en JPEG avant l'envoi, ce qui retire leurs métadonnées (lieu GPS…).
- **Écrire** : il faut être membre ; en privé, il faut encore être amis. On ne peut pas envoyer au nom d'un autre, ni
  modifier ou supprimer le message d'un autre. Une photo doit être rangée dans le dossier de la discussion et de son
  auteur.
- **Entrer dans une discussion** : impossible sans y être invité. Même en connaissant son identifiant, déplacer sa propre
  ligne de membre vers une autre discussion est refusé.
- **Affichage** : le texte des messages est affiché comme du texte (pas de HTML) ; seuls les liens `http(s)` deviennent
  cliquables. Les Bouilles des autres passent par un filtre strict avant d'être dessinées.
- **Mot de passe** : 8 caractères au moins, stocké haché par Supabase ; réponse à la question secrète hachée (bcrypt).

## Failles trouvées et corrigées (`supabase/social-10.sql`)

| Faille | Risque | Correction |
|---|---|---|
| Un membre d'un groupe pouvait modifier toute sa ligne de membre, dont son **rôle** | Se nommer propriétaire, puis exclure tout le monde, créateur compris | Seule la colonne `last_read_at` (le « Vu ») se modifie |
| Un membre d'un groupe pouvait modifier toutes les colonnes de la discussion, dont `direct_key` | Bloquer pour toujours la discussion privée de deux autres personnes | Seul le nom du groupe se modifie |
| Joindre une publication à un message (`post_id`) la rendait visible aux membres, sans vérifier que l'expéditeur pouvait la voir | Lire une publication réservée aux amis ou un dessin envoyé en privé à d'autres, en connaissant son identifiant | On ne peut joindre qu'une publication qu'on peut voir |
| Question secrète : 5 essais toutes les 15 minutes | Près de 500 essais par jour pour deviner une réponse simple et prendre le compte (donc ses messages) | Blocages de plus en plus longs : 15 min, 30 min, 1 h… jusqu'à 24 h |

`social.sql`, `social-grants.sql` et `social-7.sql` ont été mis à jour de la même façon : les relancer ne rouvre pas ces
failles. Tests : `supabase/tests/social-10.test.sql` (lancés par `supabase/tests/run.sh`).

**À faire dans Supabase** : SQL Editor → coller `supabase/social-10.sql` → Run.

## Limites connues (pas des failles, mais à savoir)

- **Pas de chiffrement de bout en bout.** Les messages voyagent chiffrés (HTTPS) mais sont lisibles en clair dans la
  base : par le propriétaire du projet Supabase et par Supabase. C'est le cas de la plupart des messageries de sites ;
  le chiffrement de bout en bout demanderait des clés par appareil et rendrait la modération impossible.
- **« … écrit » et « Vu » en direct** passent par un canal temps réel public nommé d'après la discussion. Quelqu'un qui
  connaîtrait l'identifiant d'une discussion pourrait voir qui écrit et quand, ou envoyer de faux « écrit… ». Aucun
  message n'y passe. Pour fermer ce canal : canaux privés de Supabase Realtime (« Realtime Authorization », une règle
  sur `realtime.messages` avec `is_member`) et `private: true` côté site.
- **Question secrète** : une réponse que les proches connaissent (animal, ville…) reste devinable par eux. Conseiller une
  question personnelle ou une réponse inattendue.
- **Pas de signalement d'un message** ni de blocage d'une personne : on peut seulement la retirer de ses amis (elle ne
  peut alors plus écrire en privé) ou quitter le groupe.
