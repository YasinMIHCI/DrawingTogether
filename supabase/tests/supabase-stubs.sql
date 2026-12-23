-- Le strict minimum de Supabase pour lancer les scripts social*.sql sur un PostgreSQL ordinaire (tests seulement).
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema storage;
create schema extensions;
grant usage on schema public, auth, storage, extensions to anon, authenticated;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}',
  raw_app_meta_data jsonb default '{}', encrypted_password text, updated_at timestamptz, created_at timestamptz default now());
-- Utilisateur connecté : lu dans le réglage request.jwt.claim.sub (comme le fait Supabase)
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text, owner uuid default auth.uid());
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
$$;
grant select, insert, update, delete on storage.objects to authenticated;
grant select on storage.buckets to authenticated;
create publication supabase_realtime;
-- pg_net : les appels HTTP sont seulement notés (adresse « panne » : erreur, pour vérifier que rien d'autre ne casse)
create schema net;
create table net.calls (id bigint generated always as identity, url text, body jsonb, headers jsonb);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
returns bigint language plpgsql security definer as $$
begin
  if url = 'panne' then raise exception 'pg_net en panne'; end if;
  insert into net.calls (url, body, headers) values (url, body, headers);
  return 1;
end $$;
