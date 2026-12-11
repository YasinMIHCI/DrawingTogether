-- Accès aux tables du réseau social pour les comptes connectés.
-- (Les projets Supabase récents n'exposent plus automatiquement les nouvelles tables.)
-- Les règles RLS de social.sql limitent ensuite ce que chacun peut voir ou modifier.
grant usage on schema public to anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, bio, avatar_url) on public.profiles to authenticated;
grant select, insert, update, delete on public.friendships to authenticated;
grant select on public.conversations to authenticated;
grant update (name) on public.conversations to authenticated; -- renommer un groupe, rien d'autre
grant select, delete on public.conversation_members to authenticated;
grant update (last_read_at) on public.conversation_members to authenticated; -- « Vu » seulement (pas le rôle)
grant select, insert on public.messages to authenticated;
grant select, insert, update, delete on public.posts to authenticated;
grant select, insert, delete on public.post_likes to authenticated;
grant select, insert, delete on public.post_comments to authenticated;
grant usage on all sequences in schema public to authenticated;
