import { NEWS_CATS, type NewsCategory, type NewsItem, type XPostCache } from '../types';
import { readJSON, readJSONDir } from './source';

const str = (x: unknown) => (typeof x === 'string' ? x.trim() : typeof x === 'number' ? String(x) : '');
const arr = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
const validDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.trim()) && !Number.isNaN(Date.parse(d.trim()));

/** Published news, newest first (same normalisation as scripts/build.mjs loadNews). */
export async function getNews(): Promise<NewsItem[]> {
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
    const category = (NEWS_CATS as readonly string[]).includes(str(raw.category)) ? (str(raw.category) as NewsCategory) : 'その他';
    const body = Array.isArray(raw.body) ? raw.body.map(str).filter(Boolean) : str(raw.body) ? [str(raw.body)] : [];
    map.set(id, {
      ...(raw as unknown as NewsItem),
      id,
      date,
      category,
      body,
      title: str(raw.title),
      summary: str(raw.summary),
      teams: arr<unknown>(raw.teams).map((s) => String(s).toLowerCase()).filter((s) => /^[a-z0-9][a-z0-9-]*$/.test(s)),
      regions: arr<unknown>(raw.regions).map(str).filter(Boolean),
    });
  }
  return [...map.values()].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));
}

export async function getNewsItem(id: string): Promise<NewsItem | null> {
  return (await getNews()).find((n) => n.id === id) ?? null;
}

/** data/x-posts.json: cached text of X posts (fallback when the official embed does not load). */
export async function getXPostCache(): Promise<Record<string, XPostCache>> {
  return readJSON<{ posts?: Record<string, XPostCache> }>('x-posts.json')?.posts || {};
}
