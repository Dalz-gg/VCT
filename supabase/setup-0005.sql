-- 0005 だけを当てるためのファイル(0001〜0004 は適用済みの前提)。
-- Supabase ダッシュボード → SQL Editor → New query に全部貼って Run。何度実行しても大丈夫です。

-- =====================================================================
-- 0005_moderation.sql — temporary comment blocks by hashed IP (admin page).
-- Run after 0001-0004. Same content as supabase/setup-0005.sql (for the SQL Editor).
--
--   comment_blocks: "this ip_hash may not comment until expires_at".
--   Written by the Next.js admin page with the service role; RLS: admins only
--   (anon has no access at all). Expired rows are deleted by the nightly cron
--   (/api/cron/cleanup), which also nulls comments.ip_hash older than 30 days.
-- =====================================================================

create table if not exists public.comment_blocks (
  id          bigint generated always as identity primary key,
  ip_hash     text not null check (char_length(ip_hash) between 16 and 128),
  reason      text check (reason is null or char_length(reason) <= 200),
  expires_at  timestamptz not null,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint comment_blocks_future check (expires_at > created_at)
);
comment on table public.comment_blocks is 'Temporary comment bans by salted IP hash (admin moderation). Never readable by anon.';
create index if not exists comment_blocks_lookup_idx on public.comment_blocks (ip_hash, expires_at);

alter table public.comment_blocks enable row level security;

drop policy if exists comment_blocks_admin_read   on public.comment_blocks;
drop policy if exists comment_blocks_admin_insert on public.comment_blocks;
drop policy if exists comment_blocks_admin_update on public.comment_blocks;
drop policy if exists comment_blocks_admin_delete on public.comment_blocks;
create policy comment_blocks_admin_read on public.comment_blocks
  for select to authenticated using (public.is_admin());
create policy comment_blocks_admin_insert on public.comment_blocks
  for insert to authenticated with check (public.is_admin());
create policy comment_blocks_admin_update on public.comment_blocks
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy comment_blocks_admin_delete on public.comment_blocks
  for delete to authenticated using (public.is_admin());

revoke all on public.comment_blocks from anon;
revoke truncate, references, trigger on public.comment_blocks from authenticated;
grant all on public.comment_blocks to service_role;
