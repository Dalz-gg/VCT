'use client';
// Small red dot on the LIVE nav items while a match is live (GET /api/live/status, CDN-cached ~20 s).
import { useEffect, useState } from 'react';

let shared: Promise<number> | null = null;
let sharedAt = 0;
function liveCount(): Promise<number> {
  if (!shared || Date.now() - sharedAt > 55_000) {
    sharedAt = Date.now();
    shared = fetch('/api/live/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { live: 0 }))
      .then((j: { live?: number }) => Number(j.live) || 0)
      .catch(() => 0);
  }
  return shared;
}

export function LiveDot() {
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    const tick = () => liveCount().then((x) => alive && setN(x));
    tick();
    const id = window.setInterval(() => document.visibilityState === 'visible' && tick(), 60_000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);
  return n > 0 ? <span className="live-dot" role="img" aria-label={`${n}試合 配信中`} /> : null;
}
