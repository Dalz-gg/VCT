'use client';
// Likes + comments under a news article. The article page stays static (ISR); everything here is loaded from
// /api/news/<id>/engagement on mount and refreshed when the tab regains focus (no Realtime: it could leak
// comments.ip_hash in change payloads). Writes go through the Route Handlers (validation, rate limits,
// honeypot, Turnstile when configured) which insert with the service role.
// Without the env vars it renders a flat 「準備中」 panel.
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { PROFILE_ID_RE, profileHref } from '@/lib/community/ranking';
import type { EngagementData, PublicComment } from '@/lib/engagement/types';
import { DEFAULT_ANON_NAME, LIMITS, REPORT_REASONS, type ReportReason } from '@/lib/moderation/validate';
import { loginWithDiscord } from '@/lib/supabase/login';
import { relTime } from '@/lib/time';
import { Avatar } from '../ui/Avatar';
import { IconDiscord, IconFlag, IconHeart, IconReply, IconThumb } from '../ui/icons';

type Sort = 'new' | 'top';
type Local = PublicComment & { pending?: boolean };

async function post<T = Record<string, unknown>>(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: T & { error?: string; field?: string } }> {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok && data.ok !== false, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: '通信できませんでした。' } as T & { error: string } };
  }
}

// ------------------------------------------------------------------ Turnstile (only when a site key is given)
declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, o: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}
let tsLoading: Promise<void> | null = null;
function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!tsLoading)
    tsLoading = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = () => res();
      s.onerror = () => rej(new Error('turnstile'));
      document.head.appendChild(s);
    });
  return tsLoading;
}
function Turnstile({ siteKey, onToken, resetKey }: { siteKey: string; onToken: (t: string) => void; resetKey: number }) {
  const el = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  useEffect(() => {
    let gone = false;
    loadTurnstile()
      .then(() => {
        if (gone || !el.current || !window.turnstile) return;
        id.current = window.turnstile.render(el.current, {
          sitekey: siteKey,
          language: 'ja',
          theme: 'light',
          callback: (t: string) => onToken(t),
          'expired-callback': () => onToken(''),
          'error-callback': () => onToken(''),
        });
      })
      .catch(() => onToken(''));
    return () => {
      gone = true;
      if (id.current) window.turnstile?.remove(id.current);
    };
  }, [siteKey, onToken]);
  useEffect(() => {
    if (resetKey && id.current) window.turnstile?.reset(id.current);
  }, [resetKey]);
  return <div className="cf-turnstile" ref={el} />;
}

// ------------------------------------------------------------------ form
function CommentForm({
  newsId, parentId = null, me, turnstileSiteKey, onPosted, onPending, onFailed, onCancel, autoFocus = false,
}: {
  newsId: string;
  parentId?: string | null;
  me: EngagementData['me'];
  turnstileSiteKey: string | null;
  onPosted: (tempId: string, c: PublicComment | null) => void;
  onPending: (c: Local) => void;
  onFailed: (tempId: string) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const [body, setBody] = useState('');
  const [name, setName] = useState('');
  const [hp, setHp] = useState('');
  const [token, setToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const opened = useRef(Date.now());
  const len = [...body].length;
  const reply = !!parentId;
  const fid = `cf-${parentId || 'top'}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const text = body.trim();
    if (!text) return setErr('コメントを入力してください。');
    if (len > LIMITS.bodyMax) return setErr(`コメントは${LIMITS.bodyMax}文字までです。`);
    if (!me && turnstileSiteKey && !token) return setErr('ボット確認が終わるまでお待ちください。');
    setErr('');
    setBusy(true);
    const tempId = `tmp-${Date.now()}`;
    onPending({
      id: tempId, parent_id: parentId, member: !!me, name: me ? me.name : name.trim() || DEFAULT_ANON_NAME,
      avatar: me?.avatar || null, body: text, good: 0, created_at: new Date().toISOString(), pending: true,
    });
    const r = await post<{ comment?: PublicComment }>(`/api/news/${encodeURIComponent(newsId)}/comments`, {
      body: text, name: me ? undefined : name, parentId, website: hp, turnstileToken: token || undefined, elapsedMs: Date.now() - opened.current,
    });
    setBusy(false);
    if (token) {
      setToken('');
      setResetKey((k) => k + 1);
    }
    if (!r.ok) {
      onFailed(tempId);
      setErr(r.data.error || '投稿できませんでした。');
      return;
    }
    setBody('');
    onPosted(tempId, r.data.comment || null);
  }

  return (
    <form className={`cmt-form${reply ? ' cmt-form--reply' : ''}`} onSubmit={submit} noValidate>
      <div className="cmt-as">
        {me ? (
          <>
            <Avatar src={me.avatar} name={me.name} size={28} />
            <span><b>{me.name}</b> として投稿</span>
          </>
        ) : (
          <>
            <label className="sr-only" htmlFor={`${fid}-name`}>名前(任意)</label>
            <input
              id={`${fid}-name`}
              className="field field--name"
              value={name}
              maxLength={LIMITS.nameMax}
              onChange={(e) => setName(e.target.value)}
              placeholder={`名前(任意・${DEFAULT_ANON_NAME})`}
              autoComplete="nickname"
            />
            {!reply ? (
              <button type="button" className="cmt-login" onClick={() => loginWithDiscord()}>
                <IconDiscord size={16} />
                ログインして投稿
              </button>
            ) : null}
          </>
        )}
      </div>
      <label className="sr-only" htmlFor={`${fid}-body`}>{reply ? '返信' : 'コメント'}</label>
      <textarea
        id={`${fid}-body`}
        className="field field--body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={reply ? 2 : 3}
        maxLength={LIMITS.bodyMax + 200}
        placeholder={reply ? '返信を書く' : 'この記事へのコメントを書く'}
        autoFocus={autoFocus}
        aria-invalid={!!err || len > LIMITS.bodyMax}
        aria-describedby={`${fid}-help`}
      />
      {/* honeypot: hidden from people and screen readers; bots tend to fill every field */}
      <div className="hp" aria-hidden="true">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} name="website" />
        </label>
      </div>
      {!me && turnstileSiteKey ? <Turnstile siteKey={turnstileSiteKey} onToken={setToken} resetKey={resetKey} /> : null}
      <div className="cmt-form-foot">
        <p className="cmt-help" id={`${fid}-help`}>
          <span className={len > LIMITS.bodyMax ? 'over' : undefined}>{len} / {LIMITS.bodyMax}</span>
          {!reply ? (
            <>
              <span aria-hidden="true"> · </span>
              <Link href="/terms#comments">コメントのルール</Link>
              <span aria-hidden="true"> · </span>
              <Link href="/privacy">プライバシー</Link>
            </>
          ) : null}
        </p>
        <div className="cmt-form-btns">
          {onCancel ? (
            <button type="button" className="cmt-act" onClick={onCancel}>
              キャンセル
            </button>
          ) : null}
          <button type="submit" className={`btn btn--sm${reply ? '' : ' btn--solid'}`} disabled={busy}>
            {busy ? '送信中…' : reply ? '返信する' : 'コメントする'}
          </button>
        </div>
      </div>
      {err ? <p className="cmt-err" role="alert">{err}</p> : null}
    </form>
  );
}

// ------------------------------------------------------------------ one comment
function Comment({
  c, now, good, reported, onGood, onReply, onReport, replyOpen = false, children,
}: {
  c: Local;
  now: number;
  good: boolean;
  reported: boolean;
  onGood?: () => void;
  onReply?: () => void;
  onReport?: () => void;
  replyOpen?: boolean;
  children?: React.ReactNode;
}) {
  const abs = new Date(c.created_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', dateStyle: 'medium', timeStyle: 'short' });
  return (
    <li className={`cmt${c.pending ? ' is-pending' : ''}`} id={c.pending ? undefined : `c-${c.id}`}>
      <div className="cmt-head">
        {c.profile && PROFILE_ID_RE.test(c.profile) ? (
          <Link className="cmt-who" href={profileHref(c.profile)} title={`${c.name} のプロフィール`}>
            <Avatar src={c.avatar} name={c.name} size={32} />
            <span className="cmt-name">{c.name}</span>
          </Link>
        ) : (
          <>
            <Avatar src={c.avatar} name={c.name} size={32} />
            <span className="cmt-name">{c.name}</span>
          </>
        )}
        {c.member ? <span className="cmt-badge" title="Discordでログインして投稿">Discord</span> : null}
        <time className="cmt-time" dateTime={c.created_at} title={abs}>
          {c.pending ? '送信中…' : relTime(c.created_at, now)}
        </time>
      </div>
      <p className="cmt-body">{c.body}</p>
      {c.pending ? null : (
        <div className="cmt-actions">
          <button type="button" className={`cmt-act cmt-good${good ? ' is-on' : ''}`} aria-pressed={good} onClick={onGood} aria-label={`グッド ${c.good}件${good ? '(取り消す)' : ''}`}>
            <IconThumb filled={good} />
            グッド<span className="cmt-n">{c.good}</span>
          </button>
          {onReply ? (
            <button type="button" className="cmt-act" onClick={onReply} aria-expanded={replyOpen}>
              <IconReply />
              返信
            </button>
          ) : null}
          <button type="button" className="cmt-act cmt-act--quiet" onClick={onReport} disabled={reported}>
            <IconFlag />
            {reported ? '通報済み' : '通報'}
          </button>
        </div>
      )}
      {children}
    </li>
  );
}

// ------------------------------------------------------------------ report dialog
function ReportDialog({ target, onClose, onDone }: { target: Local | null; onClose: () => void; onDone: (id: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<ReportReason | ''>('');
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (target && !d.open) {
      setReason('');
      setText('');
      setErr('');
      d.showModal();
    } else if (!target && d.open) d.close();
  }, [target]);
  async function send(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    if (!reason) return setErr('理由を選んでください。');
    setBusy(true);
    const r = await post(`/api/comments/${target.id}/report`, { reason, text });
    setBusy(false);
    if (!r.ok) return setErr(r.data.error || '通報できませんでした。');
    onDone(target.id);
  }
  return (
    <dialog ref={ref} className="dlg" onClose={onClose} aria-labelledby="dlg-report-h">
      <form onSubmit={send}>
        <h2 id="dlg-report-h" className="dlg-h">このコメントを通報しますか？</h2>
        {target ? <blockquote className="dlg-quote">{[...target.body].slice(0, 80).join('')}{[...target.body].length > 80 ? '…' : ''}</blockquote> : null}
        <label className="dlg-label" htmlFor="rep-reason">理由</label>
        <select id="rep-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)} required>
          <option value="">選んでください</option>
          {Object.entries(REPORT_REASONS).map(([k, l]) => (
            <option key={k} value={k}>{l}</option>
          ))}
        </select>
        <label className="dlg-label" htmlFor="rep-text">補足(任意・{LIMITS.reportTextMax}文字まで)</label>
        <textarea id="rep-text" className="field" rows={2} value={text} maxLength={LIMITS.reportTextMax} onChange={(e) => setText(e.target.value)} />
        <p className="dlg-note">通報が一定数集まると、そのコメントは自動で非表示になり、運営者が確認します。</p>
        {err ? <p className="cmt-err" role="alert">{err}</p> : null}
        <div className="dlg-btns">
          <button type="button" className="cmt-act" onClick={onClose}>キャンセル</button>
          <button type="submit" className="btn btn--sm btn--solid" disabled={busy}>{busy ? '送信中…' : '通報する'}</button>
        </div>
      </form>
    </dialog>
  );
}

// ------------------------------------------------------------------ section
export function NewsEngagement({ newsId }: { newsId: string }) {
  const [d, setD] = useState<EngagementData | null>(null);
  const [failed, setFailed] = useState(false);
  const [comments, setComments] = useState<Local[]>([]);
  const [goods, setGoods] = useState<Set<string>>(new Set());
  const [reported, setReported] = useState<Set<string>>(new Set());
  const [like, setLike] = useState({ on: false, n: 0 });
  const [sort, setSort] = useState<Sort>('new');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<Local | null>(null);
  const [toast, setToast] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const lastLoad = useRef(0);

  const load = useCallback(async () => {
    lastLoad.current = Date.now();
    try {
      const r = await fetch(`/api/news/${encodeURIComponent(newsId)}/engagement`, { cache: 'no-store' });
      const j = (await r.json()) as EngagementData;
      setD(j);
      setFailed(!r.ok && j.configured);
      setComments((cur) => [...cur.filter((c) => c.pending), ...(j.comments || [])]);
      setGoods(new Set(j.myGoods || []));
      setLike({ on: !!j.liked, n: j.likeCount || 0 });
      setNow(Date.now());
    } catch {
      setFailed(true);
      setD((x) => x || { configured: true, canWrite: false, likeCount: 0, liked: false, comments: [], myGoods: [], me: null, turnstileSiteKey: null });
    }
  }, [newsId]);

  useEffect(() => {
    load();
    const t = setInterval(() => setNow(Date.now()), 60000);
    // refresh when the visitor comes back to the tab (instead of Realtime)
    const onFocus = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoad.current > 30000) load();
    };
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const tree = useMemo(() => {
    const byId = new Map(comments.map((c) => [c.id, c]));
    const tops = comments.filter((c) => !c.parent_id);
    const replies = new Map<string, Local[]>();
    for (const c of comments)
      if (c.parent_id) {
        const list = replies.get(c.parent_id) || [];
        list.push(c);
        replies.set(c.parent_id, list);
      }
    for (const l of replies.values()) l.sort((a, b) => a.created_at.localeCompare(b.created_at));
    // replies whose parent is hidden / deleted: keep them under a placeholder
    const orphans = [...replies.keys()].filter((id) => !byId.has(id));
    const t = (c: Local) => (c.pending ? Number.MAX_SAFE_INTEGER : Date.parse(c.created_at));
    const sorted = [...tops].sort((a, b) => (sort === 'top' && !a.pending && !b.pending ? b.good - a.good : 0) || t(b) - t(a));
    return { sorted, replies, orphans };
  }, [comments, sort]);

  if (!d)
    return (
      <section className="eng eng--wait" aria-busy="true" aria-label="いいね・コメント">
        <p className="eng-loading">コメントを読み込み中…</p>
      </section>
    );
  if (!d.configured)
    return (
      <section className="eng" aria-labelledby="eng-h">
        <h2 id="eng-h" className="eng-h">
          <span className="en">Comments</span>
          <span className="eng-jp">いいね・コメント</span>
        </h2>
        <div className="eng-soon">
          <span className="en">Coming Soon</span>
          <p>いいね・コメント機能は準備中です。</p>
        </div>
      </section>
    );

  const canWrite = d.canWrite && !failed;
  const total = comments.filter((c) => !c.pending).length;

  async function toggleLike() {
    if (!canWrite) return;
    const want = !like.on;
    setLike((l) => ({ on: want, n: Math.max(0, l.n + (want ? 1 : -1)) }));
    const r = await post<{ liked: boolean; likeCount: number }>(`/api/news/${encodeURIComponent(newsId)}/like`, { like: want });
    if (r.ok) setLike({ on: r.data.liked, n: r.data.likeCount });
    else {
      setLike((l) => ({ on: !want, n: Math.max(0, l.n + (want ? -1 : 1)) }));
      setToast(r.data.error || 'いいねできませんでした。');
    }
  }
  async function toggleGood(c: Local) {
    if (!canWrite) return;
    const want = !goods.has(c.id);
    const apply = (on: boolean, n?: number) => {
      setGoods((s) => {
        const x = new Set(s);
        if (on) x.add(c.id);
        else x.delete(c.id);
        return x;
      });
      setComments((cs) => cs.map((y) => (y.id === c.id ? { ...y, good: n ?? Math.max(0, y.good + (on ? 1 : -1)) } : y)));
    };
    apply(want);
    const r = await post<{ good: boolean; count: number }>(`/api/comments/${c.id}/good`, { good: want });
    if (r.ok) apply(r.data.good, r.data.count);
    else {
      apply(!want);
      setToast(r.data.error || 'グッドできませんでした。');
    }
  }
  const formProps = {
    newsId,
    me: d.me,
    turnstileSiteKey: d.turnstileSiteKey,
    onPending: (c: Local) => setComments((cs) => [c, ...cs]),
    onFailed: (tmp: string) => setComments((cs) => cs.filter((c) => c.id !== tmp)),
    onPosted: (tmp: string, c: PublicComment | null) => {
      setComments((cs) => (c ? cs.map((x) => (x.id === tmp ? c : x)) : cs.filter((x) => x.id !== tmp)));
      setReplyTo(null);
      setNow(Date.now());
    },
  };
  const renderReplies = (id: string) => {
    const rs = tree.replies.get(id);
    return rs?.length ? (
      <ol className="cmt-replies" aria-label="返信">
        {rs.map((r) => (
          <Comment key={r.id} c={r} now={now} good={goods.has(r.id)} reported={reported.has(r.id)} onGood={() => toggleGood(r)} onReport={() => setReportTarget(r)} />
        ))}
      </ol>
    ) : null;
  };

  return (
    <section className="eng" aria-labelledby="eng-h">
      <div className="eng-like">
        <button type="button" className={`like-btn${like.on ? ' is-on' : ''}`} aria-pressed={like.on} onClick={toggleLike} disabled={!canWrite}>
          <IconHeart filled={like.on} />
          <span>{like.on ? 'いいね済み' : 'いいね'}</span>
          <span className="like-n" aria-label={`${like.n}件`}>{like.n}</span>
        </button>
        <p className="eng-like-t">{like.on ? 'ありがとうございます！' : 'この記事がよかったら'}</p>
      </div>

      <h2 id="eng-h" className="eng-h">
        <span className="en">Comments</span>
        <span className="eng-jp">コメント</span>
        <span className="eng-count">{total}</span>
      </h2>

      {failed ? (
        <p className="cmt-err" role="alert">
          コメントを読み込めませんでした。{' '}
          <button type="button" className="cmt-act" onClick={load}>再読み込み</button>
        </p>
      ) : null}

      {canWrite ? <CommentForm {...formProps} /> : !failed ? <p className="eng-note">コメントの投稿は準備中です。</p> : null}

      {total || tree.orphans.length ? (
        <div className="eng-sort" role="group" aria-label="並び順">
          <button type="button" className="chip" aria-pressed={sort === 'new'} onClick={() => setSort('new')}>新着順</button>
          <button type="button" className="chip" aria-pressed={sort === 'top'} onClick={() => setSort('top')}>人気順</button>
        </div>
      ) : (
        <p className="eng-empty">まだコメントはありません。最初のコメントをどうぞ。</p>
      )}

      <ol className="cmt-list">
        {tree.sorted.map((c) => (
          <Comment
            key={c.id}
            c={c}
            now={now}
            good={goods.has(c.id)}
            reported={reported.has(c.id)}
            onGood={() => toggleGood(c)}
            onReply={canWrite ? () => setReplyTo((r) => (r === c.id ? null : c.id)) : undefined}
            onReport={() => setReportTarget(c)}
            replyOpen={replyTo === c.id}
          >
            {renderReplies(c.id)}
            {replyTo === c.id ? <CommentForm {...formProps} parentId={c.id} autoFocus onCancel={() => setReplyTo(null)} /> : null}
          </Comment>
        ))}
        {tree.orphans.map((id) => (
          <li key={id} className="cmt cmt--gone">
            <p className="cmt-body muted">このコメントは表示されていません。</p>
            {renderReplies(id)}
          </li>
        ))}
      </ol>

      <ReportDialog
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onDone={(id) => {
          setReported((s) => new Set(s).add(id));
          setReportTarget(null);
          setToast('通報しました。ご協力ありがとうございます。');
        }}
      />
      {toast ? <p className="eng-toast" role="status">{toast}</p> : null}
    </section>
  );
}
