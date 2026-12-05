'use client';
// Per-map player stats: map switcher (全マップ / Map 1 …) + one sortable table per team (team colour on top).
import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import type { TeamView } from '@/lib/live/view';

export interface StatViewRow {
  player_id: number;
  ign: string;
  agent: string | null;
  agents?: string[];
  rating: number | null;
  acs: number | null;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  kast: number | null;
  adr: number | null;
  hs_pct: number | null;
  first_kills: number | null;
  first_deaths: number | null;
}
export interface StatTeam {
  team: TeamView;
  rows: StatViewRow[];
}
export interface StatMap {
  key: string;
  label: string;
  teams: StatTeam[];
}

type Col = { k: keyof StatViewRow | 'kd' | 'fkfd'; label: string; title: string; fmt?: (r: StatViewRow) => string; num: (r: StatViewRow) => number | null };
const n = (x: number | null) => (x == null ? null : x);
const f2 = (x: number | null) => (x == null ? '–' : x.toFixed(2));
const f0 = (x: number | null) => (x == null ? '–' : String(Math.round(x)));
const pc = (x: number | null) => (x == null ? '–' : `${Math.round(x)}%`);
const sgn = (x: number | null) => (x == null ? '–' : x > 0 ? `+${x}` : String(x));
const diff = (a: number | null, b: number | null) => (a == null || b == null ? null : a - b);

const COLS: Col[] = [
  { k: 'rating', label: 'R', title: 'Rating', fmt: (r) => f2(r.rating), num: (r) => n(r.rating) },
  { k: 'acs', label: 'ACS', title: '平均コンバットスコア', fmt: (r) => f0(r.acs), num: (r) => n(r.acs) },
  { k: 'kills', label: 'K', title: 'キル', fmt: (r) => f0(r.kills), num: (r) => n(r.kills) },
  { k: 'deaths', label: 'D', title: 'デス', fmt: (r) => f0(r.deaths), num: (r) => n(r.deaths) },
  { k: 'assists', label: 'A', title: 'アシスト', fmt: (r) => f0(r.assists), num: (r) => n(r.assists) },
  { k: 'kd', label: '+/−', title: 'キル − デス', fmt: (r) => sgn(diff(r.kills, r.deaths)), num: (r) => diff(r.kills, r.deaths) },
  { k: 'kast', label: 'KAST', title: 'キル・アシスト・生存・トレードのいずれかがあったラウンドの割合', fmt: (r) => pc(r.kast), num: (r) => n(r.kast) },
  { k: 'adr', label: 'ADR', title: '1ラウンドあたりの平均ダメージ', fmt: (r) => f0(r.adr), num: (r) => n(r.adr) },
  { k: 'hs_pct', label: 'HS%', title: 'ヘッドショット率', fmt: (r) => pc(r.hs_pct), num: (r) => n(r.hs_pct) },
  { k: 'first_kills', label: 'FK', title: 'ファーストキル', fmt: (r) => f0(r.first_kills), num: (r) => n(r.first_kills) },
  { k: 'first_deaths', label: 'FD', title: 'ファーストデス', fmt: (r) => f0(r.first_deaths), num: (r) => n(r.first_deaths) },
];

function Table({ t, sort, setSort }: { t: StatTeam; sort: { k: Col['k']; desc: boolean }; setSort: (s: { k: Col['k']; desc: boolean }) => void }) {
  const col = COLS.find((c) => c.k === sort.k) || COLS[1];
  const rows = [...t.rows].sort((a, b) => {
    const x = col.num(a);
    const y = col.num(b);
    if (x == null && y == null) return a.ign.localeCompare(b.ign);
    if (x == null) return 1;
    if (y == null) return -1;
    return sort.desc ? y - x : x - y;
  });
  const style = { ['--tc' as string]: t.team.tc, ['--tca' as string]: t.team.tca } as CSSProperties;
  return (
    <div className="st" style={style}>
      <p className="st-team">
        {t.team.href ? <Link href={t.team.href}>{t.team.name} <span className="arrow" aria-hidden="true">→</span></Link> : t.team.name}
      </p>
      <div className="st-scroll" tabIndex={0} role="region" aria-label={`${t.team.name} の選手成績`}>
        <table className="st-table">
          <thead>
            <tr>
              <th scope="col" className="st-p">選手</th>
              {COLS.map((c) => (
                <th key={c.k} scope="col" aria-sort={sort.k === c.k ? (sort.desc ? 'descending' : 'ascending') : undefined}>
                  <button type="button" title={`${c.title}で並べ替え`} onClick={() => setSort({ k: c.k, desc: sort.k === c.k ? !sort.desc : true })}>
                    {c.label}
                    <span className="st-sort" aria-hidden="true">{sort.k === c.k ? (sort.desc ? '▼' : '▲') : ''}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.player_id}>
                <th scope="row" className="st-p">
                  <Link href={`/players/${r.player_id}`}>{r.ign}</Link>
                  <span className="st-agent">{(r.agents && r.agents.length ? r.agents : [r.agent]).filter(Boolean).join(' / ') || '—'}</span>
                </th>
                {COLS.map((c) => (
                  <td key={c.k} className={sort.k === c.k ? 'is-sorted' : undefined}>{c.fmt!(r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function MatchStats({ maps, initial }: { maps: StatMap[]; initial: string }) {
  const [cur, setCur] = useState(initial);
  const [sort, setSort] = useState<{ k: Col['k']; desc: boolean }>({ k: 'acs', desc: true });
  const m = maps.find((x) => x.key === cur) || maps[0];
  return (
    <div className="ms">
      {maps.length > 1 ? (
        <div className="ms-tabs" role="tablist" aria-label="マップの切り替え">
          {maps.map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={x.key === m.key} className="ms-tab" onClick={() => setCur(x.key)}>
              {x.label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="ms-tables" role="tabpanel" aria-label={m.label}>
        {m.teams.map((t) => (
          <Table key={t.team.key} t={t} sort={sort} setSort={setSort} />
        ))}
      </div>
    </div>
  );
}
