import 'server-only';
// グッド (comment_votes) and 通報 (reports). One per profile / device; enforced by unique constraints.
import { isUuid, validateReport } from '../moderation/validate';
import { createAdminSupabase } from '../supabase/admin';
import { createPublicSupabase } from '../supabase/server';
import { anonKey, badOrigin, currentUserId, fail, json, readJson } from './server';

async function visibleComment(id: string): Promise<boolean> {
  const pub = createPublicSupabase();
  if (!pub || !isUuid(id)) return false;
  const { data } = await pub.from('comments').select('id').eq('id', id).maybeSingle();
  return !!data; // RLS: visible comments on public articles only
}

export async function toggleGood(req: Request, commentId: string): Promise<Response> {
  if (badOrigin(req)) return fail('不正なリクエストです。', 403);
  const admin = createAdminSupabase();
  if (!admin) return fail('準備中です。', 503);
  if (!(await visibleComment(commentId))) return fail('コメントが見つかりません。', 404);
  const want = (await readJson(req))?.good !== false;
  const uid = await currentUserId(true);
  const key = uid ? null : await anonKey(true);
  if (want) {
    const { error } = await admin
      .from('comment_votes')
      .upsert({ comment_id: commentId, ...(uid ? { profile_id: uid } : { anon_key: key }) }, { onConflict: uid ? 'comment_id,profile_id' : 'comment_id,anon_key', ignoreDuplicates: true });
    if (error) return fail('グッドできませんでした。', 500);
  } else {
    const q = admin.from('comment_votes').delete().eq('comment_id', commentId);
    const { error } = await (uid ? q.eq('profile_id', uid) : q.eq('anon_key', key!));
    if (error) return fail('取り消せませんでした。', 500);
  }
  const { data } = await admin.from('comments').select('good_count').eq('id', commentId).maybeSingle<{ good_count: number }>();
  return json({ ok: true, good: want, count: data?.good_count ?? 0 });
}

export async function report(req: Request, commentId: string): Promise<Response> {
  if (badOrigin(req)) return fail('不正なリクエストです。', 403);
  const admin = createAdminSupabase();
  if (!admin) return fail('準備中です。', 503);
  const input = await readJson(req);
  const v = validateReport({ reason: input?.reason, text: input?.text });
  if (!v.ok) return fail(v.error, 400, { field: v.field });
  if (!(await visibleComment(commentId))) return fail('コメントが見つかりません。', 404);
  const uid = await currentUserId(true);
  const key = uid ? null : await anonKey(true);
  const { error } = await admin
    .from('reports')
    .upsert(
      { comment_id: commentId, reason: v.reason, ...(uid ? { profile_id: uid } : { anon_key: key }) },
      { onConflict: uid ? 'comment_id,profile_id' : 'comment_id,anon_key', ignoreDuplicates: true },
    );
  if (error) return fail('通報できませんでした。', 500);
  return json({ ok: true });
}
