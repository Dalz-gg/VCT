// GET /api/news/counts — like and comment counts for every published article, for the news list cards:
// { configured, counts: { [newsId]: { l: likes, c: visible comments } } }.
// Public data only (news.like_count, comments_public), so it may sit on the CDN for a short while.
import { engagementFixture } from '@/lib/engagement/fixture';
import { NEWS_ID_RE, type NewsCounts } from '@/lib/engagement/types';
import { hasSupabase } from '@/lib/supabase/env';
import { createPublicSupabase } from '@/lib/supabase/server';
import { getNews } from '@/lib/data';

export const dynamic = 'force-dynamic';

const send = (data: NewsCounts, status = 200, cache = 'public, max-age=0, s-maxage=30, stale-while-revalidate=60') =>
  Response.json(data, { status, headers: { 'Cache-Control': cache } });

/** Dev-only: stable fake numbers per article (DEV_ENGAGEMENT_FIXTURE=1). */
async function fixture(): Promise<NewsCounts> {
  const counts: NewsCounts['counts'] = {};
  for (const n of await getNews()) {
    let h = 0;
    for (const ch of n.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    counts[n.id] = { l: h % 7 === 0 ? 0 : h % 120, c: h % 5 === 0 ? 0 : (h >>> 3) % 24 };
  }
  return { configured: true, counts };
}

export async function GET() {
  if (engagementFixture()) return send(await fixture(), 200, 'private, no-store');
  if (!hasSupabase()) return send({ configured: false, counts: {} });
  const pub = createPublicSupabase()!;
  const [newsRes, comRes] = await Promise.all([
    pub.from('news').select('id, like_count').limit(2000),
    pub.from('comments_public').select('news_id').limit(20000),
  ]);
  if (newsRes.error) return send({ configured: true, counts: {} }, 502, 'private, no-store');
  const counts: NewsCounts['counts'] = {};
  for (const r of (newsRes.data || []) as { id: string; like_count: number | null }[]) {
    if (NEWS_ID_RE.test(r.id)) counts[r.id] = { l: r.like_count || 0, c: 0 };
  }
  // Comments are optional (table may be missing on a fresh project): likes still show.
  for (const r of (comRes.data || []) as { news_id: string }[]) {
    const x = counts[r.news_id];
    if (x) x.c += 1;
  }
  return send({ configured: true, counts });
}
