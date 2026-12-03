-- Dessins envoyés en message privé : ils ne vont plus dans le fil.
-- À lancer une fois dans Supabase → SQL Editor (après les scripts social*.sql précédents). Peut être relancé sans risque.

-- Publication réservée à une discussion (créée pour être envoyée en message) : visible seulement par l'auteur
-- et les membres des discussions où elle est partagée, jamais dans le fil des amis.
alter table public.posts add column if not exists dm_only boolean not null default false;

create or replace function public.can_view_post(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.posts p where p.id = pid and (
      p.owner_id = auth.uid()
      or public.is_moderator()
      or (not p.hidden and (
        (not p.dm_only and (public.are_friends(p.owner_id, auth.uid()) or p.community_id is not null))
        or exists (select 1 from public.messages m where m.post_id = pid and public.is_member(m.conversation_id))
      ))
    )
  );
$$;
