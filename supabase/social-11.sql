-- Publier une image ou une vidéo faite dans une autre appli (décembre 2026).
-- À lancer une fois dans Supabase → SQL Editor (après social-10.sql). Peut être relancé sans risque.
--
-- 1. Vidéos : colonne « video_path » (image_path reste l'image d'aperçu), vidéos MP4 / MOV / WebM acceptées,
--    50 Mo au plus par fichier (la limite d'un envoi sur l'offre gratuite). Le site limite les images à 8 Mo
--    et les vidéos à 60 secondes.
-- 2. Sécurité : une publication ne peut désigner que des fichiers rangés dans le dossier de son auteur.
--    Avant, mettre dans image_path (ou timelapse_path) le chemin de l'image d'un autre, par exemple d'une
--    publication réservée à ses amis, la rendait lisible par tous ceux qui voyaient la publication piégée.

-- ===================== 1. Vidéos =====================
alter table public.posts add column if not exists video_path text;

update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm']
where id = 'posts';

-- ===================== 2. Fichiers de l'auteur seulement =====================
-- « not valid » : vérifié pour toute nouvelle publication ou modification, sans bloquer le script
-- si une ancienne ligne ne respecte pas la règle (la lecture ci-dessous la neutralise de toute façon).
alter table public.posts drop constraint if exists posts_files_own;
alter table public.posts add constraint posts_files_own check (
  (image_path is null or image_path like owner_id::text || '/%')
  and (timelapse_path is null or timelapse_path like owner_id::text || '/%')
  and (video_path is null or video_path like owner_id::text || '/%')
) not valid;

drop policy if exists "posts read visible" on storage.objects;
create policy "posts read visible" on storage.objects for select to authenticated using (
  bucket_id = 'posts' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (
      select 1 from public.posts p
      where (p.image_path = storage.objects.name or p.timelapse_path = storage.objects.name or p.video_path = storage.objects.name)
        and p.owner_id::text = (storage.foldername(storage.objects.name))[1]
        and public.can_view_post(p.id)
    )
  )
);
