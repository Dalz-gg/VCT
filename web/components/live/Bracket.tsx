// Bracket view: the whole triple / double / single elimination bracket (upper, middle, lower, grand final, connector lines) on
// every screen size, server-rendered. On narrow screens only the bracket container scrolls sideways
// (BracketScroller: scroll-snap per round, 「← 横にスクロール →」 hint, the live / next match brought into view).
import type { SiteData } from '@/lib/data/site';
import { focusMatchId, layoutBracket } from '@/lib/live/bracket';
import { SIDE_JP, type Match, type Tournament } from '@/lib/live/types';
import { matchView } from '@/lib/live/view';
import { MatchBox } from './bits';
import { BracketScroller } from './BracketScroller';

const SIDE_EN = { upper: 'Upper', middle: 'Middle', lower: 'Lower', final: 'Final' } as const;

export function Bracket({ matches, site, tournaments, label = 'トーナメント表' }: { matches: Match[]; site: SiteData; tournaments: Tournament[]; label?: string }) {
  if (!matches.length) return null;
  const views = new Map(matches.map((m) => [m.id, matchView(site, m, tournaments)]));
  const L = layoutBracket(matches);
  const o = L.opts;
  const focus = focusMatchId(matches);
  const cols = [...new Set(L.boxes.map((b) => b.x))].sort((a, b) => a - b);
  return (
    <BracketScroller label={label}>
      <div className="bk-canvas" style={{ width: L.width, height: L.height }}>
        {cols.map((x) => (
          <span key={x} className="bk-snap" style={{ left: x }} aria-hidden="true" />
        ))}
        <svg className="bk-lines" width={L.width} height={L.height} viewBox={`0 0 ${L.width} ${L.height}`} aria-hidden="true">
          {L.lines.map((ln) => (
            <path key={`${ln.from}-${ln.to}`} d={ln.d} className={`bk-ln bk-ln--${ln.state}`} />
          ))}
        </svg>
        {L.sections.length > 1
          ? L.sections.map((s) => (
              <div key={s.side} className="bk-sec" style={{ top: s.y, width: L.width, height: o.sideH }}>
                <span className={`bk-side bk-side--${s.side}`}>
                  <b className="en">{SIDE_EN[s.side]}</b>
                  {SIDE_JP[s.side]}
                </span>
              </div>
            ))
          : null}
        {L.headers.map((h) => (
          <span key={`${h.side}-${h.x}`} className={`bk-h bk-h--${h.side}`} style={{ left: h.x, top: h.y, width: o.w }}>
            {h.label}
          </span>
        ))}
        {L.boxes.map((b) => (
          <MatchBox
            key={b.id}
            m={views.get(b.id)!}
            focus={b.id === focus}
            style={{ position: 'absolute', left: b.x, top: b.y, width: o.w, height: o.h }}
          />
        ))}
      </div>
    </BracketScroller>
  );
}
