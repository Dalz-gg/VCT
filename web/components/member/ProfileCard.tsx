'use client';
// The viewer's profile card image from the bot (/api/me/card, optionally with try_kind / try_item). Loaded with
// fetch → object URL so a new card (try-on, after equipping) replaces the old one only once it is ready: first load
// = wipe reveal with a red sweep line, later loads = short cross-fade. A thin bar runs while a new one is loading.
import { useEffect, useRef, useState } from 'react';
import { useWalletRev } from './wallet';

export function ProfileCard({ src, label = 'プロフィールカード', caption }: { src: string; label?: string; caption?: React.ReactNode }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState<null | 'offline' | 'error'>(null);
  const [retry, setRetry] = useState(0);
  const loads = useRef(0);
  const last = useRef<string | null>(null);
  const rev = useWalletRev();
  const url0 = rev ? `${src}${src.includes('?') ? '&' : '?'}r=${rev}` : src;

  useEffect(() => {
    const ac = new AbortController();
    setBusy(true);
    setFailed(null);
    fetch(url0, { signal: ac.signal, cache: 'no-store', credentials: 'same-origin' })
      .then(async (r) => {
        if (!r.ok) throw Object.assign(new Error('card'), { status: r.status });
        const blob = await r.blob();
        if (ac.signal.aborted) return;
        const u = URL.createObjectURL(blob);
        loads.current += 1;
        const old = last.current;
        last.current = u;
        setUrl(u);
        if (old) setTimeout(() => URL.revokeObjectURL(old), 2000);
      })
      .catch((e: { status?: number; name?: string }) => {
        if (ac.signal.aborted || e?.name === 'AbortError') return;
        setFailed(e?.status === 503 ? 'offline' : 'error');
      })
      .finally(() => {
        if (!ac.signal.aborted) setBusy(false);
      });
    return () => ac.abort();
  }, [url0, retry]);

  useEffect(() => () => {
    if (last.current) URL.revokeObjectURL(last.current);
  }, []);

  const first = loads.current <= 1;
  return (
    <figure className={`mb-card${busy ? ' is-busy' : ''}`}>
      <div className="mb-card-frame">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={url} className={`mb-card-img ${first ? 'is-reveal' : 'is-swap'}`} src={url} alt={label} width={1200} height={640} />
        ) : null}
        {url && first ? <span className="mb-card-sweep" aria-hidden="true" key={`s-${url}`} /> : null}
        {!url && !failed ? (
          <span className="mb-card-skel" role="status">
            <span className="en" aria-hidden="true">Profile Card</span>
            <span>カードを読み込み中</span>
          </span>
        ) : null}
        {!url && failed ? (
          <div className="mb-card-err" role="alert">
            <p>{failed === 'offline' ? 'BOT がオフラインのため、カードを表示できません。' : 'カードを表示できませんでした。'}</p>
            <button type="button" className="btn btn--sm" onClick={() => setRetry((x) => x + 1)}>もう一度読み込む</button>
          </div>
        ) : null}
        {busy && url ? <span className="mb-card-bar" aria-hidden="true" /> : null}
      </div>
      {url && failed ? <p className="mb-card-warn" role="status">新しいカードを読み込めませんでした。前のカードを表示しています。</p> : null}
      {caption ? <figcaption className="mb-card-cap">{caption}</figcaption> : null}
    </figure>
  );
}
