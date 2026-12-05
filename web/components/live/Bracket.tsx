// Bracket view. Desktop (≥ 1024px): the whole double-elimination bracket with connector lines (server-rendered SVG).
// Mobile / tablet: one round at a time (RoundSwitcher), each match with where its winner / loser goes.
import type { SiteData } from '@/lib/data/site';
import { defaultRoundIndex, layoutBracket, roundsOf, shortRoundLabel } from '@/lib/live/bracket';
import { SIDE_JP, type Match, type Tournament } from '@/lib/live/types';
import { matchView } from '@/lib/live/view';
import { MatchBox } from './bits';
import { RoundSwitcher, type RoundGroup } from './RoundSwitcher';

export function Bracket({ matches, site, tournaments }: { matches: Match[]; site: SiteData; tournaments: Tournament[] }) {
  if (!matches.length) return null;
  const views = new Map(matches.map((m) => [m.id, matchView(site, m, tournaments)]));
  const byId = new Map(matches.map((m) => [m.id, m]));
  const L = layoutBracket(matches);
  const o = L.opts;
  const rounds = roundsOf(matches);
  const init = rounds[defaultRoundIndex(rounds)]?.key || rounds[0].key;
  const groups: RoundGroup[] = [];
  for (const r of rounds) {
    let g = groups.find((x) => x.key === r.side);
    if (!g) groups.push((g = { key: r.side, label: SIDE_JP[r.side], rounds: [] }));
    g.rounds.push({ key: r.key, label: r.side === 'final' ? r.label : shortRoundLabel(r.label), live: r.live, done: r.done });
  }
  const route = (id: number | null) => (id && byId.get(id)?.round_label) || '';
  const panels = Object.fromEntries(
    rounds.map((r) => [
      r.key,
      <ol key={r.key} className="rs-list">
        {r.matches.map((m) => {
          const w = route(m.next_match_id);
          const l = route(m.loser_next_match_id);
          return (
            <li key={m.id}>
              <MatchBox m={views.get(m.id)!} />
              {w || l ? (
                <p className="rs-route">
                  {w ? <span>勝者 → {w}</span> : null}
                  {l ? <span>敗者 → {l}</span> : <span>{r.side === 'lower' ? '敗者は敗退' : ''}</span>}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>,
    ]),
  );
  const titles = Object.fromEntries(rounds.map((r) => [r.key, r.label]));
  return (
    <div className="bk">
      <div className="bk-desk" aria-label="トーナメント表">
        <div className="bk-canvas" style={{ width: L.width, height: L.height }}>
          <svg className="bk-lines" width={L.width} height={L.height} viewBox={`0 0 ${L.width} ${L.height}`} aria-hidden="true">
            {L.lines.map((ln) => (
              <path key={`${ln.from}-${ln.to}`} d={ln.d} className={`bk-ln bk-ln--${ln.state}`} />
            ))}
          </svg>
          {L.headers.map((h) => (
            <span key={`${h.side}-${h.x}`} className={`bk-h bk-h--${h.side}`} style={{ left: h.x, top: h.y, width: o.w }}>
              {h.label}
            </span>
          ))}
          {L.boxes.map((b) => (
            <MatchBox key={b.id} m={views.get(b.id)!} style={{ position: 'absolute', left: b.x, top: b.y, width: o.w, height: o.h }} />
          ))}
        </div>
      </div>
      <div className="bk-mob">
        <RoundSwitcher groups={groups} panels={panels} initial={init} titles={titles} />
      </div>
    </div>
  );
}
