// /admin — ニュース: status filter + list + 新規作成.
import Link from 'next/link';
import { AdminFrame } from '@/components/admin/AdminFrame';
import { adminNewsList, readOnly } from '@/lib/admin/data';
import { NEWS_STATUSES, STATUS_JP, type NewsStatus } from '@/lib/admin/news-form';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'ニュース' };

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

export default async function AdminNewsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const v = await requireAdmin();
  const sp = await searchParams;
  const status = (NEWS_STATUSES as readonly string[]).includes(sp.status || '') ? (sp.status as NewsStatus) : 'all';
  let list: Awaited<ReturnType<typeof adminNewsList>> = [];
  let error = '';
  try {
    list = await adminNewsList(status);
  } catch (e) {
    error = (e as Error).message;
  }
  const filters: [NewsStatus | 'all', string][] = [['all', 'すべて'], ...NEWS_STATUSES.map((s) => [s, STATUS_JP[s]] as [NewsStatus, string])];
  return (
    <AdminFrame viewer={v} tab="news" path="/admin">
      <div className="adm-bar">
        <nav className="chips adm-filter" aria-label="状態で絞り込み">
          {filters.map(([k, l]) => (
            <Link key={k} className="chip" href={k === 'all' ? '/admin' : `/admin?status=${k}`} aria-current={status === k ? 'page' : undefined}>
              {l}
            </Link>
          ))}
        </nav>
        {readOnly() ? null : (
          <Link className="btn btn--sm btn--solid" href="/admin/news/new">
            新しい記事 <span className="arrow" aria-hidden="true">→</span>
          </Link>
        )}
      </div>
      {error ? <p className="cmt-err">読み込めませんでした：{error}</p> : null}
      {list.length ? (
        <ul className="adm-list">
          {list.map((n) => (
            <li key={n.id}>
              <Link className="adm-row" href={`/admin/news/${n.id}`}>
                <span className={`adm-st adm-st--${n.status}`}>{STATUS_JP[n.status]}</span>
                <span className="adm-row-main">
                  <span className="adm-row-t">{n.title}</span>
                  <span className="adm-row-meta">
                    {n.status === 'scheduled' ? '公開予定 ' : ''}
                    {fmt(n.published_at)}
                    {n.category ? ` · ${n.category}` : ''}
                    {n.created_by === 'claude' ? ' · Claude 下書き' : ''}
                    {n.like_count ? ` · いいね ${n.like_count}` : ''}
                  </span>
                </span>
                <span className="adm-row-go">
                  編集<span className="arrow" aria-hidden="true">→</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="eng-empty">この状態の記事はありません。</p>
      )}
    </AdminFrame>
  );
}
