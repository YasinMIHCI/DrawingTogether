-- Fil « Global » : une publication peut être visible par tout le monde, pas seulement par les amis.
-- À lancer une fois dans Supabase → SQL Editor (après les scripts social*.sql précédents). Peut être relancé sans risque.

-- Les publications déjà faites restent réservées aux amis (false) ; le site choisit pour les nouvelles
-- (« Tout le monde » par défaut, modifiable à chaque publication).
alter table public.posts add column if not exists is_public boolean not null default false;

-- Un dessin envoyé seulement en message privé ne peut pas être public
alter table public.posts drop constraint if exists posts_public_not_dm;
alter table public.posts add constraint posts_public_not_dm check (not (is_public and dm_only));

-- Le fil « Global » : les publications les plus récentes de tout le monde
create index if not exists posts_public_idx on public.posts (created_at desc) where is_public and not dm_only;

-- Qui peut voir une publication : l'auteur, la modération ; sinon (si elle n'est pas masquée) tout le monde
-- quand elle est publique ou dans un salon, les amis de l'auteur, les membres des discussions où elle est envoyée.
create or replace function public.can_view_post(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.posts p where p.id = pid and (
      p.owner_id = auth.uid()
      or public.is_moderator()
      or (not p.hidden and (
        (not p.dm_only and (p.is_public or p.community_id is not null or public.are_friends(p.owner_id, auth.uid())))
        or exists (select 1 from public.messages m where m.post_id = pid and public.is_member(m.conversation_id))
      ))
    )
  );
$$;
