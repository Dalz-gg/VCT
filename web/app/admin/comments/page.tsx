// /admin/comments — hidden / reported comments with their reports; restore, delete, dismiss reports, block IP.
import Link from 'next/link';
import { moderateComment } from '../actions';
import { AdminFrame } from '@/components/admin/AdminFrame';
import { ActionButton } from '@/components/admin/ConfirmButton';
import { modComments, readOnly } from '@/lib/admin/data';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'コメント' };

const fmt = (iso: string) => new Date(iso).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const ST: Record<string, string> = { visible: '表示中', hidden: '非表示', deleted: '削除済み' };
const VIEWS: [string, string][] = [['flagged', '要確認(非表示・通報あり)'], ['recent', '最近のコメント'], ['deleted', '削除済み']];

export default async function AdminCommentsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const v = await requireAdmin();
  const sp = await searchParams;
  const view = (['flagged', 'deleted', 'recent'].includes(sp.view || '') ? sp.view : 'flagged') as 'flagged' | 'deleted' | 'recent';
  let data: Awaited<ReturnType<typeof modComments>> = { list: [], blocksReady: true };
  let error = '';
  try {
    data = await modComments(view);
  } catch (e) {
    error = (e as Error).message;
  }
  return (
    <AdminFrame viewer={v} tab="comments" path="/admin/comments">
      <nav className="chips adm-filter" aria-label="表示するコメント">
        {VIEWS.map(([k, l]) => (
          <Link key={k} className="chip" href={k === 'flagged' ? '/admin/comments' : `/admin/comments?view=${k}`} aria-current={view === k ? 'page' : undefined}>
            {l}
          </Link>
        ))}
      </nav>
      {!readOnly() && !data.blocksReady ? (
        <p className="adm-banner" role="note">IP ブロック用のテーブルがまだありません。Supabase の SQL Editor で <code>supabase/setup-0005.sql</code> を実行してください。</p>
      ) : null}
      {error ? <p className="cmt-err">読み込めませんでした：{error}</p> : null}
      {data.list.length ? (
        <ul className="mod-list">
          {data.list.map((c) => (
            <li key={c.id} className={`mod mod--${c.status}`}>
              <div className="mod-head">
                <span className={`adm-st adm-st--${c.status === 'visible' ? 'published' : c.status === 'hidden' ? 'scheduled' : 'archived'}`}>{ST[c.status]}</span>
                <b className="mod-author">{c.author}</b>
                <span className="mod-kind">{c.member ? 'Discord' : '匿名'}</span>
                <span className="mod-meta">
                  {fmt(c.created_at)} · グッド {c.good_count}
                  {c.parent_id ? ' · 返信' : ''}
                </span>
              </div>
              <p className="mod-news">
                <Link className="link-arrow" href={`/news/${c.news_id}#c-${c.id}`}>
                  {c.news_title} <span className="arrow" aria-hidden="true">→</span>
                </Link>
              </p>
              <p className="mod-body">{c.body}</p>
              {c.reports.length ? (
                <div className="mod-reports">
                  <p className="mod-reports-h">未解決の通報 {c.reports.length}件</p>
                  <ul>
                    {c.reports.map((r) => (
                      <li key={r.id}>
                        <span className="mod-meta">{fmt(r.created_at)} · {r.member ? 'Discord' : '匿名'}</span> {r.reason || '(理由なし)'}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {c.blockedUntil ? <p className="mod-blocked">この接続元は {fmt(c.blockedUntil)} までブロック中</p> : null}
              <div className="mod-actions">
                {c.status !== 'visible' ? <ActionButton label="表示に戻す" cls="btn btn--sm" run={moderateComment.bind(null, c.id, 'restore')} /> : null}
                {c.status === 'visible' && c.reports.length ? <ActionButton label="通報を却下" cls="cmt-act" run={moderateComment.bind(null, c.id, 'dismiss')} /> : null}
                {c.status !== 'deleted' ? (
                  <ActionButton label="削除" cls="cmt-act cmt-act--danger" confirmText="このコメントを削除しますか？(サイトに表示されなくなります)" run={moderateComment.bind(null, c.id, 'delete')} />
                ) : null}
                {!c.member && c.hasIp ? (
                  <>
                    <ActionButton label="24時間ブロック" cls="cmt-act" confirmText="この接続元(IP のハッシュ)からのコメントを24時間止めますか？" run={moderateComment.bind(null, c.id, 'block24h')} />
                    <ActionButton label="7日間ブロック" cls="cmt-act" confirmText="この接続元(IP のハッシュ)からのコメントを7日間止めますか？" run={moderateComment.bind(null, c.id, 'block7d')} />
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="eng-empty">{readOnly() ? 'Supabase が未設定のため、コメントはありません。' : '確認が必要なコメントはありません。'}</p>
      )}
    </AdminFrame>
  );
}
