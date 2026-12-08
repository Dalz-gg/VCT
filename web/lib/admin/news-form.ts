// News editor form ↔ public.news row (pure; unit-tested). Used by the admin Server Actions and the editor.
import { checkImageBlock, textOnly } from '../news-body.ts';

export const NEWS_STATUSES = ['draft', 'scheduled', 'published', 'archived'] as const;
export type NewsStatus = (typeof NEWS_STATUSES)[number];
export const STATUS_JP: Record<NewsStatus, string> = { draft: '下書き', scheduled: '予約', published: '公開中', archived: 'アーカイブ' };
export const FACT_STATUSES = ['confirmed', 'reported', 'unverified'] as const;
export const FACT_JP: Record<(typeof FACT_STATUSES)[number], string> = { confirmed: '確定(公式発表)', reported: '報道ベース', unverified: '未確定・未確認' };
export const REGIONS = ['Pacific', 'Japan', 'Americas', 'EMEA', 'China', 'International'] as const;
// keep in sync with NEWS_CATS in lib/types.ts
export const CATEGORIES = ['公式発表', '移籍・ロスター', '大会・日程', '結果', '日本', 'その他'] as const;

export interface NewsDraft {
  /** existing id (<date>-<slug>); '' for a new article */
  id: string;
  /** new articles only: the slug part of the id */
  slug: string;
  status: NewsStatus;
  title: string;
  summary: string;
  body: string[];
  category: string;
  regions: string[];
  teams: string[];
  fact_status: (typeof FACT_STATUSES)[number];
  sources: { title: string; url: string }[];
  x_posts: string[];
  x_image: { src: string; post: string; account: string; alt: string } | null;
  image_path: string;
  image_credit: string;
  /** JST "YYYY-MM-DDTHH:mm" (datetime-local) or '' */
  published_at: string;
  created_by?: 'claude' | 'admin';
}

export const emptyDraft = (): NewsDraft => ({
  id: '', slug: '', status: 'draft', title: '', summary: '', body: [''], category: 'その他', regions: [], teams: [],
  fact_status: 'confirmed', sources: [], x_posts: [], x_image: null, image_path: '', image_credit: '', published_at: '',
});

const X_POST_RE = /^https:\/\/(?:x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/status\/\d{5,25}\/?$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;
const ID_RE = /^\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]*$/;

const httpUrl = (u: string) => {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' || x.protocol === 'http:';
  } catch {
    return false;
  }
};

/** "YYYY-MM-DDTHH:mm" in JST → ISO (UTC). '' → null. */
export function jstLocalToIso(v: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v || '');
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 9, +m[5]);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}
/** ISO → "YYYY-MM-DDTHH:mm" in JST. */
export function isoToJstLocal(iso: string | null | undefined): string {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 16) : '';
}

export type NewsRowWrite = {
  id: string;
  status: NewsStatus;
  title: string;
  summary: string | null;
  body: string[];
  category: string;
  regions: string[];
  teams: string[];
  fact_status: NewsDraft['fact_status'];
  sources: { title?: string; url: string }[];
  x_posts: string[];
  x_image: NewsDraft['x_image'];
  image_path: string | null;
  image_credit: string | null;
  published_at: string | null;
};

/**
 * Validates a draft and builds the row. `intent`: save as-is, publish (→ published, or scheduled when
 * published_at is in the future) or unpublish (→ draft). `teamSlugs` = known team slugs.
 */
export function draftToRow(
  d: NewsDraft,
  intent: 'save' | 'publish' | 'unpublish',
  teamSlugs: Set<string>,
  now: number = Date.now(),
): { ok: true; row: NewsRowWrite } | { ok: false; error: string } {
  const title = (d.title || '').trim();
  if (!title || [...title].length > 200) return { ok: false, error: 'タイトルは1〜200文字で入力してください。' };
  const body: string[] = [];
  for (const p of (d.body || []).map((x) => (x || '').trim()).filter(Boolean)) {
    const c = checkImageBlock(p);
    if (!c.ok) return c;
    body.push(c.value);
  }
  if ((intent === 'publish' || d.status === 'published' || d.status === 'scheduled') && !textOnly(body).length)
    return { ok: false, error: '本文を1段落以上入力してください。' };
  if (!(CATEGORIES as readonly string[]).includes(d.category)) return { ok: false, error: 'カテゴリを選んでください。' };
  if (!(FACT_STATUSES as readonly string[]).includes(d.fact_status)) return { ok: false, error: '確認状況を選んでください。' };
  const regions = [...new Set(d.regions || [])].filter((r) => (REGIONS as readonly string[]).includes(r));
  const teams = [...new Set((d.teams || []).map((s) => s.toLowerCase()))];
  const unknown = teams.filter((s) => !teamSlugs.has(s));
  if (unknown.length) return { ok: false, error: `知らないチームです：${unknown.join(', ')}` };

  const sources: { title?: string; url: string }[] = [];
  for (const s of d.sources || []) {
    const url = (s.url || '').trim();
    const t = (s.title || '').trim();
    if (!url && !t) continue;
    if (!httpUrl(url)) return { ok: false, error: `出典の URL が正しくありません：${url || t}` };
    sources.push(t ? { title: t, url } : { url });
  }
  const x_posts = [...new Set((d.x_posts || []).map((u) => u.trim()).filter(Boolean))];
  const badX = x_posts.find((u) => !X_POST_RE.test(u));
  if (badX) return { ok: false, error: `X の投稿 URL が正しくありません：${badX}` };

  let x_image: NewsDraft['x_image'] = null;
  if (d.x_image && (d.x_image.src || d.x_image.post)) {
    const xi = { src: d.x_image.src.trim(), post: d.x_image.post.trim(), account: (d.x_image.account || '').trim(), alt: (d.x_image.alt || '').trim() };
    if (!/^https:\/\/pbs\.twimg\.com\//.test(xi.src) || !X_POST_RE.test(xi.post)) return { ok: false, error: 'X の画像は pbs.twimg.com の画像 URL と投稿 URL の両方が必要です。' };
    x_image = xi;
  }

  let published_at = d.published_at ? jstLocalToIso(d.published_at) : null;
  if (d.published_at && !published_at) return { ok: false, error: '公開日時が正しくありません。' };

  let status: NewsStatus = (NEWS_STATUSES as readonly string[]).includes(d.status) ? d.status : 'draft';
  if (intent === 'publish') {
    if (!published_at) published_at = new Date(now).toISOString();
    status = Date.parse(published_at) > now ? 'scheduled' : 'published';
  } else if (intent === 'unpublish') status = 'draft';
  if ((status === 'published' || status === 'scheduled') && !published_at) published_at = new Date(now).toISOString();

  let id = d.id;
  if (!id) {
    const slug = (d.slug || '').trim().toLowerCase();
    if (!SLUG_RE.test(slug)) return { ok: false, error: 'URL 用の名前(スラッグ)は半角の英小文字・数字・ハイフンで入力してください。' };
    const date = new Date((published_at ? Date.parse(published_at) : now) + 9 * 3600 * 1000).toISOString().slice(0, 10);
    id = `${date}-${slug}`;
  }
  if (!ID_RE.test(id)) return { ok: false, error: '記事 ID が正しくありません。' };

  const image_path = (d.image_path || '').trim().replace(/^\/+/, '');
  if (image_path && (image_path.includes('..') || !/^[A-Za-z0-9_\-./]+$/.test(image_path))) return { ok: false, error: '画像のパスが正しくありません。' };

  return {
    ok: true,
    row: {
      id,
      status,
      title,
      summary: (d.summary || '').trim() || null,
      body,
      category: d.category,
      regions,
      teams,
      fact_status: d.fact_status,
      sources,
      x_posts,
      x_image,
      image_path: image_path || null,
      image_credit: (d.image_credit || '').trim() || null,
      published_at,
    },
  };
}

/** DB row → editor draft. */
export function rowToDraft(r: Record<string, unknown>): NewsDraft {
  const a = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
  const s = (x: unknown) => (typeof x === 'string' ? x : '');
  const xi = r.x_image && typeof r.x_image === 'object' ? (r.x_image as Record<string, unknown>) : null;
  const body = a<unknown>(r.body).map(s);
  return {
    id: s(r.id),
    slug: '',
    status: (NEWS_STATUSES as readonly string[]).includes(s(r.status)) ? (r.status as NewsStatus) : 'draft',
    title: s(r.title),
    summary: s(r.summary),
    body: body.length ? body : [''],
    category: (CATEGORIES as readonly string[]).includes(s(r.category)) ? s(r.category) : 'その他',
    regions: a<string>(r.regions),
    teams: a<string>(r.teams),
    fact_status: (FACT_STATUSES as readonly string[]).includes(s(r.fact_status)) ? (r.fact_status as NewsDraft['fact_status']) : 'unverified',
    sources: a<unknown>(r.sources).map((x) => (typeof x === 'string' ? { title: '', url: x } : { title: s((x as Record<string, unknown>)?.title), url: s((x as Record<string, unknown>)?.url) })),
    x_posts: a<string>(r.x_posts),
    x_image: xi ? { src: s(xi.src), post: s(xi.post), account: s(xi.account), alt: s(xi.alt) } : null,
    image_path: s(r.image_path),
    image_credit: s(r.image_credit),
    published_at: isoToJstLocal(s(r.published_at)),
    created_by: r.created_by === 'claude' ? 'claude' : 'admin',
  };
}
