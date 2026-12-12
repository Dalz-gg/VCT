'use server';
// Site settings actions (/admin/site): the home page's first screen. Admin is re-checked on the server;
// writes go through the service role into public.site_settings (key home_top, migration 0010).
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/app/admin/actions';
import { requireAdmin } from '@/lib/auth';
import { fixtureHomeTop, siteFixture } from '@/lib/data/settings';
import { missingTable } from '@/lib/engagement/server';
import { checkHomeTop, HOME_TOP_KEY, SETTINGS_SLUG } from '@/lib/site-settings';
import { createAdminSupabase } from '@/lib/supabase/admin';

const NOT_READY: ActionResult = { ok: false, error: 'Supabase が未設定のため保存できません(読み取り専用)。' };
const NO_TABLE: ActionResult = {
  ok: false,
  error: '保存先のテーブルがまだありません。Supabase の SQL Editor で supabase/setup-0010.sql を実行してから、もう一度保存してください。',
};

function refresh() {
  revalidatePath('/');
  revalidatePath('/admin/site');
}

/** Also clears the image of the old store (teams row), so 「はじめに戻す」 really goes back to the built-in screen. */
async function clearLegacy(sb: NonNullable<ReturnType<typeof createAdminSupabase>>) {
  const { data: old } = await sb.from('teams').select('data').eq('slug', SETTINGS_SLUG).maybeSingle<{ data: { _site?: object } }>();
  if (!old) return;
  await sb.from('teams').update({ data: { ...old.data, _site: { ...(old.data?._site || {}), home_hero: null } } }).eq('slug', SETTINGS_SLUG);
}

export async function saveHomeTop(form: unknown): Promise<ActionResult> {
  const v = await requireAdmin();
  const r = checkHomeTop(form);
  if (!r.ok) return r;
  if (siteFixture()) {
    fixtureHomeTop.set({ ...r.value, updated_at: new Date().toISOString() });
    refresh();
    return { ok: true, msg: '保存しました(DEV_SITE_FIXTURE:このサーバーのメモリだけ)。' };
  }
  const sb = createAdminSupabase();
  if (!sb) return NOT_READY;
  const { error } = await sb
    .from('site_settings')
    .upsert({ key: HOME_TOP_KEY, value: r.value, updated_by: v.dev ? null : v.id }, { onConflict: 'key' });
  if (error) return missingTable(error) ? NO_TABLE : { ok: false, error: `保存できませんでした：${error.message}` };
  refresh();
  return { ok: true, msg: '保存しました。トップページには数秒〜1分ほどで反映されます。' };
}

export async function resetHomeTop(): Promise<ActionResult> {
  await requireAdmin();
  if (siteFixture()) {
    fixtureHomeTop.set(null);
    refresh();
    return { ok: true, msg: 'はじめのトップ画面に戻しました。' };
  }
  const sb = createAdminSupabase();
  if (!sb) return NOT_READY;
  const { error } = await sb.from('site_settings').delete().eq('key', HOME_TOP_KEY);
  if (error && !missingTable(error)) return { ok: false, error: `戻せませんでした：${error.message}` };
  await clearLegacy(sb);
  refresh();
  return { ok: true, msg: 'はじめのトップ画面に戻しました。' };
}

/** Signed upload URL: site/home-hero-<time>.<ext> in the news-images bucket (the browser uploads directly). */
export async function createHomeHeroUpload(type: string, size: number): Promise<ActionResult> {
  await requireAdmin();
  const sb = createAdminSupabase();
  if (!sb) return NOT_READY;
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' }[type];
  if (!ext) return { ok: false, error: 'JPEG / PNG / WebP / AVIF の画像を選んでください。' };
  if (!(size > 0 && size <= 5 * 1024 * 1024)) return { ok: false, error: '画像は5MBまでです。' };
  const path = `site/home-hero-${Date.now().toString(36)}.${ext}`;
  const { data, error } = await sb.storage.from('news-images').createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: `アップロードを準備できませんでした：${error?.message || ''}` };
  return { ok: true, path: data.path, token: data.token };
}
