// GET /api/news/<id>/engagement — like count, comments (via comments_public: no ip_hash), the viewer's
// like / グッド state. Private, never cached (the article page itself stays static / ISR).
import { anonKey, COMMENT_COLS, currentUserId, json, toPublic, type CommentRow } from '@/lib/engagement/server';
import { engagementFixture, fixtureData } from '@/lib/engagement/fixture';
import { NEWS_ID_RE, type EngagementData } from '@/lib/engagement/types';
import { turnstileEnabled, turnstileSiteKey } from '@/lib/moderation/turnstile';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { hasSupabase, hasSupabaseAdmin } from '@/lib/supabase/env';
import { createPublicSupabase, createServerSupabase } from '@/lib/supabase/server';


const EMPTY: EngagementData = { configured: false, canWrite: false, likeCount: 0, liked: false, comments: [], myGoods: [], me: null, turnstileSiteKey: null };

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (engagementFixture()) return json(fixtureData());
  if (!hasSupabase() || !NEWS_ID_RE.test(id)) return json(EMPTY);
  const pub = createPublicSupabase()!;

  const [newsRes, comRes, uid, key] = await Promise.all([
    pub.from('news').select('id, like_count').eq('id', id).maybeSingle<{ id: string; like_count: number }>(),
    pub.from('comments_public').select(COMMENT_COLS).eq('news_id', id).order('created_at', { ascending: false }).limit(500),
    currentUserId(false),
    anonKey(false),
  ]);
  if (newsRes.error || comRes.error) return json({ ...EMPTY, configured: true, error: '読み込めませんでした' }, 502);
  if (!newsRes.data) return json({ ...EMPTY, configured: true, error: 'not found' }, 404);

  const comments = ((comRes.data || []) as CommentRow[]).map(toPublic);
  let liked = false;
  let myGoods: string[] = [];
  let me: EngagementData['me'] = null;
  const admin = createAdminSupabase();
  if (admin && (uid || key)) {
    const who = (q: any) => (uid ? q.eq('profile_id', uid) : q.eq('anon_key', key)); // eslint-disable-line @typescript-eslint/no-explicit-any
    const ids = comments.map((c) => c.id);
    const [l, g] = await Promise.all([
      who(admin.from('news_likes').select('id').eq('news_id', id)).limit(1),
      ids.length ? who(admin.from('comment_votes').select('comment_id').in('comment_id', ids)) : Promise.resolve({ data: [] }),
    ]);
    liked = !!l.data?.length;
    myGoods = ((g.data || []) as { comment_id: string }[]).map((r) => r.comment_id);
  }
  if (uid) {
    const sb = await createServerSupabase();
    const { data: p } = (await sb?.from('profiles').select('display_name, avatar_url').eq('id', uid).maybeSingle()) || { data: null };
    me = { name: p?.display_name || 'Discord ユーザー', avatar: p?.avatar_url || null };
  }
  return json({
    configured: true,
    canWrite: hasSupabaseAdmin(),
    likeCount: newsRes.data.like_count || 0,
    liked,
    comments,
    myGoods,
    me,
    turnstileSiteKey: turnstileEnabled() ? turnstileSiteKey() : null,
  } satisfies EngagementData);
}
