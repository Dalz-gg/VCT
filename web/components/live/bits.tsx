// Small LIVE building blocks without hooks (usable from server and client components).
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { hm, shortWhen } from '@/lib/live/time';
import { currentMap, type MatchView, type TeamView } from '@/lib/live/view';
import { Countdown } from './Countdown';

const tvars = (t: TeamView): CSSProperties => ({ ['--tc' as string]: t.tc, ['--tca' as string]: t.tca });

/** Team logo as-is (transparent PNG / SVG, fixed size, no box behind it), else the short name as plain text. */
export function TeamMark({ t, size = 'sm' }: { t: TeamView; size?: 'xs' | 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`tm tm--${size}${t.tbd ? ' tm--tbd' : ''}`} style={tvars(t)} aria-hidden="true">
      {t.logo ? <img src={t.logo} alt="" loading="lazy" /> : <span className="tm-txt">{t.tbd ? '?' : t.short}</span>}
    </span>
  );
}

/** LIVE (red dot) / 終了 / 予定 */
export function StatusPill({ status, late = false }: { status: MatchView['status']; late?: boolean }) {
  if (status === 'live') return <span className="pill pill--live"><i aria-hidden="true" />LIVE</span>;
  if (status === 'finished') return <span className="pill pill--done">終了</span>;
  return <span className="pill">{late ? '結果待ち' : '予定'}</span>;
}

/** Started more than an hour ago but still "upcoming" (result not entered yet). */
export const isLate = (m: Pick<MatchView, 'status' | 'start' | 'tbd'>, now: number) =>
  m.status === 'upcoming' && !!m.start && !m.tbd && Date.parse(m.start) < now - 3600e3;

/** Bracket box: header (time / status) + 2 team rows. A link to the match page. */
/** 「MAP 2 Abyss 7-9」 for a live match (the map being played, else the last scored one). */
export function liveMapLine(m: Pick<MatchView, 'maps'>): string {
  const c = currentMap(m.maps);
  if (!c) return '';
  return `MAP ${c.map_order}${c.map_name ? ` ${c.map_name}` : ''} ${c.score1 ?? 0}-${c.score2 ?? 0}`;
}

export function MatchBox({ m, style, focus = false }: { m: MatchView; style?: CSSProperties; focus?: boolean }) {
  const row = (t: TeamView, s: number | null, side: 1 | 2) => (
    <span className={`bx-team${m.winner === side ? ' is-win' : m.winner ? ' is-lose' : ''}`}>
      <TeamMark t={t} size="xs" />
      <span className={`bx-name${t.tbd ? ' is-tbd' : ''}`}>{t.name}</span>
      <b className="bx-score">{m.status === 'upcoming' ? '' : s ?? '–'}</b>
    </span>
  );
  return (
    <Link
      className={`bx bx--${m.status}`}
      href={m.href}
      style={style}
      data-focus={focus ? '' : undefined}
      aria-label={`${m.round} ${m.t1.name} 対 ${m.t2.name}${m.status === 'finished' ? ` ${m.s1}-${m.s2}` : m.status === 'live' ? ` 配信中 ${m.s1 ?? 0}-${m.s2 ?? 0} ${liveMapLine(m)}` : ''}`}
    >
      <span className="bx-head">
        <span className="bx-when">
          {m.status === 'live' && liveMapLine(m) ? <b className="bx-map">{liveMapLine(m)}</b> : <>{m.number ? `M${m.number} · ` : ''}{shortWhen(m.start, m.tbd)}</>}
        </span>
        {m.status === 'live' ? <StatusPill status="live" /> : <span className="arrow" aria-hidden="true">→</span>}
      </span>
      {row(m.t1, m.s1, 1)}
      {row(m.t2, m.s2, 2)}
    </Link>
  );
}

/** Schedule / result row: time | two team lines (score on the right) + meta | →. The row links to the match page;
 *  the stream / VOD button is a separate link (only for live, soon-starting or finished matches). */
export function MatchRow({ m, showTournament = true, showDate = false, now }: { m: MatchView; showTournament?: boolean; showDate?: boolean; now: number }) {
  const done = m.status === 'finished';
  const late = isLate(m, now);
  const soon = m.status === 'upcoming' && !!m.start && Date.parse(m.start) - now < 24 * 3600e3;
  const stream = m.status === 'live' || (soon && !late) ? m.streams[0] : done ? m.vods[0] : undefined;
  const meta: ReactNode[] = [];
  if (showTournament && m.tournament) meta.push(m.tournament.name);
  if (m.round) meta.push(m.round);
  if (m.bo) meta.push(`BO${m.bo}`);
  const mapNow = m.status === 'live' ? liveMapLine(m) : '';
  const scored = done || m.status === 'live';
  const line = (t: TeamView, s: number | null, side: 1 | 2) => (
    <span className={`mrow-line${m.winner === side ? ' is-win' : m.winner ? ' is-lose' : ''}`}>
      <TeamMark t={t} size="xs" />
      <span className={`mrow-n${t.tbd ? ' is-tbd' : ''}`}>{t.name}</span>
      {scored ? <b className="mrow-s">{s ?? 0}</b> : null}
    </span>
  );
  const day = shortWhen(m.start, true).split(' ')[0];
  return (
    <li className={`mrow mrow--${m.status}`}>
      <Link className="mrow-main" href={m.href} aria-label={`${m.t1.name} 対 ${m.t2.name}${scored ? ` ${m.s1 ?? 0}-${m.s2 ?? 0}` : ''}`}>
        <span className="mrow-time">
          {m.status === 'live' ? (
            <StatusPill status="live" />
          ) : (
            <>
              {showDate || m.tbd ? <span className="mrow-date">{day}</span> : null}
              {m.tbd ? null : <span>{hm(m.start) || '—'}</span>}
            </>
          )}
        </span>
        <span className="mrow-body">
          {line(m.t1, m.s1, 1)}
          {line(m.t2, m.s2, 2)}
          {mapNow ? <span className="mrow-map">{mapNow}</span> : null}
          <span className="mrow-meta">
            {meta.join(' · ')}
            {m.status === 'upcoming' && !late && !m.tbd && m.start ? <Countdown iso={m.start} prefix=" · " /> : null}
            {late ? ' · 結果待ち' : null}
          </span>
        </span>
        <span className="arrow mrow-go" aria-hidden="true">→</span>
      </Link>
      {stream ? (
        <a className="mrow-stream" href={stream.url} target="_blank" rel="noopener" aria-label={`${done ? 'アーカイブ' : '配信'}：${stream.label}(新しいタブ)`}>
          <span>{done ? 'VOD' : '配信'}</span>
          <span aria-hidden="true">↗</span>
        </a>
      ) : null}
    </li>
  );
}

/** Day heading + rows. */
export function DayGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="day">
      <h3 className="day-h">{label}</h3>
      <ul className="mrows">{children}</ul>
    </div>
  );
}

/** Empty state (flat, not clickable). */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="live-empty">{children}</p>;
}
