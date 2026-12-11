-- Vérifie social-11.sql (vidéos, fichiers des publications) sur une base de test. Chaque contrôle lève une erreur s'il échoue.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', '{"username":"alice"}'),
  ('b0000000-0000-0000-0000-000000000002', '{"username":"bob"}'),
  ('e0000000-0000-0000-0000-000000000005', '{"username":"mallory"}');
insert into public.friendships (requester, addressee, status) values
  ('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'accepted');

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

-- Le stockage accepte les vidéos
do $$ begin
  if not (select allowed_mime_types @> array['video/mp4', 'video/quicktime', 'video/webm'] from storage.buckets where id = 'posts') then
    raise exception 'ÉCHEC : types de vidéo';
  end if;
  if (select file_size_limit from storage.buckets where id = 'posts') < 50 * 1024 * 1024 then raise exception 'ÉCHEC : taille'; end if;
end $$;

insert into storage.objects (bucket_id, name) values
  ('posts', 'a0000000-0000-0000-0000-000000000001/secret.png'),
  ('posts', 'a0000000-0000-0000-0000-000000000001/clip.jpg'),
  ('posts', 'a0000000-0000-0000-0000-000000000001/clip.mp4');

-- Alice : une image réservée à ses amis et une vidéo publique
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
insert into public.posts (owner_id, title, image_path, width, height, is_public)
  values ('a0000000-0000-0000-0000-000000000001', 'amis', 'a0000000-0000-0000-0000-000000000001/secret.png', 10, 10, false);
insert into public.posts (owner_id, title, image_path, video_path, width, height, is_public)
  values ('a0000000-0000-0000-0000-000000000001', 'vidéo', 'a0000000-0000-0000-0000-000000000001/clip.jpg',
          'a0000000-0000-0000-0000-000000000001/clip.mp4', 10, 10, true);
reset role;

-- Bob (ami) voit tout ; Mallory voit la vidéo publique (aperçu + vidéo) mais pas l'image réservée aux amis
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
do $$ begin
  if (select count(*) from storage.objects where bucket_id = 'posts') <> 3 then raise exception 'ÉCHEC : Bob devrait tout voir'; end if;
end $$;
reset role;
select pg_temp.as_user('e0000000-0000-0000-0000-000000000005');
do $$ begin
  if (select count(*) from storage.objects where name like '%/clip.%') <> 2 then raise exception 'ÉCHEC : Mallory devrait voir la vidéo publique'; end if;
  if exists (select 1 from storage.objects where name like '%secret.png') then raise exception 'ÉCHEC : Mallory voit l''image réservée aux amis'; end if;
end $$;

-- Mallory ne peut pas désigner les fichiers d'Alice dans ses publications
select pg_temp.expect_error($q$ insert into public.posts (owner_id, title, image_path, width, height, is_public)
  values ('e0000000-0000-0000-0000-000000000005', 'piège', 'a0000000-0000-0000-0000-000000000001/secret.png', 10, 10, true) $q$,
  'image d''un autre');
select pg_temp.expect_error($q$ insert into public.posts (owner_id, title, image_path, video_path, width, height, is_public)
  values ('e0000000-0000-0000-0000-000000000005', 'piège', 'e0000000-0000-0000-0000-000000000005/x.jpg',
          'a0000000-0000-0000-0000-000000000001/secret.png', 10, 10, true) $q$,
  'vidéo d''un autre');
insert into public.posts (id, owner_id, title, body, width, height, is_public)
  values ('20000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000005', 'texte', 'bonjour', 0, 0, true);
select pg_temp.expect_error($q$ update public.posts set timelapse_path = 'a0000000-0000-0000-0000-000000000001/secret.png'
  where id = '20000000-0000-0000-0000-000000000003' $q$, 'time-lapse d''un autre');
reset role;

-- Ancienne publication piégée (d'avant la règle) : l'image d'Alice reste illisible pour Mallory
alter table public.posts drop constraint posts_files_own;
insert into public.posts (owner_id, title, image_path, width, height, is_public)
  values ('e0000000-0000-0000-0000-000000000005', 'ancien piège', 'a0000000-0000-0000-0000-000000000001/secret.png', 10, 10, true);
select pg_temp.as_user('e0000000-0000-0000-0000-000000000005');
do $$ begin
  if exists (select 1 from storage.objects where name like '%secret.png') then raise exception 'ÉCHEC : ancienne publication piégée'; end if;
end $$;
reset role;

rollback;
\echo 'social-11 : tous les contrôles sont passés'
