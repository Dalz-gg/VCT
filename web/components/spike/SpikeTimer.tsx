'use client';
// A. Upcoming match header: the spike is planted when the header comes into view, then ticks down to the start.
// The pulse gets faster as the start nears (1 h → mm:ss, last 10 s: big red digits); at 0 「まもなく開始」.
// The page itself switches to LIVE when the match data does (LiveRefresher).
import { useEffect, useRef, useState } from 'react';
import { Spike } from './Spike';

function beatOf(s: number): number {
  if (s <= 0) return 0.5;
  if (s <= 10) return 0.2;
  if (s <= 60) return 0.4;
  if (s <= 600) return 0.7;
  if (s <= 3600) return 1.1;
  return 2.2;
}
const p2 = (n: number) => String(n).padStart(2, '0');

export function SpikeTimer({ iso }: { iso: string }) {
  const at = Date.parse(iso);
  const [now, setNow] = useState<number | null>(null);
  const wasHot = useRef(false);
  const [seen, setSeen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const left = now === null ? null : Math.ceil((at - now) / 1000);

  useEffect(() => {
    setNow(Date.now());
    let id = 0;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const s = (at - t) / 1000;
      // every second in the last hour, else every 30 s
      id = window.setTimeout(tick, s <= 3600 ? 1000 - (t % 1000) + 5 : 30_000);
    };
    id = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    return () => window.clearTimeout(id);
  }, [at]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return setSeen(true);
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setSeen(true);
        io.disconnect();
      }
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  let text: React.ReactNode = ' ';
  let cap = 'SPIKE PLANTED';
  let mode = '';
  if (left !== null) {
    if (left <= 0) {
      text = 'まもなく開始';
      cap = 'MATCH START';
      mode = ' is-zero';
    } else if (left <= 10) {
      text = String(left);
      cap = 'MATCH START';
      mode = ' is-final';
    } else if (left <= 3600) {
      text = `${p2(Math.floor(left / 60))}:${p2(left % 60)}`;
    } else if (left < 86400) {
      text = <>{Math.floor(left / 3600)}<small>時間</small>{Math.floor((left % 3600) / 60)}<small>分</small></>;
    } else {
      text = <><small>あと</small>{Math.floor(left / 86400)}<small>日</small></>;
    }
  }
  // After the last-seconds flash, stay armed at 0 instead of replaying the plant.
  const hot = seen && left !== null && left <= 3 && left > 0;
  if (hot) wasHot.current = true;
  const state = !seen ? 'off' : hot ? 'hot' : wasHot.current && left !== null && left <= 0 ? 'armed' : 'plant';
  return (
    <div className={`st${mode}`} ref={ref}>
      <p className="st-vs" aria-hidden="true">VS</p>
      <div className="st-dev">
        <Spike size={96} state={state} beat={beatOf(left ?? 99999)} cls="st-spk" />
      </div>
      <p className="st-cap en" aria-hidden="true">{cap}</p>
      <p className="st-t" aria-live={left !== null && left <= 10 ? 'off' : 'polite'}>
        <span className="sr-only">試合開始まで </span>
        {text}
      </p>
    </div>
  );
}
