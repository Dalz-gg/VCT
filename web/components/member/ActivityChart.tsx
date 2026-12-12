'use client';
// 30-day activity bars (JST days from the bot): メッセージ / ボイス / XP / FP, one measure at a time (one axis).
// Bars grow in on load and on switching (off under prefers-reduced-motion); hover / focus shows the day's value;
// 「表で見る」 has the same numbers as a table.
import { useState } from 'react';
import type { DailyActivity } from '@/lib/bot/types';

type Key = 'messages' | 'vc' | 'xp' | 'dp';
const METRICS: { key: Key; label: string; unit: string }[] = [
  { key: 'messages', label: 'メッセージ', unit: '件' },
  { key: 'vc', label: 'ボイス', unit: '分' },
  { key: 'xp', label: 'XP', unit: 'XP' },
  { key: 'dp', label: 'FP', unit: 'FP' },
];

const val = (d: DailyActivity, k: Key) => (k === 'vc' ? Math.round((d.vc_seconds || 0) / 60) : k === 'messages' ? d.messages || 0 : k === 'xp' ? d.xp || 0 : d.dp || 0);
const md = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
const DOW = ['日', '月', '火', '水', '木', '金', '土'];
const dow = (date: string) => DOW[new Date(`${date}T00:00:00Z`).getUTCDay()];

/** a "nice" axis max: 1, 2, 2.5 or 5 × 10^n */
function niceMax(x: number): number {
  if (x <= 4) return 4;
  const p = Math.pow(10, Math.floor(Math.log10(x)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= x) return m * p;
  return 10 * p;
}

const fmtVc = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}時間${min % 60 ? `${min % 60}分` : ''}` : `${min}分`);
const fmt = (v: number, k: Key) => (k === 'vc' ? fmtVc(v) : `${v.toLocaleString('ja-JP')} ${METRICS.find((m) => m.key === k)!.unit}`);

export function ActivityChart({ daily }: { daily: DailyActivity[] }) {
  const [k, setK] = useState<Key>('messages');
  const [hover, setHover] = useState<number | null>(null);
  const days = daily.slice(-30);
  const vals = days.map((d) => val(d, k));
  const max = niceMax(Math.max(...vals, 0));
  const ticks = [max, max / 2, 0];
  const total = vals.reduce((a, b) => a + b, 0);
  const active = vals.filter((v) => v > 0).length;
  const h = hover !== null ? days[hover] : null;
  const empty = total === 0;

  return (
    <div className="mb-chart">
      <div className="mb-chart-top">
        <div className="mb-seg" role="tablist" aria-label="グラフの項目">
          {METRICS.map((m) => (
            <button key={m.key} type="button" role="tab" aria-selected={m.key === k} className="mb-seg-b" onClick={() => { setK(m.key); setHover(null); }}>
              {m.label}
            </button>
          ))}
        </div>
        <p className="mb-chart-sum">
          30日で <b>{fmt(total, k)}</b>
          <span>活動した日 {active}日</span>
        </p>
      </div>
      <div className="mb-plot" onMouseLeave={() => setHover(null)}>
        <div className="mb-grid" aria-hidden="true">
          {ticks.map((t, i) => (
            <span key={i} className="mb-grid-l" style={{ bottom: `${(t / max) * 100}%` }}>
              <i>{empty && t > 0 ? '' : k === 'vc' && t >= 60 ? `${Math.round((t / 60) * 10) / 10}h` : (Math.round(t * 10) / 10).toLocaleString('ja-JP')}</i>
            </span>
          ))}
        </div>
        <ol className="mb-bars" key={k} aria-label={`日別の${METRICS.find((m) => m.key === k)!.label}`}>
          {days.map((d, i) => {
            const v = vals[i];
            return (
              <li key={d.date} className={`mb-bar-c${hover === i ? ' is-hover' : ''}`} onMouseEnter={() => setHover(i)}>
                <button type="button" className="mb-bar-hit" onFocus={() => setHover(i)} onBlur={() => setHover(null)} aria-label={`${md(d.date)}(${dow(d.date)}) ${fmt(v, k)}`}>
                  <span className="mb-bar" style={{ height: `${v > 0 ? Math.max(1.5, (v / max) * 100) : 0}%`, ['--i' as string]: i }} />
                </button>
              </li>
            );
          })}
        </ol>
        {empty ? <p className="mb-chart-empty"><span>この期間の記録はまだありません。日別の記録は、BOT がこれから毎日貯めていきます。</span></p> : null}
        {h && hover !== null && !empty ? (
          <div className="mb-tip" style={{ left: `clamp(44px, ${((hover + 0.5) / days.length) * 100}%, calc(100% - 44px))` }} role="status">
            <span>{md(h.date)}({dow(h.date)})</span>
            <b>{fmt(vals[hover], k)}</b>
          </div>
        ) : null}
      </div>
      <div className="mb-axis" aria-hidden="true">
        {days.map((d, i) => (
          <span key={d.date} style={{ left: `${((i + 0.5) / days.length) * 100}%` }} className={(days.length - 1 - i) % 7 === 0 || (i === 0 && (days.length - 1) % 7 >= 3) ? '' : 'is-hidden'}>
            {md(d.date)}
          </span>
        ))}
      </div>
      <details className="mb-table">
        <summary>表で見る</summary>
        <div className="mb-table-scroll">
          <table>
            <thead>
              <tr><th scope="col">日付</th><th scope="col">メッセージ</th><th scope="col">ボイス</th><th scope="col">XP</th><th scope="col">FP</th></tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.date}>
                  <th scope="row">{md(d.date)}({dow(d.date)})</th>
                  <td>{(d.messages || 0).toLocaleString('ja-JP')}</td>
                  <td>{fmtVc(Math.round((d.vc_seconds || 0) / 60))}</td>
                  <td>{(d.xp || 0).toLocaleString('ja-JP')}</td>
                  <td>{(d.dp || 0).toLocaleString('ja-JP')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
