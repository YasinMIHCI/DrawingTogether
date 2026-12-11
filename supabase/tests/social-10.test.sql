-- Vérifie social-10.sql (sécurité de la messagerie) sur une base de test. Chaque contrôle lève une erreur s'il échoue.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', '{"username":"alice"}'),
  ('b0000000-0000-0000-0000-000000000002', '{"username":"bob"}'),
  ('c0000000-0000-0000-0000-000000000003', '{"username":"carol"}'),
  ('d0000000-0000-0000-0000-000000000004', '{"username":"dave"}'),
  ('e0000000-0000-0000-0000-000000000005', '{"username":"mallory"}');
-- Amitiés : alice-bob, alice-mallory, carol-dave
insert into public.friendships (requester, addressee, status) values
  ('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'accepted'),
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000005', 'accepted'),
  ('c0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000004', 'accepted');

create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.expect_error(q text, what text) returns void language plpgsql as $$
begin
  execute q;
  raise exception 'ÉCHEC (aurait dû être refusé) : %', what;
exception when others then
  if sqlerrm like 'ÉCHEC%' then raise; end if;
end $$;
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;

-- Alice : groupe avec Bob et Mallory, discussion privée avec Mallory
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
insert into ids values ('g', public.create_group('Groupe', array['b0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000005']::uuid[]));
insert into ids values ('am', public.open_direct('e0000000-0000-0000-0000-000000000005'));
reset role;
-- Dave : une publication réservée à ses amis
select pg_temp.as_user('d0000000-0000-0000-0000-000000000004');
insert into public.posts (body) values ('Réservé aux amis de Dave');
reset role;
insert into ids select 'p', id from public.posts where body = 'Réservé aux amis de Dave';

-- ===== Mallory, membre du groupe, tente d'en abuser =====
select pg_temp.as_user('e0000000-0000-0000-0000-000000000005');
select pg_temp.expect_error($q$ update public.conversation_members set role = 'owner'
  where conversation_id = (select v from ids where k = 'g') and user_id = auth.uid() $q$, 'se nommer propriétaire');
select pg_temp.expect_error($q$ update public.conversation_members set conversation_id = (select v from ids where k = 'g')
  where conversation_id = (select v from ids where k = 'am') and user_id = auth.uid() $q$, 'déplacer sa ligne de membre');
-- Bob ne peut pas être exclu par Mallory (elle n'est pas propriétaire)
delete from public.conversation_members where conversation_id = (select v from ids where k = 'g') and user_id = 'b0000000-0000-0000-0000-000000000002';
select pg_temp.expect_error($q$ update public.conversations set direct_key = 'c0000000-0000-0000-0000-000000000003:d0000000-0000-0000-0000-000000000004'
  where id = (select v from ids where k = 'g') $q$, 'voler la clé d''une discussion privée');
select pg_temp.expect_error($q$ update public.conversations set kind = 'direct' where id = (select v from ids where k = 'g') $q$, 'changer le type');
select pg_temp.expect_error($q$ insert into public.messages (conversation_id, post_id)
  select (select v from ids where k = 'g'), (select v from ids where k = 'p') $q$, 'joindre une publication invisible');
-- Ce qui reste permis : renommer le groupe, marquer comme lu
update public.conversations set name = 'Nouveau nom' where id = (select v from ids where k = 'g');
update public.conversation_members set last_read_at = now() where conversation_id = (select v from ids where k = 'g') and user_id = auth.uid();
do $$ begin
  if (select count(*) from public.posts) <> 0 then raise exception 'ÉCHEC : Mallory lit la publication de Dave'; end if;
  if (select name from public.conversations where id = (select v from ids where k = 'g')) <> 'Nouveau nom' then raise exception 'ÉCHEC : renommer le groupe'; end if;
  if (select count(*) from public.conversation_members where conversation_id = (select v from ids where k = 'g')) <> 3 then raise exception 'ÉCHEC : Bob exclu par Mallory'; end if;
  if (select role from public.conversation_members where conversation_id = (select v from ids where k = 'g') and user_id = auth.uid()) <> 'member' then raise exception 'ÉCHEC : Mallory propriétaire'; end if;
end $$;
reset role;

-- Carol et Dave peuvent toujours ouvrir leur discussion privée
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
insert into ids values ('cd', public.open_direct('d0000000-0000-0000-0000-000000000004'));
do $$ begin
  if not public.is_member((select v from ids where k = 'cd')) then raise exception 'ÉCHEC : discussion Carol-Dave'; end if;
end $$;
reset role;

-- Alice : joindre sa propre publication (dessin envoyé en privé) et en transférer une qu'elle voit, exclure un membre
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
insert into public.posts (body, dm_only) values ('Dessin pour Mallory', true);
insert into public.messages (conversation_id, post_id) select (select v from ids where k = 'am'), id from public.posts where body = 'Dessin pour Mallory';
delete from public.conversation_members where conversation_id = (select v from ids where k = 'g') and user_id = 'b0000000-0000-0000-0000-000000000002';
do $$ begin
  if (select count(*) from public.conversation_members where conversation_id = (select v from ids where k = 'g')) <> 2 then raise exception 'ÉCHEC : la propriétaire exclut un membre'; end if;
end $$;
reset role;
select pg_temp.as_user('e0000000-0000-0000-0000-000000000005');
do $$ begin
  if (select count(*) from public.posts where body = 'Dessin pour Mallory') <> 1 then raise exception 'ÉCHEC : Mallory voit le dessin reçu'; end if;
end $$;
-- Mallory peut transférer dans le groupe le dessin qu'elle a reçu (elle le voit)
insert into public.messages (conversation_id, post_id) select (select v from ids where k = 'g'), id from public.posts where body = 'Dessin pour Mallory';
reset role;

-- ===== Question secrète : blocages de plus en plus longs =====
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select public.set_recovery('Animal ?', 'chat');
reset role;
set local role anon;
do $$ declare r text; begin
  for i in 1..5 loop r := public.reset_password('bob', 'chien', 'nouveau-mot-de-passe'); end loop;
  if r <> 'locked' then raise exception 'ÉCHEC : 1er blocage (%)', r; end if;
end $$;
reset role;
do $$ begin
  if (select locked_until from public.account_recovery) not between now() + interval '14 minutes' and now() + interval '16 minutes' then raise exception 'ÉCHEC : 15 min'; end if;
end $$;
update public.account_recovery set locked_until = now() - interval '1 second';
set local role anon;
do $$ declare r text; begin
  for i in 1..5 loop r := public.reset_password('bob', 'chien', 'nouveau-mot-de-passe'); end loop;
  if r <> 'locked' then raise exception 'ÉCHEC : 2e blocage (%)', r; end if;
end $$;
reset role;
do $$ begin
  if (select locked_until from public.account_recovery) not between now() + interval '29 minutes' and now() + interval '31 minutes' then raise exception 'ÉCHEC : 30 min'; end if;
end $$;
update public.account_recovery set locked_until = now() - interval '1 second', locks = 20;
set local role anon;
do $$ declare r text; begin
  for i in 1..5 loop r := public.reset_password('bob', 'chien', 'nouveau-mot-de-passe'); end loop;
end $$;
reset role;
do $$ begin
  if (select locked_until from public.account_recovery) > now() + interval '24 hours' then raise exception 'ÉCHEC : plafond 24 h'; end if;
end $$;
-- La bonne réponse remet tout à zéro
update public.account_recovery set locked_until = null;
set local role anon;
do $$ begin
  if public.reset_password('bob', ' Chat ', 'nouveau-mot-de-passe') <> 'ok' then raise exception 'ÉCHEC : bonne réponse'; end if;
end $$;
reset role;
do $$ begin
  if (select locks + failed from public.account_recovery) <> 0 then raise exception 'ÉCHEC : remise à zéro'; end if;
end $$;

rollback;
\echo 'social-10 : tous les contrôles sont passés'
