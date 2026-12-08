'use server';
// Admin Server Actions. Every action re-checks admin on the server (requireAdmin) and then writes with the
// service-role client. News changes revalidate the affected static pages.
import { revalidatePath } from 'next/cache';
import { draftToRow, type NewsDraft } from '@/lib/admin/news-form';
import { requireAdmin } from '@/lib/auth';
import { getTeams } from '@/lib/data';
import { missingTable } from '@/lib/engagement/server';
import { isUuid } from '@/lib/moderation/validate';
import { createAdminSupabase } from '@/lib/supabase/admin';

export type ActionResult = { ok: true; id?: string; msg?: string; path?: string; token?: string } | { ok: false; error: string };

const NOT_READY: ActionResult = { ok: false, error: 'Supabase が未設定のため保存できません(読み取り専用)。' };

function revalidateNews(id: string, teams: string[]) {
  for (const p of ['/', '/news', `/news/${id}`, '/news/feed.xml', '/admin']) revalidatePath(p);
  for (const t of new Set(teams)) revalidatePath(`/teams/${t}`);
}

export async function saveNews(draft: NewsDraft, intent: 'save' | 'publish' | 'unpublish'): Promise<ActionResult> {
  await requireAdmin();
  const sb = createAdminSupabase();
  if (!sb) return NOT_READY;
  const slugs = new Set((await getTeams()).map((t) => t.slug));
  const r = draftToRow(draft, intent, slugs);
  if (!r.ok) return r;
  const row = r.row;
  let oldTeams: string[] = [];
  if (draft.id) {
    const { data: old } = await sb.from('news').select('teams').eq('id', draft.id).maybeSingle<{ teams: string[] }>();
    if (!old) return { ok: false, error: '記事が見つかりません(削除された可能性があります)。' };
    oldTeams = old.teams || [];
    const { error } = await sb.from('news').update(row).eq('id', draft.id);
    if (error) return { ok: false, error: `保存できませんでした：${error.message}` };
  } else {
    const { error } = await sb.from('news').insert({ ...row, created_by: 'admin' });
    if (error) return { ok: false, error: error.code === '23505' ? `同じ ID の記事があります：${row.id}` : `保存できませんでした：${error.message}` };
  }
  revalidateNews(row.id, [...oldTeams, ...row.teams]);
  const msg = row.status === 'published' ? '公開しました。' : row.status === 'scheduled' ? '予約しました。公開日時になると表示されます。' : '保存しました。';
  return { ok: true, id: row.id, msg };
}

export async function deleteNews(id: string): Promise<ActionResult> {
  await requireAdmin();
  const sb = createAdminSupabase();
  if (!sb) return NOT_READY;
  const { data: old } = await sb.from('news').select('teams, image_path').eq('id', id).maybeSingle<{ teams: string[]; image_path: string | null }>();
  const { error } = await sb.from('news').delete().eq('id', id);
  if (error) return { ok: false, error: `削除できませんでした：${error.message}` };
  if (old?.image_path && !/^\/?assets\//.test(old.image_path)) await sb.storage.from('news-images').remove([old.image_path]);
  revalidateNews(id, old?.teams || []);
  return { ok: true, msg: '削除しました。' };
}

/** Signed upload URL for the news-images bucket (the browser uploads directly: no 4.5 MB function body limit). */
export async function createImageUpload(folder: string, filename: string, type: string, size: number): Promise<ActionResult> {
  await requireAdmin();
  const sb = createAdminSupabase();
  if (!sb) return NOT_READY;
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif' }[type];
  if (!ext) return { ok: false, error: 'JPEG / PNG / WebP / AVIF / GIF の画像を選んでください。' };
  if (!(size > 0 && size <= 5 * 1024 * 1024)) return { ok: false, error: '画像は5MBまでです。' };
  const base = (filename.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'image').slice(0, 40);
  const dir = /^[a-z0-9][a-z0-9-]{0,100}$/.test(folder) ? folder : 'misc';
  const path = `${dir}/${Date.now().toString(36)}-${base}.${ext}`;
  const { data, error } = await sb.storage.from('news-images').createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: `アップロードを準備できませんでした：${error?.message || ''}` };
  return { ok: true, path: data.path, token: data.token };
}

// ------------------------------------------------------------------ comments
export async function moderateComment(id: string, action: 'restore' | 'delete' | 'dismiss' | 'block24h' | 'block7d'): Promise<ActionResult> {
  const v = await requireAdmin();
  const sb = createAdminSupabase();
  if (!sb) return NOT_READY;
  if (!isUuid(id)) return { ok: false, error: 'コメントが見つかりません。' };
  const { data: c } = await sb.from('comments').select('id, news_id, status, ip_hash, profile_id').eq('id', id).maybeSingle<{ id: string; news_id: string; status: string; ip_hash: string | null; profile_id: string | null }>();
  if (!c) return { ok: false, error: 'コメントが見つかりません。' };
  const resolveReports = () => sb.from('reports').update({ resolved: true, resolved_by: v.id }).eq('comment_id', id).eq('resolved', false);
  let msg = '';
  if (action === 'restore') {
    // resolve the open reports first (records who resolved them), then hidden → visible.
    // (trigger comments_restored would also resolve them, but without resolved_by: the service role has no auth.uid())
    await resolveReports();
    const { error } = await sb.from('comments').update({ status: 'visible' }).eq('id', id);
    if (error) return { ok: false, error: error.message };
    msg = '表示に戻しました。';
  } else if (action === 'delete') {
    const { error } = await sb.from('comments').update({ status: 'deleted' }).eq('id', id);
    if (error) return { ok: false, error: error.message };
    await resolveReports();
    msg = '削除しました(返信は「表示されていません」の下に残ります)。';
  } else if (action === 'dismiss') {
    const { error } = await resolveReports();
    if (error) return { ok: false, error: error.message };
    msg = '通報を解決済みにしました。';
  } else {
    if (c.profile_id) return { ok: false, error: 'ログインユーザーのコメントです(IP ブロックは匿名コメント用)。' };
    if (!c.ip_hash) return { ok: false, error: 'このコメントには IP の記録がありません(30日を過ぎると消えます)。' };
    const hours = action === 'block24h' ? 24 : 24 * 7;
    const { error } = await sb.from('comment_blocks').insert({
      ip_hash: c.ip_hash,
      reason: `comment ${id}`,
      expires_at: new Date(Date.now() + hours * 3600 * 1000).toISOString(),
      created_by: v.id,
    });
    if (error) return { ok: false, error: missingTable(error) ? 'ブロック用のテーブルがありません。supabase/setup-0005.sql を実行してください。' : error.message };
    msg = hours === 24 ? '24時間ブロックしました。' : '7日間ブロックしました。';
  }
  revalidatePath('/admin/comments');
  revalidatePath('/admin');
  return { ok: true, msg };
}

// ------------------------------------------------------------------ X images
export type XImageResult = { ok: true; src: string; post: string; account: string; alt: string; images: string[] } | { ok: false; error: string };

/** Reads an X post (public syndication endpoint) and returns its photo URLs (pbs.twimg.com, name=medium). */
export async function xImageFromPost(postUrl: string): Promise<XImageResult> {
  await requireAdmin();
  const m = (postUrl || '').trim().match(/^https:\/\/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d{5,25})/);
  if (!m) return { ok: false, error: 'X の投稿 URL(https://x.com/…/status/…)を入れてください。' };
  try {
    const res = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${m[2]}&token=a`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok) return { ok: false, error: `投稿を読めませんでした(${res.status})。削除されたか、非公開の可能性があります。` };
    const d = (await res.json()) as { user?: { screen_name?: string }; text?: string; mediaDetails?: { type?: string; media_url_https?: string }[]; photos?: { url?: string }[] };
    const raw = [
      ...(d.mediaDetails || []).map((x) => x.media_url_https || ''),
      ...(d.photos || []).map((x) => x.url || ''),
    ].filter((u) => /^https:\/\/pbs\.twimg\.com\//.test(u));
    const images = [...new Set(raw)].map((u) => (u.includes('?') ? u : `${u}?name=medium`));
    if (!images.length) return { ok: false, error: 'この投稿には画像がありません(動画だけの投稿も取り込めません)。' };
    const account = `@${d.user?.screen_name || m[1]}`;
    const alt = (d.text || '').replace(/https:\/\/t\.co\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
    return { ok: true, src: images[0], post: `https://x.com/${d.user?.screen_name || m[1]}/status/${m[2]}`, account, alt, images };
  } catch (e) {
    return { ok: false, error: `投稿を読めませんでした：${(e as Error).message}` };
  }
}
