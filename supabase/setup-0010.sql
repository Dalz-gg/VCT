-- 0010 だけを当てるためのファイル(0001〜0009 は適用済みの前提。0007〜0009 が未適用でも当てられます)。
-- Supabase ダッシュボード → SQL Editor → New query に全部貼って Run。何度実行しても大丈夫です。
-- 管理ページ「トップ画面」(/admin/site)で、トップページの最初の画面(見出し・説明文・ボタン・画像)を保存するためのテーブルです。

-- =====================================================================
-- 0010_site_settings.sql — site-wide settings edited on /admin/site (key → JSON value).
--
-- * site_settings   one row per setting. key `home_top` = the home page's first screen (kicker, title,
--                   lead, buttons, top image). The site validates the value (web/lib/site-settings.ts)
--                   and falls back to the built-in content when the row is missing or broken.
--
-- RLS: anyone may read (the home page is public); only admins (is_admin()) write. The Next.js admin page
-- writes with the service role after its own admin check. Safe to run more than once. Requires 0001–0006.
-- =====================================================================

create table if not exists public.site_settings (
  key         text primary key check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  value       jsonb not null check (jsonb_typeof(value) = 'object' and pg_column_size(value) <= 16384),
  updated_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.site_settings is 'Site settings from /admin/site (home_top = the home page''s first screen). Public read, admin write.';

drop trigger if exists site_settings_set_updated_at on public.site_settings;
create trigger site_settings_set_updated_at before update on public.site_settings
  for each row execute function public.set_updated_at();

alter table public.site_settings enable row level security;

drop policy if exists site_settings_public_read  on public.site_settings;
drop policy if exists site_settings_admin_insert on public.site_settings;
drop policy if exists site_settings_admin_update on public.site_settings;
drop policy if exists site_settings_admin_delete on public.site_settings;
create policy site_settings_public_read on public.site_settings
  for select to anon, authenticated using (true);
create policy site_settings_admin_insert on public.site_settings
  for insert to authenticated with check (public.is_admin());
create policy site_settings_admin_update on public.site_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy site_settings_admin_delete on public.site_settings
  for delete to authenticated using (public.is_admin());

-- Grants (same model as 0006: RLS decides rows, these decide tables)
revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;   -- RLS: admins only
grant all on public.site_settings to service_role;

-- PostgREST: pick up the new table now
notify pgrst, 'reload schema';
