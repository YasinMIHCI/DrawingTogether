-- DrawingTogether : défi du jour (en plus du défi de la semaine).
-- Une publication peut participer au défi de la semaine (« 2026-W48 ») ou à celui du jour (« 2026-11-24 »).
-- Relançable sans erreur. À lancer après social-5.sql.

alter table public.posts drop constraint if exists posts_challenge_format;
alter table public.posts add constraint posts_challenge_format
  check (challenge is null or challenge ~ '^[0-9]{4}-W[0-9]{2}$' or challenge ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$');
