'use client';
// Player stats for one map: paste a table copied from a spreadsheet (TSV / CSV), check the preview, save.
// Columns: IGN, agent, rating, ACS, K, D, A, KAST, ADR, HS%, FK, FD (header row optional, any order with a header;
// an optional Team column). Unknown IGNs become new players of the chosen team.
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { saveStats, type StatInput } from '@/app/admin/live/actions';
import { DEFAULT_HEADER_JP, defaultSide, parseStatsTable, type ParsedStat } from '@/lib/live/stats';
import type { ScorerTeam } from './Scorer';

export interface PasteMap { order: number; name: string | null; count: number }
export interface KnownPlayer { id: number; ign: string; team_slug: string | null }

const SAMPLE = `IGN\tAgent\tRating\tACS\tK\tD\tA\tKAST\tADR\tHS%\tFK\tFD
PlayerA\tJett\t1.32\t265\t22\t14\t3\t76%\t168.2\t28%\t5\t2`;

export function StatsPaste({ matchId, maps, t1, t2, players, readOnly }: { matchId: number; maps: PasteMap[]; t1: ScorerTeam; t2: ScorerTeam; players: KnownPlayer[]; readOnly: boolean }) {
  const router = useRouter();
  const [mapOrder, setMapOrder] = useState<number>(maps.find((x) => !x.count)?.order ?? maps[0]?.order ?? 1);
  const [text, setText] = useState('');
  const [sides, setSides] = useState<Record<number, 1 | 2>>({});
  const [replace, setReplace] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  const parsed = useMemo(() => (text.trim() ? parseStatsTable(text) : null), [text]);
  const key = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const sideOf = (r: ParsedStat, i: number, n: number): 1 | 2 => {
    if (sides[r.line]) return sides[r.line];
    if (r.team) {
      const k = key(r.team);
      if ([t1.slug, t1.name, t1.short].some((x) => x && key(x) === k)) return 1;
      if ([t2.slug, t2.name, t2.short].some((x) => x && key(x) === k)) return 2;
    }
    const known = players.find((p) => p.ign.toLowerCase() === r.ign.toLowerCase());
    if (known?.team_slug && known.team_slug === t1.slug) return 1;
    if (known?.team_slug && known.team_slug === t2.slug) return 2;
    return defaultSide(i, n);
  };
  const playerOf = (r: ParsedStat, side: 1 | 2) => {
    const team = side === 1 ? t1.slug : t2.slug;
    const same = players.filter((p) => p.ign.toLowerCase() === r.ign.toLowerCase());
    return same.find((p) => team && p.team_slug === team) || same.find((p) => !p.team_slug) || null;
  };
  const rows = parsed?.rows || [];
  const canSave = !!parsed && !parsed.errors.length && rows.length > 0 && !readOnly && maps.length > 0;
  const save = () =>
    start(async () => {
      setMsg(null);
      const input: StatInput[] = rows.map((r, i) => ({
        ign: r.ign, side: sideOf(r, i, rows.length), agent: r.agent, rating: r.rating, acs: r.acs, kills: r.kills, deaths: r.deaths, assists: r.assists,
        kast: r.kast, adr: r.adr, hs_pct: r.hs_pct, first_kills: r.first_kills, first_deaths: r.first_deaths,
      }));
      const res = await saveStats(matchId, mapOrder, input, replace);
      if (!res.ok) return setMsg({ ok: false, t: res.error });
      setMsg({ ok: true, t: res.msg || '保存しました。' });
      setText('');
      setSides({});
      router.refresh();
    });
  if (!maps.length) return <p className="ed-help">先に「スコア入力」でマップを作ると、マップごとのスタッツを貼り付けられます。</p>;
  const n = (x: number | null, pct = false) => (x == null ? '–' : `${x}${pct ? '%' : ''}`);
  return (
    <div className="sp-paste">
      <div className="ed-2">
        <div>
          <label className="ed-l" htmlFor="sp-map">マップ</label>
          <select id="sp-map" className="field" value={mapOrder} onChange={(e) => setMapOrder(Number(e.target.value))}>
            {maps.map((x) => (
              <option key={x.order} value={x.order}>MAP {x.order} {x.name || ''}{x.count ? `(${x.count}人分 登録済み)` : ''}</option>
            ))}
          </select>
        </div>
        <div>
          <span className="ed-l">保存のしかた</span>
          <label className="ed-check">
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            このマップの表を貼った内容で置き換える
          </label>
        </div>
      </div>
      <label className="ed-l" htmlFor="sp-text">表を貼り付け <small>スプレッドシートからコピー(タブ区切り)か CSV。見出しがなければ {DEFAULT_HEADER_JP} の順</small></label>
      <textarea id="sp-text" className="field sp-text" rows={6} value={text} placeholder={SAMPLE} spellCheck={false} onChange={(e) => setText(e.target.value)} />
      {parsed ? (
        <>
          {parsed.errors.length ? (
            <ul className="sp-errs" role="alert">
              {parsed.errors.slice(0, 8).map((e) => <li key={e}>{e}</li>)}
            </ul>
          ) : null}
          {parsed.warnings.length ? <p className="sp-warn">{parsed.warnings.join(' ')}</p> : null}
          {rows.length ? (
            <div className="st-scroll sp-prev" tabIndex={0} role="region" aria-label="プレビュー">
              <table className="st-table">
                <thead>
                  <tr>
                    <th className="st-p">IGN</th><th>チーム</th><th>選手</th><th>エージェント</th><th>R</th><th>ACS</th><th>K</th><th>D</th><th>A</th><th>KAST</th><th>ADR</th><th>HS%</th><th>FK</th><th>FD</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const side = sideOf(r, i, rows.length);
                    const p = playerOf(r, side);
                    return (
                      <tr key={r.line} className={r.errors.length ? 'is-err' : undefined}>
                        <th className="st-p">{r.ign || '(空)'}</th>
                        <td>
                          <select className="field field--sm" aria-label={`${r.ign} のチーム`} value={side} onChange={(e) => setSides((s) => ({ ...s, [r.line]: Number(e.target.value) as 1 | 2 }))}>
                            <option value={1}>{t1.short}</option>
                            <option value={2}>{t2.short}</option>
                          </select>
                        </td>
                        <td>{p ? <span className="sp-ok">登録済み</span> : <span className="sp-new">新規</span>}</td>
                        <td>{r.agent || '–'}</td>
                        <td>{n(r.rating)}</td><td>{n(r.acs)}</td><td>{n(r.kills)}</td><td>{n(r.deaths)}</td><td>{n(r.assists)}</td>
                        <td>{n(r.kast, true)}</td><td>{n(r.adr)}</td><td>{n(r.hs_pct, true)}</td><td>{n(r.first_kills)}</td><td>{n(r.first_deaths)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : null}
      <div className="ed-actions-row sp-act">
        {msg ? <p className={msg.ok ? 'form-ok' : 'cmt-err'} role="status">{msg.t}</p> : null}
        <span className="ed-spacer" />
        <button type="button" className="btn btn--sm btn--solid" disabled={!canSave || pending} onClick={save}>
          {pending ? '保存中…' : `MAP ${mapOrder} のスタッツを保存`}
        </button>
      </div>
    </div>
  );
}
