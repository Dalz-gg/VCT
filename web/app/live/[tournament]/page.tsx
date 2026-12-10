// /live/[tournament] — compact header (+ logo when assets/img/tournaments has one), then in-page tabs: トーナメント表
// (default; the bracket per stage) | 出場チーム (data/tournaments.json, else from the matches) | 日程 | 結果 (the same dark cards as /live/schedule and /live/results, this tournament only) | 大会について.
// The tabs are anchors + sections without JS; with JS real tabs (sliding indicator, URL hash = tab, old anchors such
// as #stage-playoffs / #days open the right tab). ISR (30 s) + revalidatePath on admin saves; refreshes itself while on.
import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteShell } from '@/components/layout/SiteShell';
import { Bracket } from '@/components/live/Bracket';
import { DayGroups } from '@/components/live/Boards';
import { BackToLive } from '@/components/live/BackToLive';
import { FixtureNote } from '@/components/live/LiveHead';
import { LiveRefresher } from '@/components/live/LiveRefresher';
import { LiveTabs } from '@/components/live/LiveTabs';
import { StreamPlayer } from '@/components/live/StreamPlayer';
import { DayGroup, Empty, MatchRow, StatusPill, TeamMark } from '@/components/live/bits';
import { Arrow, SoonPanel } from '@/components/ui/primitives';
import { Section } from '@/components/ui/sections';
import { getSiteData, getTournamentExtra, type TournamentExtra, type TournamentTeam } from '@/lib/data';
import { Mark } from '@/components/format/Mark';
import { tournamentArt } from '@/lib/live/art';
import { roundsOf, standings } from '@/lib/live/bracket';
import { getTournamentPage, getTournamentSlugs } from '@/lib/live/data';
import { liveFixtureOn } from '@/lib/live/fixture';
import { summarize } from '@/lib/live/group';
import { streamList } from '@/lib/live/streams';
import { dateRange, shortWhen } from '@/lib/live/time';
import { FORMAT_JP, type Match, type StageDef } from '@/lib/live/types';
import { matchView, teamView, tournamentName } from '@/lib/live/view';
import type { SiteData } from '@/lib/data';
import { PageCtx } from '@/lib/page';
import { ShareButton } from '@/components/ui/ShareButton';

export const revalidate = 30;
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await getTournamentSlugs()).map((tournament) => ({ tournament }));
}

export async function generateMetadata({ params }: { params: Promise<{ tournament: string }> }): Promise<Metadata> {
  const { tournament } = await getTournamentPage((await params).tournament);
  if (!tournament) return { title: '大会' };
  return { title: tournamentName(tournament), description: `${tournamentName(tournament)}のトーナメント表、日程(日本時間)と結果。` };
}

const ST = { upcoming: '開催前', live: '開催中', finished: '終了' } as const;

function stagesOf(stages: StageDef[], matches: Match[]): { def: StageDef; matches: Match[] }[] {
  const out = stages.map((def) => ({ def, matches: matches.filter((m) => m.stage === def.key) }));
  const rest = matches.filter((m) => !stages.some((s) => s.key === m.stage));
  if (rest.length) {
    const bracketish = rest.some((m) => m.bracket_side || m.bracket_round);
    out.push({ def: { key: 'other', label: stages.length ? 'その他の試合' : '試合', format: bracketish ? 'double_elim' : 'list' }, matches: rest });
  }
  return out.filter((s) => s.matches.length);
}

/** Teams per block: data/tournaments.json when it lists them, else every team that appears in the matches (per stage). */
function teamBlocks(extra: TournamentExtra | null, stages: { def: StageDef; matches: Match[] }[]): { key: string; label: string | null; teams: TournamentTeam[] }[] {
  if (extra?.teams?.length) {
    const groups = extra.groups || [];
    const blocks: { key: string; label: string | null; teams: TournamentTeam[] }[] = groups.map((g) => ({ key: g.key, label: g.label, teams: extra.teams!.filter((x) => x.group === g.key) }));
    const rest = extra.teams.filter((x) => !groups.some((g) => g.key === x.group));
    if (rest.length) blocks.push({ key: 'rest', label: groups.length ? 'その他' : null, teams: rest });
    return blocks.filter((b) => b.teams.length);
  }
  const seen = new Set<string>();
  const teams: TournamentTeam[] = [];
  for (const { matches } of stages)
    for (const m of matches)
      for (const [slug, name] of [[m.team1_slug, m.team1_name], [m.team2_slug, m.team2_name]] as const) {
        const k = slug || name;
        if (!k || seen.has(k)) continue;
        seen.add(k);
        teams.push({ name: name || slug || '', slug: slug || undefined });
      }
  return teams.length ? [{ key: 'all', label: null, teams }] : [];
}

function TeamCard({ site, x }: { site: SiteData; x: TournamentTeam }) {
  const tv = teamView(site, x.slug || null, x.name);
  const inner = (
    <>
      <span className="tpt-mark"><TeamMark t={tv} size="md" /></span>
      <span className="tpt-main">
        <span className="tpt-name">{tv.name}</span>
        {x.region || x.league ? <span className="tpt-reg">{[x.region, x.league].filter(Boolean).join(' · ')}</span> : null}
        {x.note ? <span className="tpt-note">{x.note}</span> : null}
      </span>
      {x.entry ? <span className={`tpt-entry${x.entry === '招待' ? '' : ' is-q'}`}>{x.entry}{x.status ? <Mark s={x.status} /> : null}</span> : null}
    </>
  );
  const cls = `tpt${x.jp ? ' is-jp' : ''}`;
  const style = { ['--tc' as string]: tv.tc } as CSSProperties;
  return <li>{tv.href ? <Link className={cls} href={tv.href} style={style}>{inner}</Link> : <span className={cls} style={style}>{inner}</span>}</li>;
}

export default async function TournamentPage({ params }: { params: Promise<{ tournament: string }> }) {
  const slug = (await params).tournament;
  const [site, data, extra] = await Promise.all([getSiteData(), getTournamentPage(slug), getTournamentExtra(slug)]);
  const ctx = new PageCtx(`/live/${slug}`, site);
  if (!data.configured) {
    return (
      <SiteShell ctx={ctx} current="live" parent="/live/tournaments" leaf="大会">
        <section className="lh">
          <div className="wrap lh-back"><BackToLive /></div>
          <div className="wrap lh-row">
            <div className="lh-titles">
              <p className="lh-en en" aria-hidden="true">Tournament</p>
              <h1 className="lh-jp">トーナメント表</h1>
            </div>
          </div>
        </section>
        <Section id="soon" tone="dark" cls="sec--tight">
          <SoonPanel text="トーナメント表は準備中です。" links={[['/live', 'LIVE へ'], ['/japan', '日本の今へ']]} />
        </Section>
      </SiteShell>
    );
  }
  const t = data.tournament;
  if (!t) notFound();
  const ms = data.matches;
  const now = Date.now();
  const views = ms.map((m) => matchView(site, m, [t]));
  const vBy = new Map(views.map((v) => [v.id, v]));
  const live = ms.some((m) => m.status === 'live');
  const streams = streamList(t.stream_urls);
  const stages = stagesOf(t.stages, ms);
  const sum = summarize(ms, now);
  const name = tournamentName(t);
  const upcoming = views.filter((v) => v.status !== 'finished');
  const results = views.filter((v) => v.status === 'finished').reverse();
  const isJapan = t.region === 'Japan';
  const logo = tournamentArt(t.slug);
  const blocks = teamBlocks(extra, stages);
  const teamCount = blocks.reduce((n, b) => n + b.teams.length, 0);

  // ------------------------------------------------------------ panels
  const bracketPanel = stages.length ? (
    stages.map(({ def, matches }) => {
      const elim = def.format === 'double_elim' || def.format === 'single_elim';
      const table = def.format === 'group' || def.format === 'swiss' ? standings(matches) : [];
      return (
        <div key={def.key} id={`stage-${def.key}`} className="tp-stage">
          <div className="bk-head">
            <h3 className="bk-title">
              <span className="bk-title-t">{def.label}</span>
              <span className="bk-title-k">{FORMAT_JP[def.format]}</span>
            </h3>
          </div>
          {elim ? <Bracket matches={matches} site={site} tournaments={[t]} label={`${def.label} のトーナメント表`} /> : null}
          {table.length ? (
            <div className="sd-wrap">
              <table className="sd">
                <thead>
                  <tr><th scope="col">#</th><th scope="col">チーム</th><th scope="col">勝敗</th><th scope="col">マップ</th><th scope="col">ラウンド差</th></tr>
                </thead>
                <tbody>
                  {table.map((s, j) => {
                    const tv = teamView(site, s.slug, s.name);
                    return (
                      <tr key={s.key}>
                        <td>{j + 1}</td>
                        <th scope="row">
                          <TeamMark t={tv} size="xs" />
                          {tv.href ? <Link href={tv.href}>{tv.name}</Link> : tv.name}
                        </th>
                        <td>{s.w}-{s.l}</td>
                        <td>{s.mapW}-{s.mapL}</td>
                        <td>{s.rd > 0 ? `+${s.rd}` : s.rd}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
          {!elim
            ? roundsOf(matches).map((r) => (
                <DayGroup key={r.key} label={r.label}>
                  {r.matches.map((m) => (
                    <MatchRow key={m.id} m={vBy.get(m.id)!} now={now} showTournament={false} showDate />
                  ))}
                </DayGroup>
              ))
            : null}
        </div>
      );
    })
  ) : (
    <Empty>試合はまだ登録されていません。</Empty>
  );

  const teamsPanel = blocks.length ? (
    <div className="tpt-blocks">
      {blocks.map((b) => (
        <section key={b.key} className="tpt-block" aria-label={b.label || '出場チーム'}>
          {b.label ? <h3 className="tpt-h"><span className="en">{b.label}</span><small>{b.teams.length}チーム</small></h3> : null}
          <ul className="tpt-list">
            {b.teams.map((x) => <TeamCard key={x.name} site={site} x={x} />)}
          </ul>
        </section>
      ))}
    </div>
  ) : (
    <Empty>出場チームはまだ決まっていません。</Empty>
  );

  const schedulePanel = (
    <>
      <span id="days" aria-hidden="true" />
      <span id="now" aria-hidden="true" />
      {upcoming.length ? <DayGroups list={upcoming} now={now} showTournament={false} /> : <Empty>{ms.length ? 'この大会の残りの試合はありません。' : '試合はまだ登録されていません。'}</Empty>}
    </>
  );
  const resultsPanel = results.length ? <DayGroups list={results} now={now} showTournament={false} startIdx={500} /> : <Empty>終わった試合はまだありません。</Empty>;

  const aboutPanel = (
    <div className="tp-about">
      <div className="tp-about-main">
        {t.name_ja && t.name_ja !== t.name ? <p className="tp-en en">{t.name}</p> : null}
        {extra?.lead || t.summary ? <p className="tp-sum">{extra?.lead || t.summary}</p> : null}
        <dl className="facts tp-facts">
          <div><dt>期間</dt><dd>{dateRange(t.start_date, t.end_date)}</dd></div>
          {t.location && !extra?.facts?.some((f) => f.k === '会場') ? <div><dt>会場</dt><dd>{t.location}</dd></div> : null}
          {stages.length ? (
            <div>
              <dt>形式</dt>
              <dd>
                {stages.map(({ def }) => (
                  <span key={def.key} className="tp-stage-l">{def.label}<small>{FORMAT_JP[def.format]}</small></span>
                ))}
              </dd>
            </div>
          ) : null}
          {sum.total ? <div><dt>試合数</dt><dd>全{sum.total}試合(終了 {sum.finished})</dd></div> : null}
          {(extra?.facts || []).map((f) => (
            <div key={f.k}>
              <dt>{f.k}</dt>
              <dd>{f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer">{f.v}</a> : f.v} <Mark s={f.status} /></dd>
            </div>
          ))}
        </dl>
        {extra?.format?.length ? (
          <ol className="tp-phases">
            {extra.format.map((ph, i) => (
              <li key={ph.name}>
                <span className="tp-ph-n">{String(i + 1).padStart(2, '0')}</span>
                <span className="tp-ph-main">
                  <b>{ph.name}</b>{ph.when ? <small>{ph.when}</small> : null} <Mark s={ph.status} />
                  <span className="tp-ph-t">{ph.text}</span>
                </span>
              </li>
            ))}
          </ol>
        ) : null}
        {extra?.notes?.length ? (
          <ul className="tp-notes">
            {extra.notes.map((n) => <li key={n.text}><Mark s={n.status} />{n.text}</li>)}
          </ul>
        ) : null}
        {extra?.sources?.length ? (
          <div className="tp-src">
            <p className="tp-side-h"><span className="en">Sources</span>出典</p>
            <ul>
              {extra.sources.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.name}</a></li>)}
            </ul>
          </div>
        ) : null}
      </div>
      <div className="tp-about-side">
        {streams.length ? (
          <div className="tp-watch">
            <p className="tp-side-h"><span className="en">Watch</span>配信</p>
            <div className="tp-streams">
              <StreamPlayer streams={streams} autoload={false} title={name} />
            </div>
          </div>
        ) : null}
        <p className="tp-side-h"><span className="en">Learn</span>しくみを知る</p>
        <div className="tp-learn">
          {isJapan ? <Link className="link-arrow" href="/japan#challenge">日本からの挑戦(出場条件) <Arrow /></Link> : null}
          <Link className="link-arrow" href="/format#events">大会の種類(大会システム) <Arrow /></Link>
        </div>
      </div>
    </div>
  );

  const fixture = liveFixtureOn();
  return (
    <SiteShell ctx={ctx} current="live" parent="/live/tournaments" leaf={t.short_name || name}>
      <section className={`lh tp-head${logo ? ' tp-head--logo' : ''}`}>
        <div className="wrap">
          <div className="lh-back ld"><BackToLive /></div>
          <p className="tp-k ld">
            <span className="en">Tournament</span>
            <StatusPill status={t.status === 'live' ? (live ? 'live' : 'upcoming') : t.status} />
            <span>{ST[t.status]}</span>
            <ShareButton cls="share--end share--dark" />
          </p>
          {logo ? <img className="tp-logo ld" src={logo} alt="" width={600} height={571} style={{ ['--i' as string]: 1 }} /> : null}
          {extra?.kicker ? <p className="tp-kicker ld" style={{ ['--i' as string]: 1 }}>{extra.kicker}</p> : null}
          <h1 className="tp-title ld" style={{ ['--i' as string]: 1 }}>{name}</h1>
          <ul className="tp-facts-line ld" style={{ ['--i' as string]: 2 }}>
            <li>{dateRange(t.start_date, t.end_date)}</li>
            {t.location ? <li>{t.location}</li> : null}
            {sum.next ? <li>次の試合 {shortWhen(sum.next.start_time, sum.next.time_tbd)}</li> : null}
          </ul>
          {live || t.status === 'live' ? <LiveRefresher cls="ld" /> : null}
        </div>
      </section>
      <FixtureNote on={fixture} />
      <Section id="tp" tone="dark" cls="sec--tight tp-body">
        <LiveTabs
          hash
          sticky
          label={`${name} のページ`}
          items={[
            { id: 'bracket', label: 'トーナメント表', title: 'トーナメント表' },
            { id: 'teams', label: '出場チーム', badge: teamCount || undefined, title: '出場チーム' },
            { id: 'schedule', label: '日程', badge: upcoming.length || undefined, title: '日程', live: upcoming.some((v) => v.status === 'live') },
            { id: 'results', label: '結果', badge: results.length || undefined, title: '結果' },
            { id: 'about', label: '大会について', title: '大会について' },
          ]}
        >
          {/* one element per panel (a fragment / array would be flattened into several children) */}
          <div>{bracketPanel}</div>
          <div>{teamsPanel}</div>
          <div>{schedulePanel}</div>
          <div>{resultsPanel}</div>
          <div>{aboutPanel}</div>
        </LiveTabs>
      </Section>
    </SiteShell>
  );
}
