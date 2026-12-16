'use client';
// 絵文字の記録 (/me/data): 30-day totals, the per-day chart for all emoji or for one picked emoji, and the most used
// emoji as tiles (count, messages / reactions split, a small 30-day trend). Server emoji are images from Discord's CDN.
import { useState } from 'react';
import type { DailyActivity, EmojiStat, EmojiSummary } from '@/lib/bot/types';
import { DayBars } from './ActivityChart';

const n = (v: number) => v.toLocaleString('ja-JP');
const times = (v: number) => `${n(v)} 回`;

export function EmojiGlyph({ e, size = 28 }: { e: EmojiStat; size?: number }) {
  if (e.url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="mb-emo-img" src={e.url} alt={`:${e.name}:`} width={size} height={size} loading="lazy" decoding="async" />;
  }
  return <span className="mb-emo-ch" style={{ fontSize: size * 0.9 }} role="img" aria-label={e.char ?? ''}>{e.char}</span>;
}

const label = (e: EmojiStat) => (e.url ? `:${e.name}:` : e.char ?? '');

export function EmojiBoard({ summary, daily }: { summary: EmojiSummary; daily: DailyActivity[] }) {
  const [pick, setPick] = useState<string | null>(null);
  const days = daily.slice(-30);
  const dates = days.map((d) => d.date);
  const picked = summary.top.find((e) => e.key === pick) ?? null;
  const vals = picked ? picked.trend.slice(-dates.length) : days.map((d) => d.emojis || 0);
  const total = vals.reduce((a, b) => a + b, 0);
  const active = vals.filter((v) => v > 0).length;

  if (!summary.total) {
    return <p className="cm-empty">まだ絵文字の記録がありません。メッセージやリアクションで絵文字を使うと、ここに貯まります（記録はこの機能ができた日から）。</p>;
  }

  const tiles: [string, number, string][] = [
    ['使った回数', summary.total, '回'],
    ['メッセージ', summary.messages, '回'],
    ['リアクション', summary.reactions, '回'],
    ['使った絵文字', summary.kinds, '種類'],
  ];
  return (
    <div className="mb-emo">
      <dl className="mb-sum">
        {tiles.map(([l, v, u]) => (
          <div key={l} className="mb-sum-t">
            <dt>{l}</dt>
            <dd><b>{n(v)}</b><small>{u}</small></dd>
          </div>
        ))}
      </dl>
      <div className="mb-chart">
        <div className="mb-chart-top">
          <div className="mb-emo-now">
            {picked ? <EmojiGlyph e={picked} size={30} /> : null}
            <span>{picked ? <>{picked.url ? label(picked) : null}<small>の推移</small></> : <>すべての絵文字<small>の推移</small></>}</span>
            {picked ? <button type="button" className="mb-seg-b" onClick={() => setPick(null)}>すべてに戻す</button> : null}
          </div>
          <p className="mb-chart-sum">
            30日で <b>{times(total)}</b>
            <span>使った日 {active}日</span>
          </p>
        </div>
        <DayBars
          dates={dates} vals={vals} format={times} label={picked ? `${label(picked)} の日別の回数` : '絵文字の日別の回数'} animKey={pick ?? 'all'}
          emptyText="この期間の記録はまだありません。"
        />
      </div>
      <h3 className="mb-emo-h">よく使う絵文字<small>選ぶと、その絵文字の推移をグラフに出します</small></h3>
      <ol className="mb-emo-list">
        {summary.top.map((e, i) => {
          const peak = Math.max(1, ...e.trend);
          const on = e.key === pick;
          return (
            <li key={e.key}>
              <button type="button" className="mb-emo-t" aria-pressed={on} onClick={() => setPick(on ? null : e.key)}>
                <span className="mb-emo-rank">{String(i + 1).padStart(2, '0')}</span>
                <span className="mb-emo-g"><EmojiGlyph e={e} /></span>
                <span className="mb-emo-body">
                  <span className="mb-emo-name"><span className="mb-emo-nm">{e.url ? label(e) : null}</span><b>{n(e.count)}</b><small>回</small></span>
                  <span className="mb-emo-split"><span>メッセージ {n(e.messages)}</span><span>リアクション {n(e.reactions)}</span></span>
                  <span className="mb-emo-spark" aria-hidden="true">
                    {e.trend.slice(-30).map((v, j) => <i key={j} style={{ height: `${v > 0 ? Math.max(12, (v / peak) * 100) : 0}%` }} />)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mb-emo-note">1つのメッセージの中で同じ絵文字を何個使っても 1 回と数えます。リアクションは付けた回数です。</p>
    </div>
  );
}
