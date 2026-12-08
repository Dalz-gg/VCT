'use server';
// Team editor actions (/admin/teams). Admin is re-checked on the server; writes go through the service role.
// A saved team is stored whole in public.teams.data with an `_admin` marker; the site then uses it instead of
// data/teams/<slug>.json (lib/data/teams.ts). 「元に戻す」 removes the marker (back to the JSON file).
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/app/admin/actions';
import { applyTeamForm, type TeamForm } from '@/lib/admin/team-form';
import { requireAdmin } from '@/lib/auth';
import { getFileTeam, getTeam } from '@/lib/data';
import { createAdminSupabase } from '@/lib/supabase/admin';
import type { Team } from '@/lib/types';

const NOT_READY: ActionResult = { ok: false, error: 'Supabase が未設定のため保存できません(読み取り専用)。' };
const SLUG = /^[a-z0-9][a-z0-9-]{0,60}$/;

function row(t: Team) {
  const short = (t.short || '').trim();
  return {
    slug: t.slug,
    name: t.name,
    short: short && short.length <= 12 ? short : null,
    region: t.region || null,
    tier: t.tier || null,
    team_color: /^#[0-9A-Fa-f]{6}$/.test(t.team_color || '') ? t.team_color : null,
    data: t,
    updated_at: new Date().toISOString(),
  };
}

// Logos and team images show up on most pages (cards, LIVE, news tags): refresh the whole site.
const refreshAll = () => revalidatePath('/', 'layout');

export async function saveTeam(slug: string, form: TeamForm): Promise<ActionResult> {
  await requireAdmin();
  const sb = createAdminSupabase();
  if (!sb) return NOT_READY;
  if (!SLUG.test(slug)) return { ok: false, error: 'チームが見つかりません。' };
  const base = await getTeam(slug);
  if (!base) return { ok: false, error: 'チームが見つかりません。' };
  const r = applyTeamForm(base, form);
  if (!r.ok) return r;
  const { error } = await sb.from('teams').upsert(row(r.team), { onConflict: 'slug' });
  if (error) return { ok: false, error: `保存できませんでした：${error.message}` };
  refreshAll();
  return { ok: true, msg: '保存しました。サイトには数秒〜1分ほどで反映されます。' };
}

export async function resetTeam(slug: string): Promise<ActionResult> {
  await requireAdmin();
  const sb = createAdminSupabase();
  if (!sb) return NOT_READY;
  const file = SLUG.test(slug) ? getFileTeam(slug) : null;
  if (!file) return { ok: false, error: 'このチームには元のデータがありません。' };
  const { error } = await sb.from('teams').upsert(row(file), { onConflict: 'slug' });
  if (error) return { ok: false, error: `元に戻せませんでした：${error.message}` };
  refreshAll();
  return { ok: true, msg: '編集前(サイトの元のデータ)に戻しました。' };
}

/** Signed upload URL: teams/<slug>/<kind>-<time>.<ext> in the news-images bucket (the browser uploads directly). */
export async function createTeamImageUpload(slug: string, kind: string, type: string, size: number): Promise<ActionResult> {
  await requireAdmin();
  const sb = createAdminSupabase();
  if (!sb) return NOT_READY;
  if (!SLUG.test(slug) || !(await getTeam(slug))) return { ok: false, error: 'チームが見つかりません。' };
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif' }[type];
  if (!ext) return { ok: false, error: 'JPEG / PNG / WebP の画像を選んでください(ロゴは背景が透明な PNG がおすすめ)。' };
  if (!(size > 0 && size <= 5 * 1024 * 1024)) return { ok: false, error: '画像は5MBまでです。' };
  const k = (kind.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'image').slice(0, 30);
  const path = `teams/${slug}/${k}-${Date.now().toString(36)}.${ext}`;
  const { data, error } = await sb.storage.from('news-images').createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: `アップロードを準備できませんでした：${error?.message || ''}` };
  return { ok: true, path: data.path, token: data.token };
}
