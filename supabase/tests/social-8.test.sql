-- Vérifie social-8.sql (fil « Global ») sur une base de test. Chaque contrôle lève une erreur s'il échoue.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', '{"username":"alice"}'),
  ('b0000000-0000-0000-0000-000000000002', '{"username":"bob"}'),
  ('c0000000-0000-0000-0000-000000000003', '{"username":"carol"}');
insert into public.friendships (requester, addressee, status) values
  ('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'accepted');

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

-- Alice publie un texte pour tout le monde et un autre pour ses amis
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
insert into public.posts (id, body, is_public) values
  ('00000000-0000-0000-0000-00000000000a', 'bonjour tout le monde', true),
  ('00000000-0000-0000-0000-00000000000b', 'seulement mes amis', false);
-- Par défaut (ancienne version du site) : réservé aux amis
insert into public.posts (id, body) values ('00000000-0000-0000-0000-00000000000c', 'sans choix');
-- Un dessin envoyé en message privé ne peut pas être public
select pg_temp.expect_error($q$ insert into public.posts (body, is_public, dm_only) values ('x', true, true) $q$, 'public + message privé');
reset role;

-- Bob (ami) voit les trois
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
do $$ begin
  if (select count(*) from public.posts) <> 3 then raise exception 'ÉCHEC : Bob devrait voir 3 publications'; end if;
end $$;
reset role;

-- Carol (inconnue) ne voit que la publication publique, et peut y répondre
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
do $$ begin
  if (select count(*) from public.posts) <> 1 then raise exception 'ÉCHEC : Carol devrait voir 1 publication'; end if;
  if (select body from public.posts) <> 'bonjour tout le monde' then raise exception 'ÉCHEC : Carol voit la mauvaise publication'; end if;
end $$;
insert into public.post_likes (post_id) values ('00000000-0000-0000-0000-00000000000a');
insert into public.post_comments (post_id, body) values ('00000000-0000-0000-0000-00000000000a', 'joli !');
select pg_temp.expect_error($q$ insert into public.post_likes (post_id) values ('00000000-0000-0000-0000-00000000000b') $q$, 'aimer une publication réservée aux amis');
reset role;

-- Une publication publique masquée par la modération disparaît pour les inconnus, pas pour l'auteur
update public.posts set hidden = true where id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
do $$ begin
  if (select count(*) from public.posts) <> 0 then raise exception 'ÉCHEC : Carol voit une publication masquée'; end if;
end $$;
reset role;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
do $$ begin
  if (select count(*) from public.posts) <> 3 then raise exception 'ÉCHEC : Alice devrait voir ses 3 publications'; end if;
end $$;
reset role;

rollback;
\echo 'social-8 : tous les contrôles sont passés'
