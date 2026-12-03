-- Vérifie social-7.sql sur une base de test (voir supabase/tests/README.md). Chaque contrôle lève une erreur s'il échoue.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', '{"username":"alice"}'),
  ('b0000000-0000-0000-0000-000000000002', '{"username":"bob"}'),
  ('c0000000-0000-0000-0000-000000000003', '{"username":"carol"}');
insert into public.friendships (requester, addressee, status) values
  ('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'accepted');

-- Agir en tant qu'un utilisateur connecté
create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.expect_error(q text, what text) returns void language plpgsql as $$
begin
  execute q;
  raise exception 'ÉCHEC (aurait dû être refusé) : %', what;
exception when others then
  if sqlerrm like 'ÉCHEC%' then raise; end if;
end $$;

-- Alice ouvre la discussion avec Bob et écrit
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
create temp table ctx as select public.open_direct('b0000000-0000-0000-0000-000000000002') as conv;
grant select on ctx to authenticated;
insert into public.messages (conversation_id, body) select conv, 'salut' from ctx;
insert into public.messages (conversation_id, body) select conv, 'deuxième' from ctx;

-- Modifier son message : oui ; celui d'un autre : non
select public.edit_message((select min(id) from public.messages), 'salut !');
do $$ begin
  if (select body from public.messages order by id limit 1) <> 'salut !' then raise exception 'ÉCHEC : modification'; end if;
  if (select edited_at from public.messages order by id limit 1) is null then raise exception 'ÉCHEC : edited_at'; end if;
end $$;
select pg_temp.expect_error($q$ select public.edit_message((select min(id) from public.messages), '   ') $q$, 'texte vide');
-- Envoyer un message déjà « supprimé » ou « modifié » : refusé
select pg_temp.expect_error($q$ insert into public.messages (conversation_id, body, deleted) select conv, 'x', true from ctx $q$, 'insert deleted');
select pg_temp.expect_error($q$ insert into public.messages (conversation_id, body, edited_at) select conv, 'x', now() from ctx $q$, 'insert edited');
-- Photo : seulement dans <discussion>/<moi>/
select pg_temp.expect_error($q$ insert into public.messages (conversation_id, image_path) select conv, 'autre/chemin.jpg' from ctx $q$, 'photo hors dossier');
insert into storage.objects (bucket_id, name) select 'messages', conv || '/a0000000-0000-0000-0000-000000000001/p.jpg' from ctx;
insert into public.messages (conversation_id, image_path) select conv, conv || '/a0000000-0000-0000-0000-000000000001/p.jpg' from ctx;
select pg_temp.expect_error($q$ insert into storage.objects (bucket_id, name) select 'messages', conv || '/b0000000-0000-0000-0000-000000000002/x.jpg' from ctx $q$, 'photo dans le dossier d''un autre');
select pg_temp.expect_error($q$ insert into storage.objects (bucket_id, name) values ('messages', 'pas-un-uuid/a0000000-0000-0000-0000-000000000001/x.jpg') $q$, 'chemin invalide');
reset role;
-- Dans une transaction, now() ne bouge pas : on espace les messages d'une seconde
update public.messages set created_at = now() + make_interval(secs => id);

-- Bob : lit, réagit, ne peut ni modifier ni supprimer le message d'Alice
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
do $$ begin
  if (select count(*) from public.messages) <> 3 then raise exception 'ÉCHEC : Bob devrait lire 3 messages'; end if;
  if (select count(*) from storage.objects where bucket_id = 'messages') <> 1 then raise exception 'ÉCHEC : Bob devrait voir la photo'; end if;
  if (select count(*) from public.conversation_members where last_read_at is not null) <> 2 then raise exception 'ÉCHEC : « vu » illisible'; end if;
end $$;
insert into public.message_reactions (message_id, emoji) values ((select min(id) from public.messages), '❤️');
select pg_temp.expect_error($q$ insert into public.message_reactions (message_id, emoji) values ((select min(id) from public.messages), '💩') $q$, 'emoji hors liste');
select pg_temp.expect_error($q$ select public.edit_message((select min(id) from public.messages), 'piraté') $q$, 'modifier le message d''un autre');
select pg_temp.expect_error($q$ select public.delete_message((select min(id) from public.messages)) $q$, 'supprimer le message d''un autre');
reset role;

-- Carol (pas membre) : ne voit rien, ne peut pas réagir
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
do $$ begin
  if (select count(*) from public.messages) <> 0 then raise exception 'ÉCHEC : Carol lit les messages'; end if;
  if (select count(*) from public.message_reactions) <> 0 then raise exception 'ÉCHEC : Carol lit les réactions'; end if;
  if (select count(*) from storage.objects where bucket_id = 'messages') <> 0 then raise exception 'ÉCHEC : Carol voit la photo'; end if;
end $$;
select pg_temp.expect_error($q$ insert into public.message_reactions (message_id, emoji) values ((select min(id) from public.messages), '❤️') $q$, 'réaction hors discussion');
reset role;

-- Alice supprime son premier message : contenu effacé, réactions retirées, aperçu de la liste
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.delete_message((select min(id) from public.messages));
do $$ begin
  if (select body <> '' or not deleted from public.messages order by id limit 1) then raise exception 'ÉCHEC : suppression'; end if;
  if (select count(*) from public.message_reactions) <> 0 then raise exception 'ÉCHEC : réactions restées'; end if;
  if (select last_image is null from public.my_conversations()) then raise exception 'ÉCHEC : aperçu photo'; end if;
end $$;
select public.delete_message((select max(id) from public.messages));
do $$ begin
  if not (select last_deleted from public.my_conversations()) then raise exception 'ÉCHEC : aperçu supprimé'; end if;
  if (select unread from public.my_conversations()) <> 0 then raise exception 'ÉCHEC : non-lus'; end if;
end $$;
reset role;

rollback;
\echo 'social-7 : tous les contrôles sont passés'
