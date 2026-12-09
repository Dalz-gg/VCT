'use client';
// Championship Points on /format:
//  1. the point ladder: 1st-place points per event as bars (grow + count up when seen); tap a row for 2nd–4th.
//  2. "best of stage": an example stage plays out — three results drop in, the best is locked in, the rest
//     are struck through, the stage total appears. 「もう一度」 replays it.
//  3. the 4 Champions slots per territory: 2 from Cup 2, 2 from points.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { FormatPoints, PointsRow } from '@/lib/types';
import { Mark } from './Mark';

const nf = (n: number) => n.toLocaleString('en-US');
const TIER: Record<string, string> = { open: 'Open', regional: '地域大会', global: '世界大会', champions: '世界大会' };

/** Adds .is-in once the element is on screen (and counts numbers up inside it). */
function useSeen<T extends HTMLElement>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, seen];
}

function Count({ to, on }: { to: number; on: boolean }) {
  const [v, setV] = useState(to);
  const started = useRef(false);
  useEffect(() => {
    if (!on || started.current) return;
    started.current = true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 1200);
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    setV(0);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [on, to]);
  return <>{nf(v)}</>;
}

function Ladder({ rows }: { rows: PointsRow[] }) {
  const list = rows.filter((r) => r.p.length);
  const max = Math.max(1, ...list.map((r) => r.p[0]));
  const [open, setOpen] = useState<string | null>(null);
  const [ref, seen] = useSeen<HTMLOListElement>();
  return (
    <ol className={`pl-ladder${seen ? ' is-in' : ''}`} ref={ref}>
      {list.map((r, i) => {
        const on = open === r.key;
        return (
          <li key={r.key} className={`pl-row pl-row--${r.tier}${on ? ' is-open' : ''}`} style={{ '--d': i, '--w': `${Math.max(0.6, (r.p[0] / max) * 100).toFixed(2)}%` } as CSSProperties}>
            <button type="button" className="pl-btn" aria-expanded={on} onClick={() => setOpen(on ? null : r.key)}>
              <span className="pl-name">
                <small>{TIER[r.tier]}</small>
                {r.name}
              </span>
              <span className="pl-track" aria-hidden="true"><span className="pl-fill" /></span>
              <span className="pl-num">
                <Count to={r.p[0]} on={seen} />
                <small>pt</small>
              </span>
            </button>
            <div className="pl-more" hidden={!on}>
              {r.p.map((v, k) => (
                <span key={k} className="pl-chip"><small>{k + 1}位</small>{nf(v)}</span>
              ))}
              {r.low ? <span className="pl-chip pl-chip--low">{r.low}</span> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function BestOf({ ex }: { ex: NonNullable<FormatPoints['example']> }) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const [run, setRun] = useState(0);
  const best = Math.max(...ex.items.map((x) => x.pts));
  return (
    <div className={`pl-best${seen ? ' is-in' : ''}`} ref={ref}>
      <div className="pl-best-head">
        <span className="en">Best of Stage</span>
        <span className="pl-best-st">{ex.stage}の例</span>
        <button type="button" className="pl-replay" onClick={() => setRun((x) => x + 1)} aria-label="アニメーションをもう一度">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>
          もう一度
        </button>
      </div>
      <ol className="pl-best-list" key={run}>
        {ex.items.map((x, i) => (
          <li key={i} className={x.pts === best ? 'is-best' : 'is-cut'} style={{ '--d': i } as CSSProperties}>
            <span className="pl-best-l">{x.label}</span>
            <span className="pl-best-p">{nf(x.pts)}<small>pt</small></span>
            {x.pts === best ? <span className="pl-best-tag en">Best</span> : null}
          </li>
        ))}
        <li className="pl-best-sum" style={{ '--d': ex.items.length } as CSSProperties}>
          <span className="pl-best-l">{ex.stage}のポイント</span>
          <span className="pl-best-p">{nf(best)}<small>pt</small></span>
        </li>
      </ol>
      <p className="pl-best-formula" aria-label="キックオフステージ、ステージ1、ステージ2の最高成績の合計がシーズンのポイント">
        <span>Kickoff</span><i>+</i><span>Stage 1</span><i>+</i><span>Stage 2</span><i>=</i><b>シーズン</b>
      </p>
      {ex.note ? <p className="pl-cap">{ex.note}</p> : null}
    </div>
  );
}

function Slots() {
  const [ref, seen] = useSeen<HTMLDivElement>();
  return (
    <div className={`pl-slots${seen ? ' is-in' : ''}`} ref={ref}>
      <p className="pl-slots-h"><span className="en">Road to Champions</span>各テリトリーの4枠</p>
      <ol className="pl-slot-row">
        {['Cup 2 優勝', 'Cup 2 準優勝', 'ポイント上位', 'ポイント上位'].map((t, i) => (
          <li key={i} className={i < 2 ? 'is-cup' : 'is-pt'} style={{ '--d': i } as CSSProperties}>
            <span className="pl-slot-n en">{i + 1}</span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
      <p className="pl-terr" aria-label="Americas、EMEA、Pacific、Chinaの4テリトリーそれぞれ">
        {['Americas', 'EMEA', 'Pacific', 'China'].map((t) => (
          <span key={t} className={t === 'Pacific' ? 'is-pac' : ''}>{t}</span>
        ))}
      </p>
    </div>
  );
}

export function PointsLab({ pts }: { pts: FormatPoints }) {
  const rows = pts.table || [];
  const q = rows.find((r) => r.key === 'qual')?.p[0];
  const c2 = rows.find((r) => r.key === 'cup2')?.p[0];
  return (
    <div className="pl">
      <ul className="pl-rules">
        {(pts.rules || []).map((r, i) => (
          <li key={i} className="pl-rule rv" style={{ '--d': i } as CSSProperties}>
            <span className="pl-rule-i en">{String(i + 1).padStart(2, '0')}</span>
            <span className="pl-rule-en en">{r.en}</span>
            <b className="pl-rule-t">{r.title}</b>
            <span className="pl-rule-x">{r.text} <Mark s={r.status} /></span>
          </li>
        ))}
      </ul>

      <div className="pl-grid">
        <div className="pl-card pl-card--ladder rv">
          <p className="pl-card-h">
            <span className="en">Points Ladder</span>
            <span>優勝したときのポイント</span>
            <Mark s={pts.status} />
          </p>
          {q && c2 ? (
            <p className="pl-x">
              Cup 2 優勝は、オープン予選優勝の <b className="en"><small>×</small>{Math.round(c2 / q)}</b>
            </p>
          ) : null}
          <Ladder rows={rows} />
          <p className="pl-cap">行をタップすると、2位〜4位のポイントが見られます。</p>
        </div>
        <div className="pl-side">
          {pts.example ? <div className="pl-card rv" style={{ '--d': 1 } as CSSProperties}><BestOf ex={pts.example} /></div> : null}
          <div className="pl-card rv" style={{ '--d': 2 } as CSSProperties}><Slots /></div>
        </div>
      </div>
      {pts.table_note ? <p className="pl-note">{pts.table_note}</p> : null}
    </div>
  );
}
