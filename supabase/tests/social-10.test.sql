-- Vérifie social-10.sql (appel de la fonction « push ») sur une base de test. Chaque contrôle lève une erreur s'il échoue.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', '{"username":"alice"}'),
  ('b0000000-0000-0000-0000-000000000002', '{"username":"bob"}'),
  ('c0000000-0000-0000-0000-000000000003', '{"username":"carol"}');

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
create or replace function pg_temp.calls(n int, what text) returns void language plpgsql as $$
begin
  if (select count(*) from net.calls) <> n then raise exception 'ÉCHEC : % (% appels au lieu de %)', what, (select count(*) from net.calls), n; end if;
end $$;

insert into public.conversations (id, kind, name) values ('00000000-0000-0000-0000-0000000000d1', 'group', 'Copains');
insert into public.conversation_members (conversation_id, user_id) values
  ('00000000-0000-0000-0000-0000000000d1', 'a0000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-0000000000d1', 'b0000000-0000-0000-0000-000000000002');
delete from net.calls;

-- Les réglages (mot de passe, clé privée) sont hors de portée du site
do $$ begin
  if (select length(secret) from public.push_config) < 60 then raise exception 'ÉCHEC : mot de passe trop court'; end if;
end $$;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.expect_error('select * from public.push_config', 'lire push_config connecté');
select pg_temp.expect_error($q$ update public.push_config set url = 'https://pirate.example' $q$, 'modifier push_config');
select pg_temp.expect_error($q$ select public.push_send() $q$, 'appeler push_send à la main');
reset role;
set local role anon;
select pg_temp.expect_error('select * from public.push_config', 'lire push_config sans compte');
select pg_temp.expect_error($q$ select public.push_subscribe('https://push.example/z', 'k', 's') $q$, 's''abonner sans compte');
reset role;

-- Personne d'abonné : aucun appel
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
insert into public.messages (conversation_id, body) values ('00000000-0000-0000-0000-0000000000d1', 'il y a quelqu''un ?');
reset role;
select pg_temp.calls(0, 'message sans abonné');

-- Bob s'abonne : un message d'Alice part, pas les siens
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select public.push_subscribe('https://push.example/bob', 'k', 's', 'en');
select pg_temp.expect_error($q$ select public.push_subscribe('http://push.example/bob', 'k', 's') $q$, 'adresse non sécurisée');
insert into public.messages (conversation_id, body) values ('00000000-0000-0000-0000-0000000000d1', 'je me parle');
reset role;
select pg_temp.calls(0, 'message de l''abonné lui-même');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
insert into public.messages (conversation_id, body) values ('00000000-0000-0000-0000-0000000000d1', 'secret pour bob');
insert into public.friendships (requester, addressee) values ('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002');
reset role;
select pg_temp.calls(2, 'message et demande d''ami');
do $$ declare r record; begin
  for r in select * from net.calls loop
    if r.headers->>'x-push-secret' <> (select secret from public.push_config) then raise exception 'ÉCHEC : mot de passe absent'; end if;
    if r.url not like 'https://%/functions/v1/push' then raise exception 'ÉCHEC : mauvaise adresse %', r.url; end if;
    if r.body::text like '%secret%' then raise exception 'ÉCHEC : le texte du message ne doit pas partir'; end if;
    if (r.body->>'id') is null then raise exception 'ÉCHEC : numéro absent'; end if;
  end loop;
  if (select array_agg(body->>'table' order by body->>'table') from net.calls) <> array['messages', 'notifications'] then raise exception 'ÉCHEC : tables'; end if;
end $$;

-- Même appareil, autre compte : il change de propriétaire, Bob ne reçoit plus rien dessus
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select public.push_subscribe('https://push.example/bob', 'k2', 's2');
do $$ begin
  if (select count(*) from public.push_subscriptions where locale = 'fr' and p256dh = 'k2') <> 1 then raise exception 'ÉCHEC : appareil non repris'; end if;
end $$;
-- Dix appareils au plus, le dernier ajouté reste
do $$ begin
  for i in 1..12 loop perform public.push_subscribe('https://push.example/c' || i, 'k', 's'); end loop;
  if (select count(*) from public.push_subscriptions) <> 10 then raise exception 'ÉCHEC : plus de dix appareils'; end if;
  if not exists (select 1 from public.push_subscriptions where endpoint = 'https://push.example/c12') then raise exception 'ÉCHEC : dernier appareil perdu'; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.push_subscriptions where user_id = 'b0000000-0000-0000-0000-000000000002') then raise exception 'ÉCHEC : Bob a encore l''appareil'; end if;
end $$;

-- Envoi en panne : le message passe quand même
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
reset role;
insert into public.conversation_members (conversation_id, user_id) values ('00000000-0000-0000-0000-0000000000d1', 'c0000000-0000-0000-0000-000000000003');
update public.push_config set url = 'panne';
set local client_min_messages = error;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
insert into public.messages (conversation_id, body) values ('00000000-0000-0000-0000-0000000000d1', 'malgré la panne');
do $$ begin
  if not exists (select 1 from public.messages where body = 'malgré la panne') then raise exception 'ÉCHEC : message perdu'; end if;
end $$;
reset role;

-- La fonction « push » (service_role) lit ce qu'il lui faut
set local role service_role;
do $$ begin
  perform 1 from public.push_config; perform 1 from public.messages; perform 1 from public.notifications;
  perform 1 from public.conversations; perform 1 from public.conversation_members; perform 1 from public.profiles;
  update public.push_config set public_key = 'p', private_key = 'q' where public_key is null;
  delete from public.push_subscriptions where endpoint = 'https://push.example/c12';
end $$;
reset role;

rollback;
\echo 'social-10 : tous les contrôles sont passés'
