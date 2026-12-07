'use client';
// Keeps a LIVE page fresh: polling every 60 s while the tab is visible (router.refresh() → the ISR page is
// re-read; the admin save revalidates it first) plus Supabase Realtime (matches / match_maps changes, public
// tables) for instant updates on top. Without Supabase env it only polls.
// Shows 「最終更新 HH:MM」 and a small spinner while a refresh is in flight.
// Data itself comes from the admin scorer / the daily task — this only re-reads what is stored.
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { getBrowserSupabase } from '@/lib/supabase/client';

/** Polling interval of the LIVE pages (ms). */
export const LIVE_POLL_MS = 60_000;

const stampNow = () => new Date().toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });

export function LiveRefresher({ matchId, poll = LIVE_POLL_MS, label = true, cls = '' }: { matchId?: number; poll?: number; label?: boolean; cls?: string }) {
  const router = useRouter();
  const [at, setAt] = useState<string>('');
  const [rt, setRt] = useState(false);
  const [pending, startTransition] = useTransition();
  const timer = useRef<number | null>(null);
  const last = useRef(0);
  useEffect(() => {
    setAt(stampNow());
    last.current = Date.now();
    const refresh = (delay: number) => {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        last.current = Date.now();
        startTransition(() => router.refresh());
      }, delay);
    };
    const iv = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh(0);
    }, poll);
    // back on the tab after a while: refresh at once (not on every quick tab switch)
    const onVis = () => document.visibilityState === 'visible' && Date.now() - last.current > poll / 2 && refresh(0);
    document.addEventListener('visibilitychange', onVis);
    const sb = getBrowserSupabase();
    let cleanup = () => {};
    if (sb) {
      const ch = sb.channel(`live-${matchId ?? 'all'}-${Math.random().toString(36).slice(2, 8)}`);
      const onChange = () => refresh(1500);
      if (matchId) {
        ch.on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter: `id=eq.${matchId}` }, onChange);
        ch.on('postgres_changes', { event: '*', schema: 'public', table: 'match_maps', filter: `match_id=eq.${matchId}` }, onChange);
      } else {
        ch.on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, onChange);
        ch.on('postgres_changes', { event: '*', schema: 'public', table: 'match_maps' }, onChange);
      }
      ch.subscribe((status) => setRt(status === 'SUBSCRIBED'));
      cleanup = () => void sb.removeChannel(ch);
    }
    return () => {
      window.clearInterval(iv);
      if (timer.current) window.clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', onVis);
      cleanup();
    };
  }, [router, matchId, poll]);
  // stamp the time when a refresh has landed
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !pending) setAt(stampNow());
    was.current = pending;
  }, [pending]);
  if (!label) return null;
  const every = poll % 60_000 === 0 ? `${poll / 60_000}分ごと` : `${Math.round(poll / 1000)}秒ごと`;
  return (
    <p className={`refresh${pending ? ' is-busy' : ''}${cls ? ` ${cls}` : ''}`} aria-live="off" data-poll={poll} title={rt ? `リアルタイム更新＋${every}に再読み込み` : `${every}に自動更新`}>
      <i className={rt ? 'is-rt' : undefined} aria-hidden="true" />
      <span>最終更新 {at || '--:--'}</span>
      <span className="refresh-sub">{pending ? '更新中…' : rt ? '自動更新中' : `${every}に更新`}</span>
    </p>
  );
}
