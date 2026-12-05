'use client';
// 「あと2時間15分」. Rendered empty on the server (time differs between server and browser), filled after mount.
import { useEffect, useState } from 'react';
import { countdown } from '@/lib/live/time';

export function Countdown({ iso, prefix = '' }: { iso: string; prefix?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  if (now === null) return null;
  const t = countdown(iso, now);
  return t ? <span className="cd">{prefix}{t}</span> : null;
}
