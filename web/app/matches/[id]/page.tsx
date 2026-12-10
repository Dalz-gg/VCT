// /matches/[id] — scoreboard (teams, series score, status, JST start), streams / VODs, per-map cards,
// per-map player stats (sortable, team colours) or 「データ準備中」, where the winner / loser goes next.
// ISR (30 s) + revalidatePath on admin saves; refreshes itself (Realtime + every 60 s) while live or about to start.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { CSSProperties } from 'react';
import { SiteShell } from '@/components/layout/SiteShell';
import { Empty, StatusPill, TeamMark, isLate } from '@/components/live/bits';
import { LiveRefresher } from '@/components/live/LiveRefresher';
import { MatchResult, type ResultArt } from '@/components/live/MatchResult';
import { MatchStats, type StatMap, type StatTeam, type StatViewRow } from '@/components/live/MatchStats';
import { StageBg } from '@/components/live/StageCard';
import { BackBtn } from '@/components/live/BackToLive';
import { StreamPlayer } from '@/components/live/StreamPlayer';
import { Go, SoonPanel } from '@/components/ui/primitives';
import { SecHead, Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { mapWinner } from '@/lib/live/bracket';
import { getMatchPage } from '@/lib/live/data';
import { agentArt, countryOf, mapArt } from '@/lib/live/art';
import { buildResult } from '@/lib/live/result';
import { aggregate } from '@/lib/live/stats';
import { dayLabel, hm } from '@/lib/live/time';
import type { Player, StatRow } from '@/lib/live/types';
import { currentMap, matchView, teamHero, tournamentName, type TeamView } from '@/lib/live/view';
import { PageCtx } from '@/lib/page';
import { ShareButton } from '@/components/ui/ShareButton';
import { ResultSeal, RsHide, SealGate } from '@/components/spike/ResultSeal';
import { SpikeTimer } from '@/components/spike/SpikeTimer';

export const revalidate = 30;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

const idOf = (s: string) => (/^\d{1,15}$/.test(s) ? Number(s) : NaN);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { match: m } = await getMatchPage(idOf((await params).id));
  if (!m) return { title: '試合' };
  const n = (s: string | null, x: string | null) => x || s || 'TBD';
  return { title: `${n(m.team1_slug, m.team1_name)} 対 ${n(m.team2_slug, m.team2_name)}${m.round_label ? `(${m.round_label})` : ''}` };
}

function statRow(r: StatRow, p: Player | undefined): StatViewRow {
  return {
    player_id: r.player_id, ign: p?.ign || `#${r.player_id}`, agent: r.agent, rating: r.rating, acs: r.acs, kills: r.kills, deaths: r.deaths,
    assists: r.assists, kast: r.kast, adr: r.adr, hs_pct: r.hs_pct, first_kills: r.first_kills, first_deaths: r.first_deaths,
  };
}

function TeamSide({ t, win, side }: { t: TeamView; win: boolean; side: 1 | 2 }) {
  const style = { ['--tc' as string]: t.tc, ['--tca' as string]: t.tca } as CSSProperties;
  const inner = (
    <>
      <TeamMark t={t} size="lg" />
      <span className="mh-name">{t.name}</span>
      {t.href ? <span className="mh-go">チームページ <span className="arrow" aria-hidden="true">→</span></span> : null}
    </>
  );
  const cls = `mh-team mh-team--${side}${win ? ' is-win' : ''}`;
  return t.href ? <Link className={cls} href={t.href} style={style}>{inner}</Link> : <span className={cls} style={style}>{inner}</span>;
}

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id;
  const [site, data] = await Promise.all([getSiteData(), getMatchPage(idOf(raw))]);
  const ctx = new PageCtx(`/matches/${raw}`, site);
  if (!data.configured) {
    return (
      <SiteShell ctx={ctx} current="live" parent="/live/schedule" leaf="試合">
        <section className="hero hero--plain"><div className="wrap hero-inner"><span className="kicker">Match</span><h1 className="th-title">試合</h1></div></section>
        <Section id="soon" tone="dark"><SoonPanel text="試合ページは準備中です。" links={[['/live', 'LIVE へ']]} /></Section>
      </SiteShell>
    );
  }
  const m0 = data.match;
  if (!m0) notFound();
  const t = data.tournament;
  const m = matchView(site, m0, t ? [t] : []);
  const now = Date.now();
  const late = isLate(m, now);
  const cur = m.status === 'live' ? currentMap(m.maps) : null;
  const soon = m.status === 'upcoming' && !!m.start && Date.parse(m.start) - now < 3 * 3600e3;
  const pBy = new Map(data.players.map((p) => [p.id, p]));
  for (const tv of [m.t1, m.t2]) ctx.credit(teamHero(site, tv.slug)?.credit);

  // ---- stats per map (+ all maps)
  const mapsWithStats = m.maps.filter((mp) => data.stats.some((s) => s.match_map_id === mp.id));
  const split = (rows: StatViewRow[], teamOfRow: (r: StatViewRow) => string | null): StatTeam[] => {
    const out: StatTeam[] = [
      { team: m.t1, rows: [] },
      { team: m.t2, rows: [] },
    ];
    const other: StatViewRow[] = [];
    for (const r of rows) {
      const ts = teamOfRow(r);
      if (ts && ts === m.t1.slug) out[0].rows.push(r);
      else if (ts && ts === m.t2.slug) out[1].rows.push(r);
      else other.push(r);
    }
    if (other.length) out.push({ team: { ...m.t1, key: 'other', slug: null, name: 'その他', href: null, logo: null, short: '—', tc: '#8B978F', tca: '#A3ADA6' }, rows: other });
    return out.filter((x) => x.rows.length);
  };
  const rowTeam = new Map<string, string | null>();
  for (const s of data.stats) rowTeam.set(`${s.match_map_id}:${s.player_id}`, s.team_slug || pBy.get(s.player_id)?.team_slug || null);
  const statMaps: StatMap[] = [];
  if (mapsWithStats.length > 1) {
    const ag = aggregate(data.stats, (r) => [String(r.player_id), pBy.get(r.player_id)?.ign || `#${r.player_id}`]);
    const teamOfP = new Map(data.stats.map((s) => [s.player_id, s.team_slug || pBy.get(s.player_id)?.team_slug || null]));
    const rows: StatViewRow[] = ag.map((a) => ({
      player_id: Number(a.key), ign: a.label, agent: null,
      agents: [...new Set(data.stats.filter((s) => String(s.player_id) === a.key).map((s) => s.agent).filter((x): x is string => !!x))],
      rating: a.rating, acs: a.acs, kills: a.kills, deaths: a.deaths, assists: a.assists, kast: a.kast, adr: a.adr, hs_pct: a.hs_pct,
      first_kills: a.first_kills, first_deaths: a.first_deaths,
    }));
    statMaps.push({ key: 'all', label: '全マップ', teams: split(rows, (r) => teamOfP.get(r.player_id) ?? null) });
  }
  for (const mp of mapsWithStats) {
    const rows = data.stats.filter((s) => s.match_map_id === mp.id).map((s) => statRow(s, pBy.get(s.player_id)));
    statMaps.push({ key: `m${mp.map_order}`, label: `${mp.map_order}. ${mp.map_name || 'Map'}`, teams: split(rows, (r) => rowTeam.get(`${mp.id}:${r.player_id}`) ?? null) });
  }

  const pickLabel = (p: string | null) => {
    if (!p) return '';
    if (p === 'decider') return 'ディサイダー';
    const who = p === m.t1.slug || p === m.t1.name ? m.t1.name : p === m.t2.slug || p === m.t2.name ? m.t2.name : p;
    return `${who} のピック`;
  };

  // ---- finished: round history + K/D/A by side (lib/live/result.ts); otherwise the older map cards + stat tables
  const panels =
    m.status === 'finished'
      ? buildResult({
          team1: { slug: m.t1.slug, name: m.t1.name }, team2: { slug: m.t2.slug, name: m.t2.name }, maps: m.maps, details: data.details,
          stats: data.stats, sides: data.sides, players: data.players, pickLabel, winnerOf: mapWinner,
        })
      : [];
  const art: ResultArt = { maps: {}, agents: {}, countries: {} };
  for (const pn of panels) {
    const src = pn.order != null ? mapArt(pn.name) : null;
    if (src) art.maps[pn.name] = src;
    for (const r of [...pn.rows[0], ...pn.rows[1]]) {
      for (const a of r.agents) {
        const ag = agentArt(a);
        if (ag) art.agents[a] = ag;
      }
      const c = countryOf(r.country);
      if (c && r.country) art.countries[r.country] = c;
    }
  }

  const streamsHere = m.status === 'finished' ? m.vods : m.streams;
  const next = data.next.map((x) => ({ x, as: x.id === m0.next_match_id ? '勝者' : '敗者' })).sort((a, b) => (a.as === '勝者' ? -1 : 1) - (b.as === '勝者' ? -1 : 1));

  // Finished match with a full result: the result comes first, the replay after it.
  const resultFirst = m.status === 'finished' && panels.length > 0;
  const watch = streamsHere.length ? (
        <Section id="watch" tone="dark" cls="sec--tight" head={<SecHead id="watch" kicker={m.status === 'finished' ? 'VOD' : 'Watch'} en={m.status === 'finished' ? 'Replay' : 'Stream'} jp={m.status === 'finished' ? 'アーカイブ' : '配信'} />}>
          <div className="mw">
            <StreamPlayer streams={streamsHere} autoload={m.status === 'live'} title={`${m.t1.name} 対 ${m.t2.name}`} />
          </div>
        </Section>
      ) : null;

  return (
    <SiteShell ctx={ctx} current="live" parent={m.status === 'finished' ? '/live/results' : '/live/schedule'} leaf={`${m.t1.short} 対 ${m.t2.short}`}>
      <ResultSeal id={String(m.id)} status={m.status}>
      <section className={`mh mh--${m.status}`}>
        <StageBg t1={m.t1} t2={m.t2} />
        <div className="wrap mh-inner">
          <p className="mh-crumb ld">
            {t ? <Link href={`/live/${t.slug}`}>{tournamentName(t)} <span className="arrow" aria-hidden="true">→</span></Link> : null}
            {m.stage || m.round ? <span>{[m.stage, m.round].filter(Boolean).join('・')}{m.number ? `(Match ${m.number})` : ''}</span> : null}
            <ShareButton cls="share--end share--dark" />
          </p>
          <h1 className="sr-only">{m.t1.name} 対 {m.t2.name}</h1>
          <div className="mh-board ld" style={{ ['--i' as string]: 1 }}>
            <TeamSide t={m.t1} win={m.winner === 1} side={1} />
            <div className="mh-mid">
              {m.status === 'upcoming' ? (
                !m.tbd && m.start ? <SpikeTimer iso={m.start} /> : <p className="mh-vs">VS</p>
              ) : (
                <p className="mh-series" aria-label={`${m.s1 ?? 0} 対 ${m.s2 ?? 0}`}>
                  <b className={m.winner === 1 ? 'w' : undefined}>{m.s1 ?? 0}</b>
                  <span aria-hidden="true">:</span>
                  <b className={m.winner === 2 ? 'w' : undefined}>{m.s2 ?? 0}</b>
                </p>
              )}
              {m.status === 'finished' ? <SealGate /> : null}
              <p className="mh-st"><StatusPill status={m.status} late={late} />{m.bo ? <span className="mh-bo">BO{m.bo}</span> : null}</p>
              {cur ? (
                <p className="mh-cur" aria-label={`${cur.map_name || `マップ${cur.map_order}`} ラウンド ${cur.score1 ?? 0} 対 ${cur.score2 ?? 0}`}>
                  <span className="mh-cur-map">MAP {cur.map_order} {cur.map_name || ''}</span>
                  <b>{cur.score1 ?? 0}<span aria-hidden="true">–</span>{cur.score2 ?? 0}</b>
                </p>
              ) : null}
            </div>
            <TeamSide t={m.t2} win={m.winner === 2} side={2} />
          </div>
          <p className="mh-when ld" style={{ ['--i' as string]: 2 }}>
            {dayLabel(m.start, true)} {m.tbd ? '時間未定' : `${hm(m.start)}〜(日本時間)`}
          </p>
          {m.note ? <p className="mh-note ld" style={{ ['--i' as string]: 2 }}>{m.note}</p> : null}
          {m.status === 'live' || soon ? <LiveRefresher matchId={m.id} /> : null}
        </div>
      </section>

      {resultFirst ? null : watch}

      {panels.length ? (
        <Section id="result" tone="dark" cls="sec--tight" head={<SecHead id="result" kicker="Result" en="Result" jp="試合結果" />}>
          <RsHide><MatchResult panels={panels} t1={m.t1} t2={m.t2} art={art} source={data.statsSource} /></RsHide>
        </Section>
      ) : (
      <>
      <Section id="maps" tone="surface" cls="sec--tight" head={<SecHead id="maps" kicker="Maps" en="Maps" jp="マップ" />}>
        {m.maps.length ? (
          <RsHide>
          <ol className="mcards">
            {m.maps.map((mp) => {
              const w = mapWinner(mp);
              return (
                <li key={mp.id} className={`mcard mcard--${mp.status}`}>
                  <p className="mcard-top">
                    <span className="mcard-n">MAP {mp.map_order}</span>
                    {mp.status === 'live' ? <StatusPill status="live" /> : null}
                  </p>
                  <p className="mcard-name">{mp.map_name || 'マップ未定'}</p>
                  <p className="mcard-score">
                    <span className={w === 1 ? 'w' : undefined}><TeamMark t={m.t1} size="xs" />{mp.score1 ?? '–'}</span>
                    <i aria-hidden="true">-</i>
                    <span className={w === 2 ? 'w' : undefined}>{mp.score2 ?? '–'}<TeamMark t={m.t2} size="xs" /></span>
                  </p>
                  {mp.picked_by ? <p className="mcard-pick">{pickLabel(mp.picked_by)}</p> : null}
                </li>
              );
            })}
          </ol>
          </RsHide>
        ) : (
          <Empty>{m.status === 'upcoming' ? 'マップは試合当日に決まります。' : 'マップ情報は準備中です。'}</Empty>
        )}
      </Section>

      <Section id="stats" tone="dark" cls="sec--tight" head={<SecHead id="stats" kicker="Stats" en="Scoreboard" jp="選手の成績" />}>
        {statMaps.length ? <RsHide><MatchStats maps={statMaps} initial={statMaps[0].key} /></RsHide> : <Empty>データ準備中</Empty>}
      </Section>
      </>
      )}

      </ResultSeal>

      {resultFirst ? watch : null}

      <Section id="more" tone="surface" cls="sec--tight">
        <div className="mmore">
          {next.length ? (
            <div className="mmore-blk">
              <p className="mmore-h"><span className="en">Next</span>この試合のあと</p>
              <ul className="mnext">
                {next.map(({ x, as }) => (
                  <li key={x.id}>
                    <Link className="mnext-card" href={`/matches/${x.id}`}>
                      <span className="mnext-as">{as}</span>
                      <span className="mnext-t">{x.round_label || '次の試合'}</span>
                      <Go />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <nav className="mmore-blk mmore-back" aria-label="もどる">
            <p className="mmore-h"><span className="en">Back</span>もどる</p>
            <div className="btns">
              <BackBtn href={m.status === 'finished' ? '/live/results' : '/live/schedule'}>{m.status === 'finished' ? '結果' : '日程'}</BackBtn>
              <BackBtn href="/live">LIVE</BackBtn>
            </div>
          </nav>
        </div>
      </Section>
    </SiteShell>
  );
}
