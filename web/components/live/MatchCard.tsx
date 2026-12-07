// Dark match card for the schedule / results grids, the hub's 「この後の試合」 row and the tournament tabs.
// Always dark (logos are mostly white on transparent), whatever the section tone. The whole card links to the match
// page (stretched link); the stream / VOD buttons are separate links on top of it.
// upcoming: big JST time, countdown, two team rows, stage line, stream icons
// live:     red frame, LIVE, current map + round score, series score
// finished: winner bold with an accent bar + score in red, loser dimmed, map score pills, VOD button
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { mapWinner } from '@/lib/live/bracket';
import type { StreamInfo } from '@/lib/live/streams';
import { dayLabel, hm } from '@/lib/live/time';
import { currentMap, type MatchView, type TeamView } from '@/lib/live/view';
import { Countdown } from './Countdown';
import { PlatformIcon } from './PlatformIcon';
import { StatusPill, TeamMark, isLate } from './bits';

const PF: Record<string, string> = { twitch: 'Twitch', youtube: 'YouTube', other: '配信' };

export { PlatformIcon };

/** Small square stream / VOD links (icon + platform). */
/** Stream / VOD buttons: they open the match page's embedded player (#watch), never the external site. */
export function StreamLinks({ list, href, vod = false, max = 2 }: { list: StreamInfo[]; href: string; vod?: boolean; max?: number }) {
  if (!list.length) return null;
  const seen = new Set<string>();
  const uniq = list.filter((s) => (seen.has(s.platform) ? false : (seen.add(s.platform), true))).slice(0, max);
  return (
    <span className="mc-streams">
      {uniq.map((s) => (
        <Link key={s.url} className={`mc-st mc-st--${s.platform}`} href={`${href}#watch`} aria-label={`${vod ? 'アーカイブ' : '配信'}をこのサイトで見る：${s.label}`}>
          <PlatformIcon p={s.platform} />
          <span>{vod ? 'VOD' : PF[s.platform] || '配信'}</span>
        </Link>
      ))}
    </span>
  );
}

const tv = (t: TeamView): CSSProperties => ({ ['--tc' as string]: t.tc, ['--tca' as string]: t.tca });

export function MatchCard({ m, now, showDate = false, showTournament = true, d = 0, cls = '' }: {
  m: MatchView;
  now: number;
  /** date above the time (results / mixed lists) */
  showDate?: boolean;
  showTournament?: boolean;
  /** stagger index */
  d?: number;
  cls?: string;
}) {
  const done = m.status === 'finished';
  const live = m.status === 'live';
  const late = isLate(m, now);
  const cur = live ? currentMap(m.maps) : null;
  const where = [showTournament ? m.tournament?.name : '', m.stage].filter(Boolean).join(' ');
  const row = (t: TeamView, s: number | null, side: 1 | 2) => {
    const state = m.winner === side ? ' is-win' : m.winner ? ' is-lose' : '';
    return (
      <span className={`mc-team${state}`} style={tv(t)}>
        <TeamMark t={t} size="md" />
        <span className={`mc-name${t.tbd ? ' is-tbd' : ''}`}>{t.name}</span>
        {done || live ? <b className="mc-s">{s ?? 0}</b> : null}
      </span>
    );
  };
  const label = `${m.t1.name} 対 ${m.t2.name}${done || live ? ` ${m.s1 ?? 0}-${m.s2 ?? 0}` : ''}${m.round ? `(${m.round})` : ''}`;
  return (
    <article className={`mc mc--${m.status}${late ? ' is-late' : ''}${cls ? ` ${cls}` : ''}`} data-t={m.tournament?.slug || 'none'} style={{ ['--d' as string]: d }}>
      <header className="mc-top">
        {live ? (
          <StatusPill status="live" />
        ) : (
          <span className="mc-when">
            {showDate || !m.start ? <span className="mc-day">{m.start ? dayLabel(m.start) : '日程未定'}</span> : null}
            {m.tbd || !m.start ? (m.start ? <span className="mc-tbd">時間未定</span> : null) : <span className="mc-time">{hm(m.start)}</span>}
          </span>
        )}
        <span className="mc-meta">
          {done ? <span className="mc-done">終了</span> : null}
          {late ? <span className="mc-done">結果待ち</span> : null}
          {m.status === 'upcoming' && !late && !m.tbd && m.start ? <Countdown iso={m.start} /> : null}
          {m.bo ? <span className="mc-bo">BO{m.bo}</span> : null}
        </span>
      </header>
      {cur ? (
        <p className="mc-cur">
          <span>MAP {cur.map_order}{cur.map_name ? ` ${cur.map_name}` : ''}</span>
          <b>{cur.score1 ?? 0}<i aria-hidden="true">–</i>{cur.score2 ?? 0}</b>
        </p>
      ) : null}
      <div className="mc-teams">
        {row(m.t1, m.s1, 1)}
        {row(m.t2, m.s2, 2)}
      </div>
      {done && m.maps.some((x) => x.score1 != null) ? (
        <ol className="mc-maps" aria-label="マップのスコア">
          {m.maps.filter((x) => x.score1 != null || x.score2 != null).map((x) => {
            const w = mapWinner(x);
            return (
              <li key={x.id} className={w ? `w${w}` : undefined}>
                <span className="mc-mn">{x.map_name || `Map ${x.map_order}`}</span>
                <span className="mc-ms"><b className={w === 1 ? 'w' : undefined}>{x.score1 ?? '–'}</b>-<b className={w === 2 ? 'w' : undefined}>{x.score2 ?? '–'}</b></span>
              </li>
            );
          })}
        </ol>
      ) : null}
      <footer className="mc-foot">
        <span className="mc-where">
          {where ? <span className="mc-ev">{where}</span> : null}
          {m.round ? <span className="mc-round">{m.round}</span> : null}
        </span>
        {done ? <StreamLinks list={m.vods} href={m.href} vod max={1} /> : <StreamLinks list={m.streams} href={m.href} />}
        <span className="mc-go arrow" aria-hidden="true">→</span>
      </footer>
      <Link className="mc-link" href={m.href} aria-label={`${label} の試合ページ`} />
    </article>
  );
}
