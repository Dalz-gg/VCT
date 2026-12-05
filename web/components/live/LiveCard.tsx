// NOW LIVE card: teams, series score, current map + map score, map list, stream player (tabs if several).
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { currentMap, type MatchView, type TeamView } from '@/lib/live/view';
import { mapWinner } from '@/lib/live/bracket';
import { StatusPill, TeamMark } from './bits';
import { StreamPlayer } from './StreamPlayer';

function Side({ t, win }: { t: TeamView; win: boolean }) {
  const inner = (
    <>
      <TeamMark t={t} size="lg" />
      <span className="lc-name">{t.name}</span>
    </>
  );
  const style = { ['--tc' as string]: t.tc, ['--tca' as string]: t.tca } as CSSProperties;
  return t.href ? (
    <Link className={`lc-team${win ? ' is-lead' : ''}`} href={t.href} style={style}>{inner}</Link>
  ) : (
    <span className={`lc-team${win ? ' is-lead' : ''}`} style={style}>{inner}</span>
  );
}

export function LiveCard({ m, autoload = false }: { m: MatchView; autoload?: boolean }) {
  const cur = currentMap(m.maps);
  const s1 = m.s1 ?? 0;
  const s2 = m.s2 ?? 0;
  const meta = [m.tournament?.name, m.round, m.bo ? `BO${m.bo}` : ''].filter(Boolean).join(' · ');
  return (
    <article className="lc" aria-label={`配信中：${m.t1.name} 対 ${m.t2.name}`}>
      <div className="lc-info">
        <p className="lc-head">
          <StatusPill status="live" />
          <span>{meta}</span>
        </p>
        <div className="lc-score">
          <Side t={m.t1} win={s1 > s2} />
          <p className="lc-series" aria-label={`マップ ${s1} 対 ${s2}`}>
            <b>{s1}</b>
            <span aria-hidden="true">:</span>
            <b>{s2}</b>
          </p>
          <Side t={m.t2} win={s2 > s1} />
        </div>
        {cur ? (
          <p className={`lc-map${cur.status === 'live' ? ' is-live' : ''}`}>
            <span className="lc-map-n">MAP {cur.map_order}</span>
            <span className="lc-map-name">{cur.map_name || 'マップ未定'}</span>
            <b className="lc-map-score">
              {cur.score1 ?? 0}<span aria-hidden="true"> - </span><span className="sr-only">対</span>{cur.score2 ?? 0}
            </b>
          </p>
        ) : (
          <p className="lc-map">マップ情報は準備中です</p>
        )}
        {m.maps.length ? (
          <ol className="lc-maps" aria-label="マップ">
            {m.maps.map((x) => {
              const w = mapWinner(x);
              return (
                <li key={x.id} className={`lc-mp lc-mp--${x.status}`}>
                  <span className="lc-mp-n">{x.map_order}</span>
                  <span className="lc-mp-name">{x.map_name || '—'}</span>
                  <span className="lc-mp-s">
                    {x.score1 == null ? '—' : (
                      <>
                        <b className={w === 1 ? 'w' : undefined}>{x.score1}</b>-<b className={w === 2 ? 'w' : undefined}>{x.score2}</b>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : null}
        <Link className="link-arrow lc-more" href={m.href}>
          試合ページ・スタッツ <span className="arrow" aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="lc-stream">
        {m.streams.length ? <StreamPlayer streams={m.streams} autoload={autoload} title={`${m.t1.name} 対 ${m.t2.name}`} /> : <p className="live-empty">配信URLは準備中です</p>}
      </div>
    </article>
  );
}
