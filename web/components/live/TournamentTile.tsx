// Tournament link card (hub 「大会・トーナメント表」, /live/tournaments): status, dates, progress, the next match, and a
// tiny drawing of the bracket (finished = filled, live = red, still to play = outline). Links to /live/<slug>.
import Link from 'next/link';
import { bracketStage, layoutBracket, seriesWinner } from '@/lib/live/bracket';
import type { TournamentSummary } from '@/lib/live/group';
import { dateRange, shortWhen } from '@/lib/live/time';
import type { Match, Tournament } from '@/lib/live/types';
import { tournamentName } from '@/lib/live/view';
import { tournamentArt } from '@/lib/live/art';
import { Go } from '../ui/primitives';

const ST: Record<Tournament['status'], string> = { upcoming: '開催前', live: '開催中', finished: '終了' };

export function MiniBracket({ matches }: { matches: Match[] }) {
  if (!matches.length) return null;
  const L = layoutBracket(matches, { w: 56, h: 20, colGap: 16, rowGap: 6, sectionGap: 14, headerH: 0, sideH: 0 });
  if (!L.width) return null;
  const st = new Map(matches.map((m) => [m.id, m]));
  return (
    <svg className="mb" viewBox={`-2 -2 ${L.width + 4} ${L.height + 4}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {L.lines.map((ln) => <path key={`${ln.from}-${ln.to}`} d={ln.d} className={`mb-ln mb-ln--${ln.state}`} />)}
      {L.boxes.map((b) => {
        const m = st.get(b.id)!;
        const w = seriesWinner(m);
        return (
          <g key={b.id} className={`mb-bx mb-bx--${m.status}`}>
            <rect x={b.x} y={b.y} width={L.opts.w} height={L.opts.h} />
            {m.status !== 'upcoming' ? (
              <>
                <rect className={`mb-half${w === 1 ? ' is-w' : ''}`} x={b.x} y={b.y} width={L.opts.w} height={L.opts.h / 2} />
                <rect className={`mb-half${w === 2 ? ' is-w' : ''}`} x={b.x} y={b.y + L.opts.h / 2} width={L.opts.w} height={L.opts.h / 2} />
              </>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

export function TournamentTile({ t, matches, sum, d = 0, big = false }: { t: Tournament; matches: Match[]; sum: TournamentSummary; d?: number; big?: boolean }) {
  const stage = bracketStage(t, matches);
  const name = tournamentName(t);
  const logo = tournamentArt(t.slug);
  const progress = sum.total ? Math.round((sum.finished / sum.total) * 100) : 0;
  return (
    <Link className={`card tt tt--${t.status}${big ? ' tt--big' : ''} rv`} href={`/live/${t.slug}`} style={{ ['--d' as string]: d }}>
      <span className="tt-top">
        <span className={`pill${t.status === 'live' ? ' pill--on' : t.status === 'finished' ? ' pill--done' : ''}`}>
          {sum.live ? <i className="tt-dot" aria-hidden="true" /> : null}
          {sum.live ? `${sum.live}試合 配信中` : ST[t.status]}
        </span>
        <span className="tt-dates">{dateRange(t.start_date, t.end_date)}</span>
      </span>
      {logo ? <img className="tt-logo" src={logo} alt="" width={600} height={571} loading="lazy" /> : null}
      <span className="tt-name">{name}</span>
      {t.name_ja && t.name_ja !== t.name ? <span className="tt-en">{t.name}</span> : null}
      {stage ? (
        <span className="tt-mb">
          <MiniBracket matches={stage.matches} />
        </span>
      ) : t.summary ? (
        <span className="tt-sum">{t.summary}</span>
      ) : null}
      {sum.total ? (
        <span className="tt-prog" aria-label={`${sum.total}試合中 ${sum.finished}試合終了`}>
          <span className="tt-bar"><i style={{ width: `${progress}%` }} /></span>
          <span className="tt-prog-t">{sum.finished}/{sum.total} 試合</span>
        </span>
      ) : null}
      <span className="tt-next">
        {sum.next ? <>次の試合 <b>{shortWhen(sum.next.start_time, sum.next.time_tbd)}</b> {sum.next.round_label || ''}</> : t.status === 'finished' ? '全試合終了' : t.location || '試合は準備中'}
      </span>
      <span className="tt-cta">トーナメント表・大会情報</span>
      <Go />
    </Link>
  );
}
