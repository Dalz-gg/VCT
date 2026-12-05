// /players/[id] — header (photo slot, IGN, team, country, role), summary, stats per tournament / agent / map
// (tables + a bar chart in the site's .bars style), recent maps, team history. ISR (300 s) + revalidatePath on saves.
/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteShell } from '@/components/layout/SiteShell';
import { Empty, MatchRow, TeamMark } from '@/components/live/bits';
import { Silhouette, SoonPanel } from '@/components/ui/primitives';
import { SecHead, Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { mapWinner } from '@/lib/live/bracket';
import { getPlayerPage } from '@/lib/live/data';
import { aggregate, type Agg } from '@/lib/live/stats';
import { shortWhen } from '@/lib/live/time';
import { matchView, teamView, tournamentName } from '@/lib/live/view';
import { PageCtx } from '@/lib/page';
import { assetSrc, sv } from '@/lib/site';
import { storagePublicUrl } from '@/lib/supabase/env';

export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

const idOf = (s: string) => (/^\d{1,15}$/.test(s) ? Number(s) : NaN);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { player } = await getPlayerPage(idOf((await params).id));
  return player ? { title: `${player.ign} 選手`, description: `${player.ign}選手の大会・エージェント・マップ別の成績。` } : { title: '選手' };
}

const f2 = (x: number | null) => (x == null ? '–' : x.toFixed(2));
const f0 = (x: number | null) => (x == null ? '–' : String(Math.round(x)));
const pc = (x: number | null) => (x == null ? '–' : `${Math.round(x)}%`);

function AggTable({ rows, first }: { rows: Agg[]; first: string }) {
  return (
    <div className="st-scroll" tabIndex={0} role="region" aria-label={`${first}別の成績`}>
      <table className="st-table st-table--agg">
        <thead>
          <tr>
            <th scope="col" className="st-p">{first}</th>
            <th scope="col">マップ</th>
            <th scope="col">R</th>
            <th scope="col">ACS</th>
            <th scope="col">K/D</th>
            <th scope="col">K</th>
            <th scope="col">D</th>
            <th scope="col">A</th>
            <th scope="col">KAST</th>
            <th scope="col">ADR</th>
            <th scope="col">HS%</th>
            <th scope="col">FK</th>
            <th scope="col">FD</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.key}>
              <th scope="row" className="st-p">{a.label}</th>
              <td>{a.maps}</td>
              <td>{f2(a.rating)}</td>
              <td>{f0(a.acs)}</td>
              <td>{f2(a.kd)}</td>
              <td>{a.kills}</td>
              <td>{a.deaths}</td>
              <td>{a.assists}</td>
              <td>{pc(a.kast)}</td>
              <td>{f0(a.adr)}</td>
              <td>{pc(a.hs_pct)}</td>
              <td>{a.first_kills}</td>
              <td>{a.first_deaths}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id;
  const [site, data] = await Promise.all([getSiteData(), getPlayerPage(idOf(raw))]);
  const ctx = new PageCtx(`/players/${raw}`, site);
  if (!data.configured) {
    return (
      <SiteShell ctx={ctx} current="live" parent="/live" leaf="選手">
        <section className="hero hero--plain"><div className="wrap hero-inner"><span className="kicker">Player</span><h1 className="th-title">選手</h1></div></section>
        <Section id="soon" tone="dark"><SoonPanel text="選手ページは準備中です。" links={[['/live', 'LIVE へ'], ['/teams', 'チーム一覧']]} /></Section>
      </SiteShell>
    );
  }
  const p = data.player;
  if (!p) notFound();
  const team = p.team_slug ? teamView(site, p.team_slug, null) : null;
  const photo = p.photo_path ? (/^\/?assets\//.test(p.photo_path) ? assetSrc(p.photo_path) : storagePublicUrl(p.photo_path)) : null;
  const rows = data.rows;
  const all = aggregate(rows, () => ['all', '通算'])[0] || null;
  const byT = aggregate(rows, (r) => (r.tournament ? [String(r.tournament.id), tournamentName(r.tournament)] : ['none', 'その他']));
  const byAgent = aggregate(rows, (r) => (r.agent ? [r.agent, r.agent] : null));
  const byMap = aggregate(rows, (r) => (r.map_name ? [r.map_name, r.map_name] : null));
  const chart = byAgent.filter((a) => a.rating != null).slice(0, 6);
  const maxR = Math.max(1.5, ...chart.map((a) => a.rating || 0));
  const recent = rows.slice(0, 10);
  const tiles: [string, string][] = all
    ? [['マップ', String(all.maps)], ['Rating', f2(all.rating)], ['ACS', f0(all.acs)], ['K/D', f2(all.kd)]]
    : [];

  return (
    <SiteShell ctx={ctx} current="live" parent="/live" leaf={p.ign} teamColor={team ? team.tc : undefined}>
      <section className="hero hero--plain ph">
        <div className="wrap hero-inner ph-grid">
          <div className="slot slot--3x4 ph-photo ld">
            {photo ? <img src={photo} alt={`${p.ign}選手`} /> : <Silhouette />}
          </div>
          <div className="ph-body">
            <span className="kicker ld">Player</span>
            <h1 className="ph-ign ld" style={sv({ '--i': 1 })}>{p.ign}</h1>
            {p.name ? <p className="ph-name ld" style={sv({ '--i': 1 })}>{p.name}</p> : null}
            <ul className="th-facts ld" style={sv({ '--i': 2 })}>
              {team ? (
                <li>
                  <TeamMark t={team} size="xs" />
                  {team.href ? <Link href={team.href}>{team.name} <span className="arrow" aria-hidden="true">→</span></Link> : team.name}
                </li>
              ) : null}
              {p.role ? <li>{p.role}</li> : null}
              {p.country ? <li>{p.country}</li> : null}
            </ul>
            {tiles.length ? (
              <dl className="ph-tiles ld" style={sv({ '--i': 3 })}>
                {tiles.map(([k, v]) => (
                  <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            ) : null}
          </div>
        </div>
      </section>

      {rows.length ? (
        <>
          {chart.length ? (
            <Section id="agents" tone="dark" cls="sec--tight" head={<SecHead id="agents" kicker="Agents" en="Rating" jp="エージェント別 Rating" lead="1マップあたりの平均です。" />}>
              <ul className="bars">
                {chart.map((a, i) => (
                  <li key={a.key} className="bar rv" style={sv({ '--d': i, '--w': `${(((a.rating || 0) / maxR) * 100).toFixed(1)}%` })}>
                    <span className="bar-label">{a.label}<small className="bar-sub"> {a.maps}マップ</small></span>
                    <span className="bar-track" aria-hidden="true"><span className="bar-fill" /></span>
                    <span className="bar-num">{f2(a.rating)}</span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          <Section id="tables" tone="cream" cls="sec--tight" head={<SecHead id="tables" kicker="Stats" en="Stats" jp="成績" />}>
            <div className="ph-tables">
              <h3 className="ph-h">大会別</h3>
              <AggTable rows={byT} first="大会" />
              {byAgent.length ? (<><h3 className="ph-h">エージェント別</h3><AggTable rows={byAgent} first="エージェント" /></>) : null}
              {byMap.length ? (<><h3 className="ph-h">マップ別</h3><AggTable rows={byMap} first="マップ" /></>) : null}
            </div>
          </Section>
          <Section id="recent" tone="dark" cls="sec--tight" head={<SecHead id="recent" kicker="Recent" en="Recent Maps" jp="最近のマップ" />}>
            <ul className="pr-list">
              {recent.map((r) => {
                const mine = r.team_slug === r.match.team2_slug ? 2 : 1;
                const mp = r.match.maps?.find((x) => x.map_order === r.map_order);
                const w = mp ? mapWinner(mp) : null;
                const opp = mine === 1 ? r.match.team2_name || r.match.team2_slug : r.match.team1_name || r.match.team1_slug;
                return (
                  <li key={`${r.match_map_id}`}>
                    <Link className="pr-row" href={`/matches/${r.match.id}`}>
                      <span className="pr-when">{shortWhen(r.match.start_time, r.match.time_tbd).split(' ')[0]}</span>
                      <span className="pr-main">
                        <span className="pr-t">vs {opp || 'TBD'} · {r.map_name || `Map ${r.map_order}`}</span>
                        <span className="pr-s">{r.agent || '—'} · {r.kills ?? '–'}/{r.deaths ?? '–'}/{r.assists ?? '–'} · ACS {f0(r.acs)}</span>
                      </span>
                      <span className={`pr-res${w ? (w === mine ? ' is-w' : ' is-l') : ''}`}>{w ? (w === mine ? 'WIN' : 'LOSE') : ''}</span>
                      <span className="arrow" aria-hidden="true">→</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Section>
        </>
      ) : (
        <Section id="stats" tone="dark" cls="sec--tight" head={<SecHead id="stats" kicker="Stats" en="Stats" jp="成績" />}>
          <Empty>データ準備中</Empty>
          {data.teamMatches.length ? (
            <>
              <h3 className="ph-h">{team?.name} の試合</h3>
              <ul className="mrows">
                {data.teamMatches.map((m) => (
                  <MatchRow key={m.id} m={matchView(site, m, [])} now={Date.now()} showDate />
                ))}
              </ul>
            </>
          ) : null}
        </Section>
      )}

      {data.history.length ? (
        <Section id="history" tone="surface" cls="sec--tight" head={<SecHead id="history" kicker="Career" en="Teams" jp="所属チーム" />}>
          <ol className="timeline">
            {data.history.map((h) => {
              const tv = teamView(site, h.team_slug, h.team_name);
              return (
                <li key={h.id} className="tl-item">
                  <span className="tl-when">{h.joined_on ? h.joined_on.slice(0, 7).replace('-', '.') : '—'}</span>
                  <p className="tl-body">
                    {tv.href ? <Link href={tv.href}>{tv.name}</Link> : tv.name}
                    {h.left_on ? `(〜${h.left_on.slice(0, 7).replace('-', '.')})` : '(現在)'}
                    {h.role ? ` · ${h.role}` : ''}
                  </p>
                </li>
              );
            })}
          </ol>
        </Section>
      ) : null}

      <Section id="more" tone="dark" cls="sec--tight">
        <div className="btns">
          {team?.href ? <Link className="btn" href={team.href}>{team.name} のページ</Link> : null}
          <Link className="btn" href="/live">LIVE トップ</Link>
        </div>
      </Section>
    </SiteShell>
  );
}
