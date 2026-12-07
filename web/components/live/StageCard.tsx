// The big card at the top of /live: NOW LIVE (current map + round score, series, maps, stream) or NEXT MATCH
// (JST start, flip countdown, streams). Background = the two teams' hero images split diagonally (darkened, slow
// pan), else their team colours. Teams link to their pages; 「試合ページ →」 is the main action.
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { mapWinner } from '@/lib/live/bracket';
import { dayLabel, hm } from '@/lib/live/time';
import { currentMap, type MatchView, type TeamView } from '@/lib/live/view';
import { FlipCountdown } from './FlipCountdown';
import { StreamLinks } from './MatchCard';
import { StatusPill, TeamMark } from './bits';
import { StreamPlayer } from './StreamPlayer';

const tv = (t: TeamView): CSSProperties => ({ ['--tc' as string]: t.tc, ['--tca' as string]: t.tca });

/** Split background (also used by the match page header). */
export function StageBg({ t1, t2 }: { t1: TeamView; t2: TeamView }) {
  const side = (t: TeamView, n: 1 | 2) => (
    <div className={`stg-bg-side stg-bg-side--${n}${t.hero ? ' has-img' : ''}`} style={tv(t)}>
      {t.hero ? <img src={t.hero} alt="" loading="eager" decoding="async" /> : null}
    </div>
  );
  return (
    <div className="stg-bg" aria-hidden="true">
      {side(t1, 1)}
      {side(t2, 2)}
      <div className="stg-bg-shade" />
    </div>
  );
}

function Team({ t, side, lead }: { t: TeamView; side: 1 | 2; lead?: boolean }) {
  const inner = (
    <>
      <TeamMark t={t} size="lg" />
      <span className="stg-name">{t.name}</span>
    </>
  );
  const cls = `stg-team stg-team--${side}${lead ? ' is-lead' : ''}${t.href ? ' is-link' : ''}`;
  return t.href ? (
    <Link className={cls} href={t.href} style={tv(t)} aria-label={`${t.name} のチームページ`}>{inner}</Link>
  ) : (
    <span className={cls} style={tv(t)}>{inner}</span>
  );
}

function Where({ m, live }: { m: MatchView; live: boolean }) {
  return (
    <p className="stg-k">
      {live ? <StatusPill status="live" /> : <span className="stg-kicker en">Next Match</span>}
      <span className="stg-where">
        {[m.tournament?.name, m.stage].filter(Boolean).join(' ')}
        {m.round ? <b>{m.round}</b> : null}
        {m.bo ? <span className="stg-bo">BO{m.bo}</span> : null}
      </span>
    </p>
  );
}

export function LiveStage({ m, autoload = true, bracketHref }: { m: MatchView; autoload?: boolean; bracketHref?: string | null }) {
  const cur = currentMap(m.maps);
  const s1 = m.s1 ?? 0;
  const s2 = m.s2 ?? 0;
  const r1 = cur?.score1 ?? 0;
  const r2 = cur?.score2 ?? 0;
  return (
    <article className="stg stg--live" aria-label={`配信中：${m.t1.name} 対 ${m.t2.name}`}>
      <div className="stg-main">
        <StageBg t1={m.t1} t2={m.t2} />
        <div className="stg-body">
          <Where m={m} live />
          <div className="stg-board">
            <Team t={m.t1} side={1} lead={s1 > s2 || (s1 === s2 && r1 > r2)} />
            <div className="stg-mid">
              {cur ? (
                <>
                  <p className="stg-map"><span>MAP {cur.map_order}</span>{cur.map_name || 'マップ未定'}</p>
                  <p className="stg-rounds" aria-label={`ラウンド ${r1} 対 ${r2}`}>
                    <b className={r1 > r2 ? 'is-up' : undefined}>{r1}</b>
                    <i aria-hidden="true">:</i>
                    <b className={r2 > r1 ? 'is-up' : undefined}>{r2}</b>
                  </p>
                </>
              ) : (
                <p className="stg-map">マップ情報は準備中</p>
              )}
              <p className="stg-series" aria-label={`シリーズ ${s1} 対 ${s2}`}>
                <span>シリーズ</span>
                <b>{s1}</b>-<b>{s2}</b>
              </p>
            </div>
            <Team t={m.t2} side={2} lead={s2 > s1 || (s1 === s2 && r2 > r1)} />
          </div>
          {m.maps.length ? (
            <ol className="stg-maps" aria-label="マップごとのスコア">
              {m.maps.map((x) => {
                const w = mapWinner(x);
                return (
                  <li key={x.id} className={`stg-mp stg-mp--${x.status}`}>
                    <span className="stg-mp-n">{x.map_order}</span>
                    <span className="stg-mp-name">{x.map_name || '未定'}</span>
                    <span className="stg-mp-s">
                      {x.score1 == null ? '—' : <><b className={w === 1 ? 'w' : undefined}>{x.score1}</b>-<b className={w === 2 ? 'w' : undefined}>{x.score2}</b></>}
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : null}
          <div className="stg-actions">
            <Link className="btn btn--sm btn--solid" href={m.href}>試合ページ <span className="arrow" aria-hidden="true">→</span></Link>
            {bracketHref ? <Link className="link-arrow" href={bracketHref}>トーナメント表で見る <span className="arrow" aria-hidden="true">→</span></Link> : null}
          </div>
        </div>
      </div>
      <div className="stg-stream">
        {m.streams.length ? (
          <StreamPlayer streams={m.streams} autoload={autoload} title={`${m.t1.name} 対 ${m.t2.name}`} />
        ) : (
          <p className="stg-nostream">配信URLは準備中です</p>
        )}
      </div>
    </article>
  );
}

export function NextStage({ m, now, bracketHref }: { m: MatchView; now: number; bracketHref?: string | null }) {
  return (
    <article className="stg stg--next" aria-label={`次の試合：${m.t1.name} 対 ${m.t2.name}`}>
      <div className="stg-main">
        <StageBg t1={m.t1} t2={m.t2} />
        <div className="stg-body">
          <Where m={m} live={false} />
          <div className="stg-board">
            <Team t={m.t1} side={1} />
            <div className="stg-mid">
              <p className="stg-date">{m.start ? dayLabel(m.start) : '日程未定'}</p>
              <p className="stg-time">{m.start && !m.tbd ? hm(m.start) : '時間未定'}</p>
              {m.start && !m.tbd ? <p className="stg-jst">日本時間</p> : null}
            </div>
            <Team t={m.t2} side={2} />
          </div>
          {m.start && !m.tbd ? <FlipCountdown iso={m.start} now={now} /> : null}
          <div className="stg-actions">
            <Link className="btn btn--sm btn--solid" href={m.href}>試合ページ <span className="arrow" aria-hidden="true">→</span></Link>
            <StreamLinks list={m.streams} href={m.href} />
            {bracketHref ? <Link className="link-arrow" href={bracketHref}>トーナメント表で見る <span className="arrow" aria-hidden="true">→</span></Link> : null}
          </div>
        </div>
      </div>
    </article>
  );
}
