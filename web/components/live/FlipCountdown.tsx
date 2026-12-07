'use client';
// Big countdown for the NEXT MATCH card: 日 / 時間 / 分 / 秒 with digits that flip when they change.
// The server renders it from its own clock (now prop) so the HTML already shows a value (no JS: a static snapshot);
// the browser then ticks every second. Under prefers-reduced-motion the digits simply change.
import { useEffect, useState } from 'react';

const pad = (n: number) => String(n).padStart(2, '0');

function Digits({ v }: { v: string }) {
  return (
    <span className="fc-digits">
      {v.split('').map((d, i) => (
        // the key changes with the digit → the new digit mounts and plays the flip animation
        <span key={`${i}-${d}`} className="fc-d">{d}</span>
      ))}
    </span>
  );
}

export function FlipCountdown({ iso, now: serverNow }: { iso: string; now: number }) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((Date.parse(iso) - now) / 1000));
  if (!Number.isFinite(s)) return null;
  if (s <= 0) return <p className="fc fc--soon">まもなく開始</p>;
  const d = Math.floor(s / 86400);
  const parts: [string, string][] = [
    ...(d > 0 ? ([[String(d), '日']] as [string, string][]) : []),
    [pad(Math.floor((s % 86400) / 3600)), '時間'],
    [pad(Math.floor((s % 3600) / 60)), '分'],
    [pad(s % 60), '秒'],
  ];
  const label = `開始まで ${d > 0 ? `${d}日` : ''}${Math.floor((s % 86400) / 3600)}時間${Math.floor((s % 3600) / 60)}分`;
  return (
    <p className="fc" role="timer" aria-label={label}>
      {parts.map(([v, u]) => (
        <span key={u} className="fc-u" aria-hidden="true">
          <Digits v={v} />
          <span className="fc-l">{u}</span>
        </span>
      ))}
    </p>
  );
}
