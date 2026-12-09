-- Réponses en dessin, time-lapse publié, notifications sur le téléphone (Web Push) et sauvegarde de la galerie.
-- À lancer une fois dans Supabase → SQL Editor (après les scripts social*.sql précédents). Peut être relancé sans risque.

-- ===================== « Dessine ta version » : une publication peut répondre à une autre =====================
alter table public.posts add column if not exists reply_to uuid references public.posts on delete set null;
create index if not exists posts_reply_idx on public.posts (reply_to) where reply_to is not null;

-- On ne répond qu'à une publication qu'on peut voir
create or replace function public.check_reply() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.reply_to is not null and not public.can_view_post(new.reply_to) then
    raise exception 'reply_to: publication introuvable';
  end if;
  return new;
end $$;
drop trigger if exists posts_check_reply on public.posts;
create trigger posts_check_reply before insert or update of reply_to on public.posts for each row execute function public.check_reply();

-- ===================== Time-lapse (GIF) publié avec le dessin =====================
alter table public.posts add column if not exists timelapse_path text;
update storage.buckets set allowed_mime_types = array['image/png', 'image/jpeg', 'image/gif'] where id = 'posts';
drop policy if exists "posts read visible" on storage.objects;
create policy "posts read visible" on storage.objects for select to authenticated using (
  bucket_id = 'posts' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.posts p where (p.image_path = storage.objects.name or p.timelapse_path = storage.objects.name)
      and public.can_view_post(p.id))
  )
);

-- ===================== Notification « a répondu à ton dessin » =====================
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('friend_request', 'friend_accept', 'like', 'comment', 'group_add', 'reply'));

create or replace function public.on_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare target uuid;
begin
  if new.reply_to is null or new.dm_only then return new; end if;
  select owner_id into target from public.posts where id = new.reply_to;
  if target is not null and target <> new.owner_id then
    perform public.notify(target, new.owner_id, 'reply', new.id);
  end if;
  return new;
end $$;
drop trigger if exists posts_reply_notify on public.posts;
create trigger posts_reply_notify after insert on public.posts for each row execute function public.on_reply();

-- ===================== Web Push : les téléphones (navigateurs) de chaque compte =====================
-- L'envoi est fait par la fonction Supabase « push » (supabase/functions/push), appelée à chaque nouvelle notification.
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles on delete cascade default auth.uid(),
  p256dh text not null,
  auth text not null,
  locale text not null default 'fr',
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push read own" on public.push_subscriptions;
drop policy if exists "push insert own" on public.push_subscriptions;
drop policy if exists "push update own" on public.push_subscriptions;
drop policy if exists "push delete own" on public.push_subscriptions;
create policy "push read own" on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy "push insert own" on public.push_subscriptions for insert to authenticated with check (user_id = auth.uid());
create policy "push update own" on public.push_subscriptions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "push delete own" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- ===================== Sauvegarde de la galerie dans le compte =====================
-- Un dessin = une ligne (nom, date) + son fichier projet et sa vignette dans le stockage « gallery » (« <compte>/<dessin>.… »).
create table if not exists public.gallery_items (
  id text not null check (id ~ '^[a-z0-9]{4,40}$'),
  owner_id uuid not null references public.profiles on delete cascade default auth.uid(),
  name text not null default '' check (char_length(name) <= 120),
  width int not null default 0,
  height int not null default 0,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (owner_id, id)
);
alter table public.gallery_items enable row level security;
drop policy if exists "gallery own" on public.gallery_items;
create policy "gallery own" on public.gallery_items for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
grant select, insert, update, delete on public.gallery_items to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('gallery', 'gallery', false, 52428800, array['application/json', 'image/png'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "gallery files read own" on storage.objects;
drop policy if exists "gallery files insert own" on storage.objects;
drop policy if exists "gallery files update own" on storage.objects;
drop policy if exists "gallery files delete own" on storage.objects;
create policy "gallery files read own" on storage.objects for select to authenticated
  using (bucket_id = 'gallery' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "gallery files insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'gallery' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "gallery files update own" on storage.objects for update to authenticated
  using (bucket_id = 'gallery' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "gallery files delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'gallery' and (storage.foldername(name))[1] = auth.uid()::text);
