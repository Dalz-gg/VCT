// POST /api/news/<id>/like  {like: boolean} — one like per profile (logged in) or per device (anon_key cookie).
import { anonKey, badOrigin, currentUserId, fail, json, readJson } from '@/lib/engagement/server';
import { NEWS_ID_RE } from '@/lib/engagement/types';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { createPublicSupabase } from '@/lib/supabase/server';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (badOrigin(req)) return fail('不正なリクエストです。', 403);
  const admin = createAdminSupabase();
  const pub = createPublicSupabase();
  if (!admin || !pub) return fail('いいねは準備中です。', 503);
  if (!NEWS_ID_RE.test(id)) return fail('記事が見つかりません。', 404);
  const body = await readJson(req);
  const want = body?.like !== false;

  // only published articles (anon RLS decides)
  const { data: news } = await pub.from('news').select('id').eq('id', id).maybeSingle();
  if (!news) return fail('記事が見つかりません。', 404);

  const uid = await currentUserId(true);
  const key = uid ? null : await anonKey(true);
  const who = uid ? { profile_id: uid } : { anon_key: key! };
  if (want) {
    const { error } = await admin
      .from('news_likes')
      .upsert({ news_id: id, ...who }, { onConflict: uid ? 'news_id,profile_id' : 'news_id,anon_key', ignoreDuplicates: true });
    if (error) return fail('いいねできませんでした。', 500);
  } else {
    let q = admin.from('news_likes').delete().eq('news_id', id);
    q = uid ? q.eq('profile_id', uid) : q.eq('anon_key', key!);
    const { error } = await q;
    if (error) return fail('取り消せませんでした。', 500);
  }
  const { data: n } = await admin.from('news').select('like_count').eq('id', id).maybeSingle<{ like_count: number }>();
  return json({ ok: true, liked: want, likeCount: n?.like_count ?? 0 });
}
