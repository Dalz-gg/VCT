'use client';
/* eslint-disable @next/next/no-img-element */
// Finished match: map tabs (全マップ / MAP 1 …) → map banner, half / pistol facts, round history grid,
// player tables with 全体 / アタッカー / ディフェンダー. Data is prepared on the server (lib/live/result.ts).
import Link from 'next/link';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { MapPanel, PRow, Side, StatLine, TeamSum } from '@/lib/live/result';
import type { Round, RoundHow } from '@/lib/live/types';
import type { TeamView } from '@/lib/live/view';
import { TeamMark } from './bits';

export interface CountryView {
  flag: string;
  name: string;
}
export interface ResultArt {
  /** map name → image URL */
  maps: Record<string, string>;
  /** agent name → icon URL */
  agents: Record<string, string>;
  /** country code → flag + name */
  countries: Record<string, CountryView>;
}

const tv = (t: TeamView) => ({ ['--tc' as string]: t.tc, ['--tca' as string]: t.tca }) as CSSProperties;
const SIDE_JP: Record<Side, string> = { all: '全体', atk: 'アタッカー', def: 'ディフェンダー' };
export const HOW_JP: Record<RoundHow, string> = { elim: '殲滅', boom: 'スパイク爆破', defuse: 'スパイク解除', time: '時間切れ' };

// ------------------------------------------------------------------ icons (24×24, currentColor)
export function HowIcon({ how }: { how: RoundHow | null }) {
  const p = { viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false } as const;
  // drawn for this site in the familiar in-game style: ring + cross / blast / wire cutters / hourglass
  if (how === 'elim')
    return (
      <svg {...p}>
        <circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" strokeWidth="2.6" />
        <path d="M3.6 3.6l16.8 16.8M20.4 3.6L3.6 20.4" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      </svg>
    );
  if (how === 'boom')
    return (
      <svg {...p}>
        <path fill="currentColor" d="M1.5 22.5l2.4-6.6-2.6-3.4 4.8-.6-.9-5.6 4.4 3.1L11.9 1.5l2 7.6 4.3-4.4-.6 6.4 5.2-.3-3.3 4.4 2.5 7.3h-6.3l-1.3-3.3-2.6-1.6-2.6 1.6-1.3 3.3z" />
      </svg>
    );
  if (how === 'defuse')
    return (
      <svg {...p}>
        <path fill="currentColor" d="M9.2 3a1.15 1.15 0 0 1 2.3 0v5.4H9.2zM12.5 3a1.15 1.15 0 0 1 2.3 0v5.4h-2.3z" />
        <path fill="currentColor" d="M8.9 8.1h6.2l.6 2.6-1.9 1.9H10.2l-1.9-1.9z" />
        <path d="M10.4 12l-3.6 9.6M13.6 12l3.6 9.6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      </svg>
    );
  if (how === 'time')
    return (
      <svg {...p}>
        <path fill="currentColor" d="M3.5 1.8h17v2.4h-1.7L12.9 11.2v1.6l5.9 7h1.7v2.4h-17v-2.4h1.7l5.9-7v-1.6L5.2 4.2H3.5z" />
      </svg>
    );
  return (
    <svg {...p}>
      <text x="12" y="17" textAnchor="middle" fontSize="15" fontWeight="700" fill="currentColor">?</text>
    </svg>
  );
}

// ------------------------------------------------------------------ round history
function roundTitle(r: Round, i: number, t: [TeamView, TeamView], s: [number, number]) {
  const who = t[r.w - 1].short;
  const side = r.side ? `(${r.side === 'atk' ? 'アタッカー' : 'ディフェンダー'})` : '';
  const how = r.how ? HOW_JP[r.how] : r.est ? '勝ち方の記録なし' : '';
  return `R${i + 1} ${who}${side} ${how} ${s[0]}-${s[1]}`.replace(/\s+/g, ' ').trim();
}

export function RoundGrid({ rounds, t }: { rounds: Round[]; t: [TeamView, TeamView] }) {
  const groups: [string, number, number][] = [['前半', 0, 12], ['後半', 12, 24], ['OT', 24, rounds.length]];
  const score: [number, number][] = [];
  rounds.reduce<[number, number]>((acc, r) => {
    const n: [number, number] = r.w === 1 ? [acc[0] + 1, acc[1]] : [acc[0], acc[1] + 1];
    score.push(n);
    return n;
  }, [0, 0]);
  return (
    <div className="rh">
      <div className="rh-teams" aria-hidden="true">
        <span className="rh-n" />
        {t.map((x) => (
          <span key={x.key} className="rh-team" style={tv(x)}>
            <TeamMark t={x} size="xs" />
            <b>{x.short}</b>
          </span>
        ))}
      </div>
      <div className="rh-scroll" tabIndex={0} role="region" aria-label="ラウンド経緯(横にスクロールできます)">
        <ol className="rh-grid">
          {groups.map(([label, a, b]) =>
            b > a ? (
              <li key={label} className="rh-grp">
                <span className="rh-grp-l" aria-hidden="true">{label}</span>
                <ol className="rh-cols">
                  {rounds.slice(a, b).map((r, j) => {
                    const i = a + j;
                    const cell = (team: 1 | 2) =>
                      r.w === team ? (
                        <span className={`rh-c is-w rh-c--${r.side || 'x'}${r.est ? ' is-est' : ''}`}>
                          <HowIcon how={r.how} />
                        </span>
                      ) : (
                        <span className="rh-c" />
                      );
                    return (
                      <li key={i} className="rh-col" title={roundTitle(r, i, t, score[i])}>
                        <span className="rh-n">{i + 1}</span>
                        {cell(1)}
                        {cell(2)}
                        <span className="sr-only">{roundTitle(r, i, t, score[i])}</span>
                      </li>
                    );
                  })}
                </ol>
              </li>
            ) : null,
          )}
        </ol>
      </div>
    </div>
  );
}

export function RoundLegend({ est = false }: { est?: boolean }) {
  return (
    <ul className="rh-legend" aria-label="凡例">
      <li><span className="rh-sw rh-c--atk" aria-hidden="true" />アタッカー側で勝利</li>
      <li><span className="rh-sw rh-c--def" aria-hidden="true" />ディフェンダー側で勝利</li>
      {(['elim', 'boom', 'defuse', 'time'] as RoundHow[]).map((h) => (
        <li key={h}><span className="rh-ico"><HowIcon how={h} /></span>{HOW_JP[h]}</li>
      ))}
      {est ? <li><span className="rh-sw rh-sw--est" aria-hidden="true" />斜線：最終スコアから補完</li> : null}
    </ul>
  );
}

// ------------------------------------------------------------------ player tables
type ColK = 'k' | 'd' | 'a' | 'pm' | 'kd' | Exclude<keyof StatLine, 'k' | 'd' | 'a'>;
interface Col {
  k: ColK;
  label: string;
  title: string;
}
const ACS: Col = { k: 'acs', label: 'ACS', title: '平均コンバットスコア' };
const BASE: Col[] = [
  { k: 'k', label: 'K', title: 'キル' },
  { k: 'd', label: 'D', title: 'デス' },
  { k: 'a', label: 'A', title: 'アシスト' },
  { k: 'pm', label: '+/−', title: 'キル数とデス数の差' },
  { k: 'kd', label: 'K/D', title: 'キル数÷デス数' },
];
const EXTRA: Record<string, Col> = {
  rating: { k: 'rating', label: 'R', title: 'Rating' },
  kast: { k: 'kast', label: 'KAST', title: 'キル・アシスト・生存・トレードのいずれかがあったラウンドの割合' },
  adr: { k: 'adr', label: 'ADR', title: '1ラウンドあたりの平均ダメージ' },
  hs: { k: 'hs', label: 'HS%', title: 'ヘッドショット率' },
  fk: { k: 'fk', label: 'FK', title: 'ファーストキル' },
  fd: { k: 'fd', label: 'FD', title: 'ファーストデス' },
};

function valOf(r: PRow, side: Side, k: ColK): number | null {
  const s: Partial<StatLine> | null = side === 'all' ? r.all : r[side];
  if (!s) return null;
  if (k === 'pm') return s.k != null && s.d != null ? s.k - s.d : null;
  if (k === 'kd') return s.k != null && s.d != null ? (s.d ? s.k / s.d : s.k) : null;
  return s[k] ?? null;
}
function fmt(k: ColK, v: number | null): ReactNode {
  if (v == null) return '–';
  if (k === 'pm') return v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '±0';
  if (k === 'kd' || k === 'rating') return v.toFixed(2);
  if (k === 'kast' || k === 'hs') return `${Math.round(v)}%`;
  return String(Math.round(v));
}

function Agents({ list, art }: { list: string[]; art: ResultArt }) {
  if (!list.length) return <span className="ag ag--none" aria-label="不明">—</span>;
  return (
    <span className="ags">
      {list.map((a) => {
        const src = art.agents[a];
        return src ? (
          <img key={a} className="ag" src={src} alt={a} title={a} width={28} height={28} loading="lazy" />
        ) : (
          <span key={a} className="ag ag--txt" title={a} role="img" aria-label={a}>{a.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase()}</span>
        );
      })}
    </span>
  );
}

function TeamTable({ t, score, rows, side, extra, art }: { t: TeamView; score: number | null; rows: PRow[]; side: Side; extra: string[]; art: ResultArt }) {
  // ACS first (when the source has it), then K / D / A / +/− / K/D, then the other rate stats
  const cols = [...(extra.includes('acs') ? [ACS] : []), ...BASE, ...extra.map((k) => EXTRA[k]).filter(Boolean)];
  const [sort, setSort] = useState<{ k: ColK; desc: boolean }>({ k: extra.includes('acs') ? 'acs' : 'k', desc: true });
  const [scrolled, setScrolled] = useState(false);
  const sorted = [...rows].sort((a, b) => {
    const x = valOf(a, side, sort.k);
    const y = valOf(b, side, sort.k);
    if (x == null && y == null) return a.ign.localeCompare(b.ign);
    if (x == null) return 1;
    if (y == null) return -1;
    return (sort.desc ? y - x : x - y) || a.ign.localeCompare(b.ign);
  });
  return (
    <div className="mt" style={tv(t)}>
      <p className="mt-head">
        <TeamMark t={t} size="sm" />
        {t.href ? <Link className="mt-name" href={t.href}>{t.name}</Link> : <span className="mt-name">{t.name}</span>}
        {score != null ? <b className="mt-score">{score}</b> : null}
      </p>
      <div
        className={`mt-scroll${scrolled ? ' is-scrolled' : ''}`}
        tabIndex={0}
        role="region"
        aria-label={`${t.name} の選手スタッツ(${SIDE_JP[side]})`}
        onScroll={(e) => setScrolled(e.currentTarget.scrollLeft > 2)}
      >
        <table className={`mt-table${cols.length > BASE.length + 1 ? ' mt-table--wide' : ''}`}>
          <caption className="sr-only">{t.name} の選手スタッツ・{SIDE_JP[side]}</caption>
          <thead>
            <tr>
              <th scope="col" className="mt-p">選手</th>
              <th scope="col" className="mt-ag">エージェント</th>
              {cols.map((c) => (
                <th key={c.k} scope="col" aria-sort={sort.k === c.k ? (sort.desc ? 'descending' : 'ascending') : undefined}>
                  <button type="button" title={`${c.title}で並べ替え`} onClick={() => setSort({ k: c.k, desc: sort.k === c.k ? !sort.desc : true })}>
                    <abbr title={c.title}>{c.label}</abbr>
                    <span className="mt-sort" aria-hidden="true">{sort.k === c.k ? (sort.desc ? '▼' : '▲') : ''}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => {
              const c = r.country ? art.countries[r.country] : null;
              return (
                <tr key={r.player_id}>
                  <th scope="row" className="mt-p">
                    {c ? <span className="flag" role="img" aria-label={c.name} title={c.name}>{c.flag}</span> : <span className="flag" aria-hidden="true" />}
                    <Link href={`/players/${r.player_id}`}>{r.ign}</Link>
                  </th>
                  <td className="mt-ag"><Agents list={r.agents} art={art} /></td>
                  {cols.map((col) => {
                    const v = valOf(r, side, col.k);
                    const cls = [sort.k === col.k ? 'is-sorted' : '', col.k === 'pm' && v != null ? (v > 0 ? 'is-pos' : v < 0 ? 'is-neg' : '') : '']
                      .filter(Boolean)
                      .join(' ');
                    return <td key={col.k} className={cls || undefined}>{fmt(col.k, v)}</td>;
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {cols.length > 5 ? (
        <p className="mt-hint" aria-hidden="true">横にスクロールできます(選手名は固定) <span className="arrow">→</span></p>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ panel
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');

function SumTable({ sums, t }: { sums: [TeamSum, TeamSum]; t: [TeamView, TeamView] }) {
  const rows: [string, (s: TeamSum) => ReactNode][] = [
    ['ラウンド勝利', (s) => s.won],
    ['アタッカー', (s) => <>{s.atkWon}<small>/{s.atkPlayed}・{pct(s.atkWon, s.atkPlayed)}</small></>],
    ['ディフェンダー', (s) => <>{s.defWon}<small>/{s.defPlayed}・{pct(s.defWon, s.defPlayed)}</small></>],
    ['ピストル', (s) => <>{s.pistolWon}<small>/{s.pistolPlayed}</small></>],
  ];
  return (
    <table className="mr-sum">
      <caption className="sr-only">チームのラウンド成績</caption>
      <thead>
        <tr>
          <td />
          {t.map((x) => (
            <th key={x.key} scope="col" style={tv(x)}><TeamMark t={x} size="xs" />{x.short}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, f]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{f(sums[0])}</td>
            <td>{f(sums[1])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Panel({ p, t, art, side, setSide }: { p: MapPanel; t: [TeamView, TeamView]; art: ResultArt; side: Side; setSide: (s: Side) => void }) {
  const bg = p.order != null ? art.maps[p.name] : undefined;
  const pistols = p.rounds.length ? [0, 12].filter((i) => p.rounds[i]).map((i) => ({ n: i + 1, w: t[p.rounds[i].w - 1], side: p.rounds[i].side })) : [];
  const anyRows = p.rows[0].length + p.rows[1].length > 0;
  return (
    <>
      <header className={`mr-head${bg ? ' has-art' : ''}`} style={bg ? ({ ['--art' as string]: `url("${bg}")` } as CSSProperties) : undefined}>
        <span className="mr-head-bg" aria-hidden="true">{p.order != null ? p.name : 'ALL MAPS'}</span>
        <div className={`mr-head-t${p.winner === 1 ? ' is-w' : ''}`} style={tv(t[0])}>
          <TeamMark t={t[0]} size="md" />
          <span className="mr-head-name">{t[0].name}</span>
        </div>
        <div className="mr-head-mid">
          <p className="mr-head-k">{p.order != null ? `MAP ${p.order}` : 'SERIES'}</p>
          <h3 className={`mr-head-map${p.order != null ? '' : ' is-jp'}`}>{p.order != null ? p.name : '全マップ合計'}</h3>
          <p className="mr-head-score" aria-label={`${p.s1 ?? '–'} 対 ${p.s2 ?? '–'}`}>
            <b className={p.winner === 1 ? 'w' : undefined}>{p.s1 ?? '–'}</b>
            <i aria-hidden="true">-</i>
            <b className={p.winner === 2 ? 'w' : undefined}>{p.s2 ?? '–'}</b>
          </p>
          {p.pick ? <p className="mr-head-pick">{p.pick}</p> : null}
        </div>
        <div className={`mr-head-t mr-head-t--2${p.winner === 2 ? ' is-w' : ''}`} style={tv(t[1])}>
          <TeamMark t={t[1]} size="md" />
          <span className="mr-head-name">{t[1].name}</span>
        </div>
      </header>

      {p.halves.length || pistols.length || p.vod ? (
        <ul className="mr-facts">
          {p.halves.map((h) => (
            <li key={h.label}>
              <span className="mr-facts-k">{h.label}</span>
              <b className={h.s1 > h.s2 ? 'w' : undefined}>{h.s1}</b>-<b className={h.s2 > h.s1 ? 'w' : undefined}>{h.s2}</b>
            </li>
          ))}
          {pistols.length ? (
            <li>
              <span className="mr-facts-k">ピストル</span>
              {pistols.map((x) => (
                <span key={x.n} className="mr-pistol" style={tv(x.w)}>
                  <small>R{x.n}</small>
                  {x.w.short}
                </span>
              ))}
            </li>
          ) : null}
          {p.vod ? (
            <li className="mr-facts-vod">
              <a className="mr-vod" href={p.vod} target="_blank" rel="noopener noreferrer">
                <span>このマップから見る</span>
                <span className="go" aria-hidden="true">→</span>
              </a>
            </li>
          ) : null}
        </ul>
      ) : null}

      {p.order == null && p.sums ? (
        <div className="mr-blk">
          <h4 className="mr-h"><span className="en">Rounds</span>ラウンド成績</h4>
          <SumTable sums={p.sums} t={t} />
        </div>
      ) : null}

      {p.rounds.length ? (
        <div className="mr-blk">
          <h4 className="mr-h"><span className="en">Round History</span>ラウンド経緯</h4>
          <RoundGrid rounds={p.rounds} t={t} />
          <RoundLegend est={p.rounds.some((r) => r.est)} />
        </div>
      ) : null}

      {anyRows ? (
        <div className="mr-blk">
          <div className="mr-h-row">
            <h4 className="mr-h"><span className="en">Scoreboard</span>試合スタッツ</h4>
            {p.hasSides ? (
              <div className="mr-side" role="group" aria-label="集計の切り替え">
                {(['all', 'atk', 'def'] as Side[]).map((s) => (
                  <button key={s} type="button" className={`mr-side-b mr-side-b--${s}`} aria-pressed={side === s} onClick={() => setSide(s)}>
                    {SIDE_JP[s]}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div className={`mt-pair${p.extra.length > 1 ? ' mt-pair--wide' : ''}`}>
            <TeamTable t={t[0]} score={p.s1} rows={p.rows[0]} side={side} extra={p.extra} art={art} />
            <TeamTable t={t[1]} score={p.s2} rows={p.rows[1]} side={side} extra={p.extra} art={art} />
          </div>
        </div>
      ) : null}
      {p.note ? <p className="mr-note">※ {p.note}</p> : null}
    </>
  );
}

export function MatchResult({ panels, t1, t2, art, source }: { panels: MapPanel[]; t1: TeamView; t2: TeamView; art: ResultArt; source: string | null }) {
  const [cur, setCur] = useState(panels[0]?.key);
  const [side, setSide] = useState<Side>('all');
  useEffect(() => {
    const pick = () => {
      const m = /^#map-(\d+)$/.exec(window.location.hash);
      if (m && panels.some((p) => p.key === `m${m[1]}`)) setCur(`m${m[1]}`);
    };
    pick();
    window.addEventListener('hashchange', pick);
    return () => window.removeEventListener('hashchange', pick);
  }, [panels]);
  const p = panels.find((x) => x.key === cur) || panels[0];
  if (!p) return null;
  const t: [TeamView, TeamView] = [t1, t2];
  return (
    <div className="mr">
      {panels.length > 1 ? (
        <div className="mr-tabs" role="tablist" aria-label="マップの切り替え">
          {panels.map((x) => (
            <button
              key={x.key}
              id={`mr-tab-${x.key}`}
              type="button"
              role="tab"
              aria-selected={x.key === p.key}
              aria-controls="mr-panel"
              className={`mr-tab${x.winner ? ` mr-tab--w${x.winner}` : ''}`}
              style={x.winner ? tv(t[x.winner - 1]) : undefined}
              onClick={() => setCur(x.key)}
            >
              <span className="mr-tab-n">{x.order != null ? `MAP ${x.order}` : 'ALL'}</span>
              <span className={`mr-tab-name${x.order != null ? '' : ' is-jp'}`}>{x.order != null ? x.name : '全マップ'}</span>
              <span className="mr-tab-s">{x.s1 ?? '–'}-{x.s2 ?? '–'}</span>
            </button>
          ))}
        </div>
      ) : null}
      <div className="mr-panel" id="mr-panel" role="tabpanel" aria-labelledby={panels.length > 1 ? `mr-tab-${p.key}` : undefined}>
        <Panel key={p.key} p={p} t={t} art={art} side={p.hasSides ? side : 'all'} setSide={setSide} />
      </div>
      {source ? <p className="mr-src">データ出典：{source}(試合後に集計)</p> : null}
    </div>
  );
}
