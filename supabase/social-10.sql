-- Notifications même quand le site est fermé (Web Push) : la base appelle toute seule la fonction Supabase « push ».
-- À lancer une fois dans Supabase → SQL Editor (après social-9.sql). Peut être relancé sans risque.
-- Rien à remplir : le mot de passe entre la base et la fonction est tiré au hasard ici, et la fonction crée ses
-- clés d'envoi à son premier appel. Reste à créer la fonction « push » (voir README, « Notifications »).

-- Appels HTTP depuis la base (extension fournie par Supabase)
do $$ begin
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then
    create extension if not exists pg_net;
  end if;
end $$;

-- ===================== Réglages privés de l'envoi : lisibles seulement par la fonction « push » =====================
create table if not exists public.push_config (
  id boolean primary key default true check (id),
  url text not null default 'https://icgnhhhmdidjqtcdxefd.supabase.co/functions/v1/push',
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  public_key text,
  private_key text
);
insert into public.push_config default values on conflict (id) do nothing;
alter table public.push_config enable row level security;
revoke all on public.push_config from public, anon, authenticated;

-- Ce que lit la fonction « push » (les projets Supabase récents ne donnent plus ces droits d'office)
grant usage on schema public to service_role;
grant select, update on public.push_config to service_role;
grant select, delete on public.push_subscriptions to service_role;
grant select on public.notifications, public.messages, public.conversations, public.conversation_members, public.profiles to service_role;

-- ===================== Un appareil n'appartient qu'au dernier compte connecté dessus =====================
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_locale text default 'fr')
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 2000 or length(p_p256dh) > 200 or length(p_auth) > 100 then
    raise exception 'abonnement invalide';
  end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth, locale)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, case when p_locale = 'en' then 'en' else 'fr' end)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, locale = excluded.locale, created_at = now();
  -- Dix appareils par compte : les plus anciens sont oubliés
  delete from public.push_subscriptions where user_id = auth.uid() and endpoint not in (
    select endpoint from public.push_subscriptions where user_id = auth.uid() order by created_at desc, (endpoint = p_endpoint) desc limit 10);
end $$;
revoke execute on function public.push_subscribe(text, text, text, text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text) to authenticated;

-- ===================== Nouvelle notification ou nouveau message → fonction « push » =====================
-- Seul le numéro de la ligne est envoyé ; la fonction relit la ligne elle-même. Rien ne part si personne n'est abonné.
create or replace function public.push_send() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.push_config;
begin
  if tg_table_name = 'notifications' then
    if not exists (select 1 from public.push_subscriptions where user_id = new.user_id) then return null; end if;
  elsif not exists (
    select 1 from public.conversation_members m join public.push_subscriptions s on s.user_id = m.user_id
    where m.conversation_id = new.conversation_id and m.user_id <> new.sender_id
  ) then
    return null;
  end if;
  select * into c from public.push_config;
  perform net.http_post(
    url := c.url,
    body := jsonb_build_object('table', tg_table_name, 'id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', c.secret),
    timeout_milliseconds := 10000
  );
  return null;
exception when others then
  -- Une notification qui ne part pas ne doit jamais empêcher un message d'être envoyé
  raise warning 'push_send : %', sqlerrm;
  return null;
end $$;
revoke execute on function public.push_send() from public, anon, authenticated;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications for each row execute function public.push_send();
drop trigger if exists messages_push on public.messages;
create trigger messages_push after insert on public.messages for each row execute function public.push_send();
