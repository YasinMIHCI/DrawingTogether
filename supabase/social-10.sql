-- Sécurité de la messagerie (audit de décembre 2026).
-- À lancer une fois dans Supabase → SQL Editor (après les scripts social*.sql précédents). Peut être relancé sans risque.
--
-- 1. Un membre d'un groupe pouvait se nommer propriétaire (colonne « role » de sa ligne de membre) puis exclure
--    tout le monde, propriétaire compris. On ne peut plus modifier que « last_read_at » (le « Vu »).
-- 2. Un membre d'un groupe pouvait modifier toutes les colonnes de la discussion, dont « direct_key » : en y mettant
--    la clé de deux autres personnes, il empêchait pour toujours leur discussion privée. Seul le nom se modifie.
-- 3. Joindre une publication à un message (post_id) la rendait visible aux membres de la discussion, même si
--    l'expéditeur n'avait pas le droit de la voir : connaître son identifiant suffisait pour lire une publication
--    réservée aux amis ou envoyée en privé à d'autres. On ne peut plus joindre qu'une publication qu'on peut voir.
-- 4. Question secrète : 5 essais toutes les 15 minutes laissaient près de 500 essais par jour. Chaque nouveau
--    blocage dure deux fois plus longtemps (15 min, 30 min, 1 h… jusqu'à 24 h) tant que personne ne trouve la réponse.

-- ===================== 1 et 2. Colonnes modifiables =====================
-- (les anciens projets Supabase donnaient tous les droits à anon et authenticated sur les nouvelles tables)
revoke update on public.conversation_members from public, anon, authenticated;
grant update (last_read_at) on public.conversation_members to authenticated;
revoke update on public.conversations from public, anon, authenticated;
grant update (name) on public.conversations to authenticated;

-- ===================== 3. Joindre une publication à un message =====================
drop policy if exists "messages send" on public.messages;
create policy "messages send" on public.messages for insert to authenticated with check (
  sender_id = auth.uid() and public.can_send(conversation_id) and not deleted and edited_at is null
  and (image_path is null or image_path like conversation_id::text || '/' || auth.uid()::text || '/%')
  and (post_id is null or public.can_view_post(post_id))
);

-- ===================== 4. Question secrète : blocages de plus en plus longs =====================
alter table public.account_recovery add column if not exists locks int not null default 0;

create or replace function public.set_recovery(question text, answer text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if char_length(trim(question)) < 3 or char_length(trim(answer)) < 1 then raise exception 'invalid question or answer'; end if;
  insert into public.account_recovery (user_id, question, answer_hash)
  values (auth.uid(), left(trim(question), 200), crypt(lower(trim(answer)), gen_salt('bf')))
  on conflict (user_id) do update set question = excluded.question, answer_hash = excluded.answer_hash,
    failed = 0, locked_until = null, locks = 0;
end $$;

-- Renvoie 'ok', 'wrong', 'locked', 'unknown' ou 'weak'. 5 mauvaises réponses = blocage (15 min, puis 30 min, 1 h… 24 h).
create or replace function public.reset_password(uname text, answer text, new_password text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare rec record;
begin
  select r.user_id, r.answer_hash, r.failed, r.locked_until, r.locks into rec
  from public.account_recovery r join public.profiles p on p.id = r.user_id
  where p.username = lower(uname) for update of r;
  if not found then return 'unknown'; end if;
  if rec.locked_until is not null and rec.locked_until > now() then return 'locked'; end if;
  if char_length(coalesce(new_password, '')) < 8 then return 'weak'; end if;
  if rec.answer_hash = crypt(lower(trim(answer)), rec.answer_hash) then
    update auth.users set encrypted_password = crypt(new_password, gen_salt('bf')), updated_at = now() where id = rec.user_id;
    update public.account_recovery set failed = 0, locked_until = null, locks = 0 where user_id = rec.user_id;
    return 'ok';
  end if;
  if rec.failed + 1 >= 5 then
    update public.account_recovery set failed = 0, locks = rec.locks + 1,
      locked_until = now() + least(interval '24 hours', interval '15 minutes' * power(2, least(rec.locks, 10)))
      where user_id = rec.user_id;
    return 'locked';
  end if;
  update public.account_recovery set failed = rec.failed + 1 where user_id = rec.user_id;
  return 'wrong';
end $$;

revoke execute on function public.set_recovery(text, text) from public, anon;
grant execute on function public.set_recovery(text, text) to authenticated;
revoke execute on function public.reset_password(text, text, text) from public;
grant execute on function public.reset_password(text, text, text) to anon, authenticated;
