'use client';
// Keeps a LIVE page fresh: Supabase Realtime (matches / match_maps changes, public tables) → router.refresh()
// after a short debounce (the admin save revalidates the ISR page first), plus polling every 30 s while the tab
// is visible (fallback when Realtime is unavailable). Without Supabase env it only polls.
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { getBrowserSupabase } from '@/lib/supabase/client';

export function LiveRefresher({ matchId, poll = 30_000, label = true }: { matchId?: number; poll?: number; label?: boolean }) {
  const router = useRouter();
  const [at, setAt] = useState<string>('');
  const [rt, setRt] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => {
    const stamp = () => setAt(new Date().toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' }));
    stamp();
    const refresh = (delay: number) => {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        router.refresh();
        stamp();
      }, delay);
    };
    const iv = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh(0);
    }, poll);
    const onVis = () => document.visibilityState === 'visible' && refresh(0);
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
  if (!label) return null;
  return (
    <p className="refresh" aria-live="off">
      <i className={rt ? 'is-rt' : undefined} aria-hidden="true" />
      {rt ? '自動更新中' : `${Math.round(poll / 1000)}秒ごとに更新`}
      {at ? ` · ${at}` : ''}
    </p>
  );
}
