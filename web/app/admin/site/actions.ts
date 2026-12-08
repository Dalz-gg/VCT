'use server';
// Site settings actions (/admin/site): the home page's top image. Admin is re-checked on the server;
// writes go through the service role into the reserved teams row (see lib/site-settings.ts).
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/app/admin/actions';
import { requireAdmin } from '@/lib/auth';
import { checkHomeHero, SETTINGS_SLUG, type HomeHero } from '@/lib/site-settings';
import { createAdminSupabase } from '@/lib/supabase/admin';

const NOT_READY: ActionResult = { ok: false, error: 'Supabase が未設定のため保存できません(読み取り専用)。' };

async function writeSettings(home_hero: (HomeHero & { updated_at: string }) | null): Promise<ActionResult> {
  const sb = createAdminSupabase();
  if (!sb) return NOT_READY;
  const { data: old } = await sb.from('teams').select('data').eq('slug', SETTINGS_SLUG).maybeSingle<{ data: { _site?: object } }>();
  const site = { ...(old?.data?._site || {}), home_hero };
  const { error } = await sb.from('teams').upsert(
    { slug: SETTINGS_SLUG, name: 'サイト設定', region: 'Site', tier: 'settings', data: { _site: site }, updated_at: new Date().toISOString() },
    { onConflict: 'slug' },
  );
  if (error) return { ok: false, error: `保存できませんでした：${error.message}` };
  revalidatePath('/');
  revalidatePath('/admin/site');
  return { ok: true };
}

export async function saveHomeHero(form: Partial<HomeHero>): Promise<ActionResult> {
  await requireAdmin();
  const r = checkHomeHero(form);
  if (!r.ok) return r;
  const w = await writeSettings({ ...r.hero, updated_at: new Date().toISOString() });
  return w.ok ? { ok: true, msg: '保存しました。トップページには数秒〜1分ほどで反映されます。' } : w;
}

export async function resetHomeHero(): Promise<ActionResult> {
  await requireAdmin();
  const w = await writeSettings(null);
  return w.ok ? { ok: true, msg: 'はじめの画像(トロフィー)に戻しました。' } : w;
}

/** Signed upload URL: site/home-hero-<time>.<ext> in the news-images bucket (the browser uploads directly). */
export async function createHomeHeroUpload(type: string, size: number): Promise<ActionResult> {
  await requireAdmin();
  const sb = createAdminSupabase();
  if (!sb) return NOT_READY;
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' }[type];
  if (!ext) return { ok: false, error: 'JPEG / PNG / WebP の画像を選んでください。' };
  if (!(size > 0 && size <= 5 * 1024 * 1024)) return { ok: false, error: '画像は5MBまでです。' };
  const path = `site/home-hero-${Date.now().toString(36)}.${ext}`;
  const { data, error } = await sb.storage.from('news-images').createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: `アップロードを準備できませんでした：${error?.message || ''}` };
  return { ok: true, path: data.path, token: data.token };
}
