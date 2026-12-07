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
import { StatusPill, TeamMark, isLate } from './bits';

const PF: Record<string, string> = { twitch: 'Twitch', youtube: 'YouTube', other: '配信' };

export function PlatformIcon({ p }: { p: string }) {
  if (p === 'twitch')
    return (
      <svg viewBox="0 0 24 24" width={16} height={16} aria-hidden="true">
        <path fill="currentColor" d="M4.3 2 3 5.4v13.8h4.7V22h2.6l2.8-2.8h3.8l5.1-5.1V2zm15.2 11.2-2.9 2.9H12l-2.8 2.8v-2.8H5.4V3.9h14.1zM16.6 7v5.2h-1.9V7zm-5.1 0v5.2H9.6V7z" />
      </svg>
    );
  if (p === 'youtube')
    return (
      <svg viewBox="0 0 24 24" width={16} height={16} aria-hidden="true">
        <path fill="currentColor" d="M22.5 7.2a2.8 2.8 0 0 0-2-2C18.8 4.7 12 4.7 12 4.7s-6.8 0-8.5.5a2.8 2.8 0 0 0-2 2C1 8.9 1 12 1 12s0 3.1.5 4.8a2.8 2.8 0 0 0 2 2c1.7.5 8.5.5 8.5.5s6.8 0 8.5-.5a2.8 2.8 0 0 0 2-2c.5-1.7.5-4.8.5-4.8s0-3.1-.5-4.8zM9.8 15.1V8.9l5.7 3.1z" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" width={16} height={16} aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth="2" d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />
    </svg>
  );
}

/** Small square stream / VOD links (icon + platform). */
export function StreamLinks({ list, vod = false, max = 2 }: { list: StreamInfo[]; vod?: boolean; max?: number }) {
  if (!list.length) return null;
  const seen = new Set<string>();
  const uniq = list.filter((s) => (seen.has(s.platform) ? false : (seen.add(s.platform), true))).slice(0, max);
  return (
    <span className="mc-streams">
      {uniq.map((s) => (
        <a key={s.url} className={`mc-st mc-st--${s.platform}`} href={s.url} target="_blank" rel="noopener" aria-label={`${vod ? 'アーカイブ' : '配信'}：${s.label}(新しいタブ)`}>
          <PlatformIcon p={s.platform} />
          <span>{vod ? 'VOD' : PF[s.platform] || '配信'}</span>
        </a>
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
        {done ? <StreamLinks list={m.vods} vod max={1} /> : <StreamLinks list={m.streams} />}
        <span className="mc-go arrow" aria-hidden="true">→</span>
      </footer>
      <Link className="mc-link" href={m.href} aria-label={`${label} の試合ページ`} />
    </article>
  );
}
