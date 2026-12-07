// NOW LIVE card: which match (tournament · stage / round), teams, the current map with its round score (the big
// number), the series score next to it, the map list with scores, stream player (tabs if several).
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { currentMap, matchWhere, type MatchView, type TeamView } from '@/lib/live/view';
import { mapWinner } from '@/lib/live/bracket';
import { StatusPill, TeamMark } from './bits';
import { StreamPlayer } from './StreamPlayer';

function Side({ t, lead, side }: { t: TeamView; lead: boolean; side: 1 | 2 }) {
  const inner = (
    <>
      <TeamMark t={t} size="lg" />
      <span className="lc-name">{t.name}</span>
    </>
  );
  const style = { ['--tc' as string]: t.tc, ['--tca' as string]: t.tca } as CSSProperties;
  const cls = `lc-team lc-team--${side}${lead ? ' is-lead' : ''}`;
  return t.href ? (
    <Link className={cls} href={t.href} style={style}>{inner}</Link>
  ) : (
    <span className={cls} style={style}>{inner}</span>
  );
}

export function LiveCard({ m, autoload = false, stream = true }: { m: MatchView; autoload?: boolean; stream?: boolean }) {
  const cur = currentMap(m.maps);
  const s1 = m.s1 ?? 0;
  const s2 = m.s2 ?? 0;
  const where = matchWhere(m);
  const r1 = cur?.score1 ?? 0;
  const r2 = cur?.score2 ?? 0;
  const curLive = cur?.status === 'live';
  return (
    <article className={`lc${stream ? '' : ' lc--compact'}`} aria-label={`配信中：${where.event} ${where.round} ${m.t1.name} 対 ${m.t2.name}`}>
      <div className="lc-info">
        <div className="lc-head">
          <StatusPill status="live" />
          <p className="lc-where">
            {where.event ? <span className="lc-event">{where.event}</span> : null}
            {where.round ? <b className="lc-round">{where.round}</b> : null}
            {m.bo ? <span className="lc-bo">BO{m.bo}</span> : null}
          </p>
        </div>
        <div className="lc-score">
          <Side t={m.t1} lead={s1 > s2 || (s1 === s2 && r1 > r2)} side={1} />
          <div className="lc-mid">
            {cur ? (
              <>
                <p className={`lc-cur-map${curLive ? ' is-live' : ''}`}>
                  <span className="lc-map-n">MAP {cur.map_order}</span>
                  <span className="lc-map-name">{cur.map_name || 'マップ未定'}</span>
                </p>
                <p className="lc-rounds" aria-label={`${cur.map_name || `マップ${cur.map_order}`} ラウンド ${r1} 対 ${r2}`}>
                  <b className={r1 > r2 ? 'is-up' : undefined}>{r1}</b>
                  <span aria-hidden="true">–</span>
                  <b className={r2 > r1 ? 'is-up' : undefined}>{r2}</b>
                </p>
              </>
            ) : (
              <p className="lc-cur-map">マップ情報は準備中</p>
            )}
            <p className="lc-series" aria-label={`シリーズ ${s1} 対 ${s2}`}>
              <span className="lc-series-k">シリーズ</span>
              <b>{s1}</b>
              <span aria-hidden="true">-</span>
              <b>{s2}</b>
            </p>
          </div>
          <Side t={m.t2} lead={s2 > s1 || (s1 === s2 && r2 > r1)} side={2} />
        </div>
        {m.maps.length ? (
          <ol className="lc-maps" aria-label="マップごとのスコア">
            {m.maps.map((x) => {
              const w = mapWinner(x);
              return (
                <li key={x.id} className={`lc-mp lc-mp--${x.status}`}>
                  <span className="lc-mp-n">{x.map_order}</span>
                  <span className="lc-mp-name">{x.map_name || '未定'}</span>
                  <span className="lc-mp-s">
                    {x.score1 == null ? (x.status === 'upcoming' ? '—' : '0-0') : (
                      <>
                        <b className={w === 1 ? 'w' : undefined}>{x.score1}</b>-<b className={w === 2 ? 'w' : undefined}>{x.score2}</b>
                      </>
                    )}
                  </span>
                  {x.status === 'live' ? <i className="lc-mp-live" aria-label="プレイ中" /> : null}
                </li>
              );
            })}
          </ol>
        ) : null}
        <Link className="link-arrow lc-more" href={m.href}>
          試合ページ・スタッツ <span className="arrow" aria-hidden="true">→</span>
        </Link>
      </div>
      {stream ? (
        <div className="lc-stream">
          {m.streams.length ? <StreamPlayer streams={m.streams} autoload={autoload} title={`${m.t1.name} 対 ${m.t2.name}`} /> : <p className="live-empty">配信URLは準備中です</p>}
        </div>
      ) : null}
    </article>
  );
}
