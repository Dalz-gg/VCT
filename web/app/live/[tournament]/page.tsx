// /live/[tournament] — compact header, then in-page tabs: トーナメント表 (default; the bracket per stage, unchanged) |
// 日程 | 結果 (the same dark cards as /live/schedule and /live/results, this tournament only) | 大会について.
// The tabs are anchors + sections without JS; with JS real tabs (sliding indicator, URL hash = tab, old anchors such
// as #stage-playoffs / #days open the right tab). ISR (30 s) + revalidatePath on admin saves; refreshes itself while on.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteShell } from '@/components/layout/SiteShell';
import { Bracket } from '@/components/live/Bracket';
import { DayGroups } from '@/components/live/Boards';
import { BackToLive } from '@/components/live/BackToLive';
import { FixtureNote } from '@/components/live/LiveHead';
import { LiveRefresher } from '@/components/live/LiveRefresher';
import { LiveTabs } from '@/components/live/LiveTabs';
import { PlatformIcon } from '@/components/live/MatchCard';
import { DayGroup, Empty, MatchRow, StatusPill, TeamMark } from '@/components/live/bits';
import { Arrow, SoonPanel } from '@/components/ui/primitives';
import { Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { roundsOf, standings } from '@/lib/live/bracket';
import { getTournamentPage, getTournamentSlugs } from '@/lib/live/data';
import { liveFixtureOn } from '@/lib/live/fixture';
import { summarize } from '@/lib/live/group';
import { streamList } from '@/lib/live/streams';
import { dateRange, shortWhen } from '@/lib/live/time';
import { FORMAT_JP, type Match, type StageDef } from '@/lib/live/types';
import { matchView, teamView, tournamentName } from '@/lib/live/view';
import { PageCtx } from '@/lib/page';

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

export default async function TournamentPage({ params }: { params: Promise<{ tournament: string }> }) {
  const slug = (await params).tournament;
  const [site, data] = await Promise.all([getSiteData(), getTournamentPage(slug)]);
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
          <SoonPanel text="トーナメント表は準備中です。" links={[['/live', 'LIVE へ'], ['/japan', '日本予選へ']]} />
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
        {t.name_ja ? <p className="tp-en en">{t.name}</p> : null}
        {t.summary ? <p className="tp-sum">{t.summary}</p> : null}
        <dl className="facts tp-facts">
          <div><dt>期間</dt><dd>{dateRange(t.start_date, t.end_date)}</dd></div>
          {t.location ? <div><dt>会場</dt><dd>{t.location}</dd></div> : null}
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
        </dl>
      </div>
      <div className="tp-about-side">
        {streams.length ? (
          <div className="tp-watch">
            <p className="tp-side-h"><span className="en">Watch</span>配信</p>
            <div className="tp-streams">
              {streams.map((s) => (
                <a key={s.url} className={`tp-st mc-st--${s.platform}`} href={s.url} target="_blank" rel="noopener">
                  <PlatformIcon p={s.platform} />
                  <span>{s.label}</span>
                  <span aria-hidden="true">↗</span>
                </a>
              ))}
            </div>
          </div>
        ) : null}
        <p className="tp-side-h"><span className="en">Learn</span>しくみを知る</p>
        <div className="tp-learn">
          {isJapan ? <Link className="link-arrow" href="/japan">日本予選のしくみ <Arrow /></Link> : null}
          <Link className="link-arrow" href="/format#events">大会の種類(大会システム) <Arrow /></Link>
        </div>
      </div>
    </div>
  );

  const fixture = liveFixtureOn();
  return (
    <SiteShell ctx={ctx} current="live" parent="/live/tournaments" leaf={t.short_name || name}>
      <section className="lh tp-head">
        <div className="wrap">
          <div className="lh-back ld"><BackToLive /></div>
          <p className="tp-k ld">
            <span className="en">Tournament</span>
            <StatusPill status={t.status === 'live' ? (live ? 'live' : 'upcoming') : t.status} />
            <span>{ST[t.status]}</span>
          </p>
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
            { id: 'schedule', label: '日程', badge: upcoming.length || undefined, title: '日程', live: upcoming.some((v) => v.status === 'live') },
            { id: 'results', label: '結果', badge: results.length || undefined, title: '結果' },
            { id: 'about', label: '大会について', title: '大会について' },
          ]}
        >
          {/* one element per panel (a fragment / array would be flattened into several children) */}
          <div>{bracketPanel}</div>
          <div>{schedulePanel}</div>
          <div>{resultsPanel}</div>
          <div>{aboutPanel}</div>
        </LiveTabs>
      </Section>
    </SiteShell>
  );
}
