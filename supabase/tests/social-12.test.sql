-- Vérifie social-12.sql (défi du jour). Chaque contrôle lève une erreur s'il échoue.
\set ON_ERROR_STOP 1
begin;
insert into auth.users (id, raw_user_meta_data) values ('a0000000-0000-0000-0000-000000000001', '{"username":"alice"}');

insert into public.posts (id, owner_id, title, image_path, width, height, challenge)
  values ('c1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'jour', 'a0000000-0000-0000-0000-000000000001/x.png', 10, 10, '2026-11-24');
insert into public.posts (id, owner_id, title, image_path, width, height, challenge)
  values ('c1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'semaine', 'a0000000-0000-0000-0000-000000000001/y.png', 10, 10, '2026-W48');

do $$ begin
  begin
    insert into public.posts (id, owner_id, title, image_path, width, height, challenge)
      values ('c1000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'faux', 'a0000000-0000-0000-0000-000000000001/z.png', 10, 10, 'n''importe quoi');
    raise exception 'ÉCHEC : défi mal formé accepté';
  exception when check_violation then null;
  end;
end $$;

select 'social-12 : tous les contrôles sont passés';
rollback;
