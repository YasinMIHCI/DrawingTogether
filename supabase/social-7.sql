-- Messages : modifier, supprimer, réactions, photos ; « vu » (lu jusqu'à) visible par les autres membres.
-- À lancer une fois dans Supabase → SQL Editor (après les scripts social*.sql précédents). Peut être relancé sans risque.

-- ===================== Colonnes =====================
alter table public.messages add column if not exists edited_at timestamptz;
alter table public.messages add column if not exists deleted boolean not null default false;
-- Photo envoyée dans la discussion : chemin dans le stockage « messages » (<discussion>/<auteur>/<fichier>)
alter table public.messages add column if not exists image_path text;

-- ===================== Envoyer (avec photo) =====================
-- La photo doit être rangée dans le dossier de la discussion et de l'auteur
drop policy if exists "messages send" on public.messages;
create policy "messages send" on public.messages for insert to authenticated with check (
  sender_id = auth.uid() and public.can_send(conversation_id) and not deleted and edited_at is null
  and (image_path is null or image_path like conversation_id::text || '/' || auth.uid()::text || '/%')
  and (post_id is null or public.can_view_post(post_id)) -- seulement une publication qu'on peut voir (social-10)
);

-- ===================== Modifier / supprimer =====================
-- Seulement par ces fonctions : on ne change que le texte de son propre message.
create or replace function public.edit_message(mid bigint, new_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if char_length(btrim(new_body)) = 0 or char_length(btrim(new_body)) > 2000 then raise exception 'invalid body'; end if;
  update public.messages set body = btrim(new_body), edited_at = now()
    where id = mid and sender_id = auth.uid() and not deleted;
  if not found then raise exception 'not allowed'; end if;
end $$;

-- Suppression « douce » : le message reste à sa place (« Message supprimé ») et son contenu disparaît.
-- La photo est retirée du stockage par l'appli (voir les droits du stockage plus bas).
create or replace function public.delete_message(mid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.messages set deleted = true, body = '', post_id = null, image_path = null, edited_at = null
    where id = mid and sender_id = auth.uid();
  if not found then raise exception 'not allowed'; end if;
  delete from public.message_reactions where message_id = mid;
end $$;

-- ===================== Réactions =====================
create table if not exists public.message_reactions (
  message_id bigint not null references public.messages on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  emoji text not null check (emoji in ('❤️', '😂', '😮', '😢', '👍', '🎨')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);
create index if not exists message_reactions_msg on public.message_reactions (message_id);
alter table public.message_reactions enable row level security;

create or replace function public.message_conversation(mid bigint) returns uuid
language sql stable security definer set search_path = public as $$
  select conversation_id from public.messages where id = mid and not deleted;
$$;

drop policy if exists "reactions read" on public.message_reactions;
drop policy if exists "reactions add" on public.message_reactions;
drop policy if exists "reactions remove" on public.message_reactions;
create policy "reactions read" on public.message_reactions for select to authenticated
  using (public.is_member(public.message_conversation(message_id)));
create policy "reactions add" on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(public.message_conversation(message_id)));
create policy "reactions remove" on public.message_reactions for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.message_reactions to authenticated;

-- ===================== Liste des discussions : photo et message supprimé =====================
drop function if exists public.my_conversations();
create or replace function public.my_conversations()
returns table (id uuid, kind text, name text, avatar_url text, updated_at timestamptz, last_body text, last_post uuid,
               last_sender uuid, unread bigint, other_id uuid, last_image text, last_deleted boolean)
language sql stable security invoker set search_path = public as $$
  select c.id, c.kind, c.name, c.avatar_url, c.updated_at,
    lm.body, lm.post_id, lm.sender_id,
    (select count(*) from public.messages x where x.conversation_id = c.id and x.created_at > me.last_read_at
       and x.sender_id <> auth.uid() and not x.deleted),
    (select o.user_id from public.conversation_members o where o.conversation_id = c.id and o.user_id <> auth.uid() limit 1),
    lm.image_path, lm.deleted
  from public.conversations c
  join public.conversation_members me on me.conversation_id = c.id and me.user_id = auth.uid()
  left join lateral (select body, post_id, sender_id, image_path, deleted from public.messages m
                     where m.conversation_id = c.id order by m.created_at desc limit 1) lm on true
  order by c.updated_at desc;
$$;

revoke execute on function public.edit_message(bigint, text), public.delete_message(bigint), public.message_conversation(bigint),
  public.my_conversations() from public, anon;
grant execute on function public.edit_message(bigint, text), public.delete_message(bigint), public.message_conversation(bigint),
  public.my_conversations() to authenticated;

-- ===================== Stockage des photos (privé, réservé aux membres) =====================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('messages', 'messages', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Discussion d'un fichier (« <discussion>/<auteur>/<fichier> »), ou null si le chemin est invalide
create or replace function public.conversation_of_path(path text) returns uuid
language plpgsql immutable set search_path = public as $$
begin
  return split_part(path, '/', 1)::uuid;
exception when others then
  return null;
end $$;
grant execute on function public.conversation_of_path(text) to authenticated;

drop policy if exists "message photos upload" on storage.objects;
drop policy if exists "message photos read" on storage.objects;
drop policy if exists "message photos delete own" on storage.objects;
create policy "message photos upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'messages' and (storage.foldername(name))[2] = auth.uid()::text
  and public.can_send(public.conversation_of_path(name))
);
create policy "message photos read" on storage.objects for select to authenticated using (
  bucket_id = 'messages' and public.is_member(public.conversation_of_path(name))
);
create policy "message photos delete own" on storage.objects for delete to authenticated using (
  bucket_id = 'messages' and (storage.foldername(name))[2] = auth.uid()::text
);
