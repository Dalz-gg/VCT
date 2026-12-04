import { cache } from 'react';
import { createPublicSupabase } from '../supabase/server';
import { storagePublicUrl } from '../supabase/env';
import { jstDate } from '../time';
import { NEWS_CATS, type ImageCredit, type NewsCategory, type NewsItem, type Source, type XImage, type XPostCache } from '../types';
import { readJSON, readJSONDir } from './source';

const str = (x: unknown) => (typeof x === 'string' ? x.trim() : typeof x === 'number' ? String(x) : '');
const arr = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
const validDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.trim()) && !Number.isNaN(Date.parse(d.trim()));
const slugs = (x: unknown) => arr<unknown>(x).map((s) => String(s).toLowerCase()).filter((s) => /^[a-z0-9][a-z0-9-]*$/.test(s));
const cat = (x: unknown): NewsCategory => ((NEWS_CATS as readonly string[]).includes(str(x)) ? (str(x) as NewsCategory) : 'その他');
const newest = (a: NewsItem, b: NewsItem) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id);

/** data/news/*.json (same normalisation as scripts/build.mjs loadNews). Fallback when Supabase is not set up. */
function newsFromJson(): NewsItem[] {
  const map = new Map<string, NewsItem>();
  for (const [base, raw] of readJSONDir<Record<string, unknown>>('news')) {
    const id = String(raw.id || base).toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || id === 'index' || id === 'feed') {
      console.warn(`! ニュースの id が不正です: data/news/${base}.json`);
      continue;
    }
    if (!str(raw.title)) {
      console.warn(`! ニュースに title がありません: data/news/${base}.json`);
      continue;
    }
    const date = validDate(raw.date) ? raw.date.trim() : id.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || '';
    const body = Array.isArray(raw.body) ? raw.body.map(str).filter(Boolean) : str(raw.body) ? [str(raw.body)] : [];
    map.set(id, {
      ...(raw as unknown as NewsItem),
      id,
      date,
      category: cat(raw.category),
      body,
      title: str(raw.title),
      summary: str(raw.summary),
      teams: slugs(raw.teams),
      regions: arr<unknown>(raw.regions).map(str).filter(Boolean),
    });
  }
  return [...map.values()].sort(newest);
}

/** Columns of public.news that the site renders (see supabase/migrations/0001_init.sql). */
export interface NewsRow {
  id: string;
  title: string;
  summary: string | null;
  body: unknown;
  category: string | null;
  regions: string[] | null;
  teams: string[] | null;
  fact_status: 'confirmed' | 'reported' | 'unverified';
  sources: unknown;
  x_posts: string[] | null;
  x_image: XImage | null;
  image_path: string | null;
  image_credit: string | null;
  published_at: string | null;
}
export const NEWS_COLS = 'id, title, summary, body, category, regions, teams, fact_status, sources, x_posts, x_image, image_path, image_credit, published_at';

/** image_credit is a text column: plain text, or a JSON ImageCredit (from the seed of data/news). */
function credit(x: string | null): ImageCredit | string | null {
  const s = str(x);
  if (!s) return null;
  if (s.startsWith('{')) {
    try {
      return JSON.parse(s) as ImageCredit;
    } catch {
      /* plain text */
    }
  }
  return s;
}

export function rowToNews(r: NewsRow): NewsItem {
  const path = str(r.image_path);
  // "assets/…" = a file in public/ (seeded from the static site); anything else = Storage object path
  const local = /^\/?assets\//.test(path);
  return {
    id: r.id,
    date: jstDate(r.published_at) || r.id.slice(0, 10),
    title: str(r.title),
    summary: str(r.summary),
    body: arr<unknown>(r.body).map(str).filter(Boolean),
    category: cat(r.category),
    regions: arr<unknown>(r.regions).map(str).filter(Boolean),
    teams: slugs(r.teams),
    status: r.fact_status,
    sources: arr<Source>(r.sources),
    x_posts: arr<string>(r.x_posts),
    x_image: r.x_image && typeof r.x_image === 'object' ? r.x_image : null,
    image: local ? path.replace(/^\//, '') : null,
    image_url: path && !local ? storagePublicUrl(path) : null,
    image_credit: credit(r.image_credit),
  };
}

// During `next build` (and `next dev`), an unreachable project falls back to the JSON (and is not retried for a
// minute, so ~100 pages do not each wait for it). In production at runtime an error is thrown instead: ISR then
// keeps serving the last good version of the page rather than replacing it with the JSON copy.
const fallbackOk = () => process.env.NEXT_PHASE === 'phase-production-build' || process.env.NODE_ENV !== 'production';
let downUntil = 0;

/** Published news from Supabase (null = not configured, or unreachable during the build → JSON fallback). */
async function newsFromSupabase(): Promise<NewsItem[] | null> {
  const sb = createPublicSupabase();
  if (!sb || (fallbackOk() && Date.now() < downUntil)) return null;
  try {
    const { data, error } = await sb
      .from('news')
      .select(NEWS_COLS)
      .in('status', ['published', 'scheduled'])
      .lte('published_at', new Date().toISOString())
      .order('published_at', { ascending: false })
      .limit(1000);
    if (error) throw new Error(error.message);
    return (data as NewsRow[]).map(rowToNews).sort(newest);
  } catch (e) {
    if (!fallbackOk()) throw new Error(`Supabase からニュースを読めませんでした: ${(e as Error).message}`);
    if (Date.now() >= downUntil) console.warn(`! Supabase からニュースを読めませんでした(ビルドは JSON を使います): ${(e as Error).message}`);
    downUntil = Date.now() + 60_000;
    return null;
  }
}

/**
 * Published news, newest first. Supabase when NEXT_PUBLIC_SUPABASE_URL / _ANON_KEY are set (pages using it
 * are ISR, revalidate 300 s, plus revalidatePath from the admin pages), otherwise web/data/news/*.json.
 * Deduplicated per request with React cache().
 */
export const getNews = cache(async (): Promise<NewsItem[]> => (await newsFromSupabase()) ?? newsFromJson());

export async function getNewsItem(id: string): Promise<NewsItem | null> {
  return (await getNews()).find((n) => n.id === id) ?? null;
}

/** Cached text of X posts (fallback when the official embed does not load): data/x-posts.json + x_posts table. */
export const getXPostCache = cache(async (): Promise<Record<string, XPostCache>> => {
  const out: Record<string, XPostCache> = { ...(readJSON<{ posts?: Record<string, XPostCache> }>('x-posts.json')?.posts || {}) };
  const sb = createPublicSupabase();
  if (!sb || Date.now() < downUntil) return out;
  try {
    const { data, error } = await sb.from('x_posts').select('url, post_id, account, name, posted_on, text, fetched_at').limit(2000);
    if (error) throw new Error(error.message);
    for (const r of data as { url: string; post_id: string | null; account: string | null; name: string | null; posted_on: string | null; text: string | null; fetched_at: string | null }[]) {
      out[r.url] = {
        ...(out[r.url] || {}),
        id: r.post_id || out[r.url]?.id || '',
        ...(r.account ? { account: r.account } : {}),
        ...(r.name ? { name: r.name } : {}),
        ...(r.posted_on ? { date: r.posted_on } : {}),
        ...(r.text ? { text: r.text } : {}),
        ...(r.fetched_at ? { fetched_at: r.fetched_at } : {}),
      };
    }
  } catch (e) {
    // fallback text only: the JSON copy is good enough
    if (Date.now() >= downUntil) console.warn(`! Supabase から x_posts を読めませんでした: ${(e as Error).message}`);
    if (fallbackOk()) downUntil = Date.now() + 60_000;
  }
  return out;
});
