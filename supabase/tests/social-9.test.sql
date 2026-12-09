-- Vérifie social-9.sql (réponses, time-lapse, Web Push, galerie) sur une base de test. Chaque contrôle lève une erreur s'il échoue.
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

-- Carol publie un dessin public (avec son time-lapse) et un réservé à ses amis
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
insert into public.posts (id, title, is_public, image_path, timelapse_path) values
  ('00000000-0000-0000-0000-0000000000c1', 'chat', true, 'c0000000-0000-0000-0000-000000000003/c1.png', 'c0000000-0000-0000-0000-000000000003/c1.gif'),
  ('00000000-0000-0000-0000-0000000000c2', 'secret', false, 'c0000000-0000-0000-0000-000000000003/c2.png', null);
insert into storage.objects (bucket_id, name) values ('posts', 'c0000000-0000-0000-0000-000000000003/c1.gif');
reset role;

-- Bob répond au dessin public : Carol reçoit « a répondu à ton dessin »
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
insert into public.posts (id, body, is_public, reply_to) values ('00000000-0000-0000-0000-0000000000b1', 'ma version', true, '00000000-0000-0000-0000-0000000000c1');
-- … mais pas à une publication qu'il ne voit pas
select pg_temp.expect_error($q$ insert into public.posts (body, reply_to) values ('x', '00000000-0000-0000-0000-0000000000c2') $q$, 'répondre à une publication invisible');
do $$ begin
  if (select count(*) from storage.objects where name like '%c1.gif') <> 1 then raise exception 'ÉCHEC : Bob devrait voir le time-lapse'; end if;
end $$;
reset role;
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
do $$ begin
  if (select count(*) from public.notifications where kind = 'reply' and post_id = '00000000-0000-0000-0000-0000000000b1') <> 1 then
    raise exception 'ÉCHEC : Carol devrait avoir une notification de réponse';
  end if;
end $$;
-- Répondre à son propre dessin ne notifie personne
insert into public.posts (body, is_public, reply_to) values ('encore', true, '00000000-0000-0000-0000-0000000000c1');
do $$ begin
  if (select count(*) from public.notifications where kind = 'reply') <> 1 then raise exception 'ÉCHEC : notification en trop'; end if;
end $$;
reset role;

-- Web Push : chacun ne voit et n'ajoute que ses propres abonnements
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://push.example/a', 'k', 's');
select pg_temp.expect_error($q$ insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values ('https://push.example/x', 'b0000000-0000-0000-0000-000000000002', 'k', 's') $q$, 'abonner quelqu''un d''autre');
reset role;
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
do $$ begin
  if (select count(*) from public.push_subscriptions) <> 0 then raise exception 'ÉCHEC : Bob voit les abonnements d''Alice'; end if;
end $$;
reset role;

-- Galerie : privée
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
insert into public.gallery_items (id, name) values ('dabc123', 'mon dessin');
select pg_temp.expect_error($q$ insert into public.gallery_items (id, name) values ('../x', 'x') $q$, 'numéro de dessin invalide');
insert into storage.objects (bucket_id, name) values ('gallery', 'a0000000-0000-0000-0000-000000000001/dabc123.json');
select pg_temp.expect_error($q$ insert into storage.objects (bucket_id, name) values ('gallery', 'b0000000-0000-0000-0000-000000000002/x.dtp') $q$, 'écrire dans la galerie d''un autre');
reset role;
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
do $$ begin
  if (select count(*) from public.gallery_items) <> 0 then raise exception 'ÉCHEC : Bob voit la galerie d''Alice'; end if;
  if (select count(*) from storage.objects where bucket_id = 'gallery') <> 0 then raise exception 'ÉCHEC : Bob voit les fichiers de la galerie d''Alice'; end if;
end $$;
reset role;

rollback;
\echo 'social-9 : tous les contrôles sont passés'
