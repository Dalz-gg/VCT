-- =====================================================================
-- 0002_functions_triggers.sql — helpers, profile sync, comment rules,
-- counters, auto-hide on reports.
-- All trigger functions that touch other tables are SECURITY DEFINER with an
-- empty search_path, so they work regardless of the caller's RLS view.
-- =====================================================================

-- ---------------------------------------------------------------------
-- is_admin(): true when the current JWT user has profiles.role = 'admin'
-- SECURITY DEFINER so it can read profiles without recursing into RLS.
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;
comment on function public.is_admin() is 'True when auth.uid() has profiles.role = admin. Used by RLS policies.';
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Profiles from Discord metadata (auth.users.raw_user_meta_data)
--   provider_id            → discord_id
--   custom_claims.global_name / full_name / name → display_name
--   avatar_url             → avatar_url
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, discord_id, display_name, avatar_url)
  values (
    new.id,
    nullif(coalesce(meta ->> 'provider_id', meta ->> 'sub'), ''),
    left(coalesce(
      nullif(meta -> 'custom_claims' ->> 'global_name', ''),
      nullif(meta ->> 'full_name', ''),
      nullif(meta ->> 'name', ''),
      nullif(meta ->> 'user_name', '')
    ), 64),
    left(nullif(meta ->> 'avatar_url', ''), 500)
  )
  on conflict do nothing;   -- never block a sign-up
  return new;
end;
$$;

create or replace function public.handle_user_meta_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  -- Keep Discord id / avatar fresh; display_name is user-editable so it is left alone.
  update public.profiles p
     set discord_id = coalesce(nullif(coalesce(meta ->> 'provider_id', meta ->> 'sub'), ''), p.discord_id),
         avatar_url = coalesce(left(nullif(meta ->> 'avatar_url', ''), 500), p.avatar_url)
   where p.id = new.id;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.handle_user_meta_update() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists on_auth_user_meta_updated on auth.users;
create trigger on_auth_user_meta_updated
  after update of raw_user_meta_data on auth.users
  for each row
  when (old.raw_user_meta_data is distinct from new.raw_user_meta_data)
  execute function public.handle_user_meta_update();

-- Users may edit their own profile, but not role / discord_id / id.
-- (Admins and the service role / SQL editor may.)
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.role is distinct from old.role
      or new.discord_id is distinct from old.discord_id
      or new.id is distinct from old.id)
     and current_user in ('anon', 'authenticated')
     and not public.is_admin() then
    raise exception 'only admins can change role / discord_id'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_protect_columns
  before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- ---------------------------------------------------------------------
-- Comments: replies are one level deep and stay on the same article
-- ---------------------------------------------------------------------
create or replace function public.enforce_comment_reply_depth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
begin
  if new.parent_id is null then
    return new;
  end if;

  select c.parent_id, c.news_id into p
    from public.comments c where c.id = new.parent_id;

  if not found then
    raise exception 'parent comment % does not exist', new.parent_id
      using errcode = '23503';
  end if;
  if p.parent_id is not null then
    raise exception 'replies can only be one level deep (parent is itself a reply)'
      using errcode = '23514';
  end if;
  if p.news_id <> new.news_id then
    raise exception 'reply must belong to the same news article as its parent'
      using errcode = '23514';
  end if;
  -- A comment that already has replies cannot itself become a reply.
  if tg_op = 'UPDATE' and exists (select 1 from public.comments c where c.parent_id = new.id) then
    raise exception 'a comment with replies cannot become a reply'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger comments_reply_depth
  before insert or update of parent_id, news_id on public.comments
  for each row execute function public.enforce_comment_reply_depth();

-- ---------------------------------------------------------------------
-- Counters
-- ---------------------------------------------------------------------
create or replace function public.bump_news_like_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.news set like_count = like_count + 1 where id = new.news_id;
  elsif tg_op = 'DELETE' then
    update public.news set like_count = greatest(like_count - 1, 0) where id = old.news_id;
  end if;
  return null;
end;
$$;

create trigger news_likes_count
  after insert or delete on public.news_likes
  for each row execute function public.bump_news_like_count();

create or replace function public.bump_comment_good_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.comments set good_count = good_count + 1 where id = new.comment_id;
  elsif tg_op = 'DELETE' then
    update public.comments set good_count = greatest(good_count - 1, 0) where id = old.comment_id;
  end if;
  return null;
end;
$$;

create trigger comment_votes_count
  after insert or delete on public.comment_votes
  for each row execute function public.bump_comment_good_count();

-- ---------------------------------------------------------------------
-- Reports: report_count = unresolved reports; at 3 a visible comment is hidden.
-- ---------------------------------------------------------------------
create or replace function public.refresh_comment_reports(p_comment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  open_reports integer;
begin
  select count(*) into open_reports
    from public.reports r
   where r.comment_id = p_comment_id and not r.resolved;

  update public.comments c
     set report_count = open_reports,
         status = case when c.status = 'visible' and open_reports >= 3 then 'hidden' else c.status end
   where c.id = p_comment_id
     and (c.report_count is distinct from open_reports
          or (c.status = 'visible' and open_reports >= 3));
end;
$$;
revoke all on function public.refresh_comment_reports(uuid) from public, anon, authenticated;

create or replace function public.on_report_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.refresh_comment_reports(new.comment_id);
  end if;
  if tg_op in ('UPDATE', 'DELETE') and (tg_op = 'DELETE' or old.comment_id <> new.comment_id) then
    perform public.refresh_comment_reports(old.comment_id);
  end if;
  return null;
end;
$$;

create trigger reports_refresh_comment
  after insert or update or delete on public.reports
  for each row execute function public.on_report_change();

-- Stamp resolved_at / resolved_by when a report is resolved.
create or replace function public.stamp_report_resolution()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.resolved and not old.resolved then
    new.resolved_at := coalesce(new.resolved_at, now());
    new.resolved_by := coalesce(new.resolved_by, auth.uid());
  elsif not new.resolved then
    new.resolved_at := null;
    new.resolved_by := null;
  end if;
  return new;
end;
$$;

create trigger reports_stamp_resolution
  before update of resolved on public.reports
  for each row execute function public.stamp_report_resolution();

-- When an admin restores a hidden comment (hidden → visible), its open
-- reports are resolved so it is not immediately re-hidden by the next report.
create or replace function public.on_comment_restored()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.reports
     set resolved = true
   where comment_id = new.id and not resolved;
  return null;
end;
$$;

create trigger comments_restored
  after update of status on public.comments
  for each row
  when (old.status = 'hidden' and new.status = 'visible')
  execute function public.on_comment_restored();
