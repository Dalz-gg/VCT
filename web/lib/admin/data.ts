import 'server-only';
// Admin reads (service role, after requireAdmin()). Without Supabase (dev bypass) the JSON news are shown read-only.
import { getNews } from '../data';
import { missingTable } from '../engagement/server';
import { createAdminSupabase } from '../supabase/admin';
import { emptyDraft, rowToDraft, type NewsDraft, type NewsStatus } from './news-form';

export interface AdminNewsRow {
  id: string;
  title: string;
  status: NewsStatus;
  category: string | null;
  published_at: string | null;
  updated_at: string | null;
  created_by: string;
  like_count: number;
}

export interface AdminCounts {
  draft: number;
  scheduled: number;
  published: number;
  flagged: number;
}

export const readOnly = () => !createAdminSupabase();

export async function adminCounts(): Promise<AdminCounts> {
  const sb = createAdminSupabase();
  if (!sb) return { draft: 0, scheduled: 0, published: (await getNews()).length, flagged: 0 };
  const c = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const news = (s: NewsStatus) => sb.from('news').select('id', { count: 'exact', head: true }).eq('status', s);
  const [draft, scheduled, published, flagged] = await Promise.all([
    c(news('draft')),
    c(news('scheduled')),
    c(news('published')),
    c(sb.from('comments').select('id', { count: 'exact', head: true }).neq('status', 'deleted').or('status.eq.hidden,report_count.gt.0')),
  ]);
  return { draft, scheduled, published, flagged };
}

export async function adminNewsList(status: NewsStatus | 'all'): Promise<AdminNewsRow[]> {
  const sb = createAdminSupabase();
  if (!sb) {
    if (status !== 'all' && status !== 'published') return [];
    return (await getNews()).map((n) => ({
      id: n.id, title: n.title, status: 'published', category: n.category, published_at: n.date ? `${n.date}T00:00:00+09:00` : null,
      updated_at: null, created_by: 'admin', like_count: 0,
    }));
  }
  let q = sb.from('news').select('id, title, status, category, published_at, updated_at, created_by, like_count');
  if (status !== 'all') q = q.eq('status', status);
  const { data, error } = await q.order('updated_at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return data as AdminNewsRow[];
}

export async function adminNewsDraft(id: string): Promise<NewsDraft | null> {
  const sb = createAdminSupabase();
  if (!sb) {
    const n = (await getNews()).find((x) => x.id === id);
    if (!n) return null;
    return {
      ...emptyDraft(),
      ...rowToDraft({ ...n, status: 'published', fact_status: n.status, published_at: n.date ? `${n.date}T00:00:00+09:00` : null, image_path: n.image || null, image_credit: typeof n.image_credit === 'string' ? n.image_credit : n.image_credit ? JSON.stringify(n.image_credit) : null }),
    };
  }
  const { data } = await sb.from('news').select('*').eq('id', id).maybeSingle();
  return data ? rowToDraft(data) : null;
}

// ------------------------------------------------------------------ comments moderation
export interface ModComment {
  id: string;
  news_id: string;
  news_title: string;
  parent_id: string | null;
  author: string;
  member: boolean;
  body: string;
  status: 'visible' | 'hidden' | 'deleted';
  report_count: number;
  good_count: number;
  created_at: string;
  reports: { id: number; reason: string | null; created_at: string; member: boolean }[];
  /** an ip_hash is stored (the hash itself never leaves the server) */
  hasIp: boolean;
  blockedUntil: string | null;
}

export async function modComments(view: 'flagged' | 'deleted' | 'recent'): Promise<{ list: ModComment[]; blocksReady: boolean }> {
  const sb = createAdminSupabase();
  if (!sb) return { list: [], blocksReady: false };
  let q = sb.from('comments').select('id, news_id, parent_id, profile_id, anon_name, body, status, report_count, good_count, created_at, ip_hash');
  if (view === 'flagged') q = q.neq('status', 'deleted').or('status.eq.hidden,report_count.gt.0');
  else if (view === 'deleted') q = q.eq('status', 'deleted');
  const { data, error } = await q.order('created_at', { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  const rows = data as { id: string; news_id: string; parent_id: string | null; profile_id: string | null; anon_name: string | null; body: string; status: ModComment['status']; report_count: number; good_count: number; created_at: string; ip_hash: string | null }[];
  const ids = rows.map((r) => r.id);
  const pids = [...new Set(rows.map((r) => r.profile_id).filter(Boolean))] as string[];
  const nids = [...new Set(rows.map((r) => r.news_id))];
  const hashes = [...new Set(rows.map((r) => r.ip_hash).filter(Boolean))] as string[];
  const [reps, profs, news, blocks] = await Promise.all([
    ids.length ? sb.from('reports').select('id, comment_id, reason, created_at, profile_id').in('comment_id', ids).eq('resolved', false).order('created_at') : { data: [] },
    pids.length ? sb.from('public_profiles').select('id, display_name').in('id', pids) : { data: [] },
    nids.length ? sb.from('news').select('id, title').in('id', nids) : { data: [] },
    hashes.length ? sb.from('comment_blocks').select('ip_hash, expires_at').in('ip_hash', hashes).gt('expires_at', new Date().toISOString()) : { data: [], error: null },
  ]);
  const blocksReady = !('error' in blocks && blocks.error && missingTable(blocks.error));
  const pn = new Map(((profs.data || []) as { id: string; display_name: string | null }[]).map((p) => [p.id, p.display_name]));
  const nt = new Map(((news.data || []) as { id: string; title: string }[]).map((n) => [n.id, n.title]));
  const bl = new Map<string, string>();
  for (const b of ((blocks as { data: unknown }).data || []) as { ip_hash: string; expires_at: string }[])
    if (!bl.has(b.ip_hash) || bl.get(b.ip_hash)! < b.expires_at) bl.set(b.ip_hash, b.expires_at);
  const rp = new Map<string, ModComment['reports']>();
  for (const r of (reps.data || []) as { id: number; comment_id: string; reason: string | null; created_at: string; profile_id: string | null }[]) {
    const l = rp.get(r.comment_id) || [];
    l.push({ id: r.id, reason: r.reason, created_at: r.created_at, member: !!r.profile_id });
    rp.set(r.comment_id, l);
  }
  return {
    blocksReady,
    list: rows.map((r) => ({
      id: r.id,
      news_id: r.news_id,
      news_title: nt.get(r.news_id) || r.news_id,
      parent_id: r.parent_id,
      author: r.profile_id ? pn.get(r.profile_id) || 'Discord ユーザー' : r.anon_name || '名無しのファン',
      member: !!r.profile_id,
      body: r.body,
      status: r.status,
      report_count: r.report_count,
      good_count: r.good_count,
      created_at: r.created_at,
      reports: rp.get(r.id) || [],
      hasIp: !!r.ip_hash,
      blockedUntil: r.ip_hash ? bl.get(r.ip_hash) || null : null,
    })),
  };
}
