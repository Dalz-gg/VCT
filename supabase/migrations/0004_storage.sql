-- =====================================================================
-- 0004_storage.sql — Storage bucket for news images.
--   news-images: public read (public bucket + select policy), admin write.
--   The service role bypasses these policies.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('news-images', 'news-images', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "news-images public read"  on storage.objects;
drop policy if exists "news-images admin insert" on storage.objects;
drop policy if exists "news-images admin update" on storage.objects;
drop policy if exists "news-images admin delete" on storage.objects;

create policy "news-images public read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'news-images');

create policy "news-images admin insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'news-images' and public.is_admin());

create policy "news-images admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'news-images' and public.is_admin())
  with check (bucket_id = 'news-images' and public.is_admin());

create policy "news-images admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'news-images' and public.is_admin());
