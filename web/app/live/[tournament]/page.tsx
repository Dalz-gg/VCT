// /live/[tournament] — compact one-line header, then the bracket per stage right away (double / single elimination;
// group / swiss = standings + list), all matches by day, then the description / streams.
// ISR (30 s) + revalidatePath on admin saves; refreshes itself (Realtime + every 60 s) while the event is on.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteShell } from '@/components/layout/SiteShell';
import { Bracket } from '@/components/live/Bracket';
import { DayGroup, Empty, MatchRow, StatusPill, TeamMark } from '@/components/live/bits';
import { LiveCard } from '@/components/live/LiveCard';
import { LiveRefresher } from '@/components/live/LiveRefresher';
import { SoonPanel } from '@/components/ui/primitives';
import { SecHead, Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { roundsOf, standings } from '@/lib/live/bracket';
import { getTournamentPage, getTournamentSlugs } from '@/lib/live/data';
import { streamList } from '@/lib/live/streams';
import { dateRange, dayLabel, jstDay } from '@/lib/live/time';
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
      <SiteShell ctx={ctx} current="live" parent="/live" leaf="大会">
        <section className="hero hero--plain">
          <div className="wrap hero-inner">
            <span className="kicker">Tournament</span>
            <h1 className="th-title">トーナメント表</h1>
          </div>
        </section>
        <Section id="soon" tone="dark">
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
  const liveViews = views.filter((v) => v.status === 'live');
  const streams = streamList(t.stream_urls);
  const stages = stagesOf(t.stages, ms);
  const days: [string, typeof views][] = [];
  for (const v of views) {
    const k = v.start ? jstDay(v.start) : 'tbd';
    const g = days.find((x) => x[0] === k);
    if (g) g[1].push(v);
    else days.push([k, [v]]);
  }
  const name = tournamentName(t);

  return (
    <SiteShell ctx={ctx} current="live" parent="/live" leaf={t.short_name || name}>
      <section className="hero hero--plain th th--compact">
        <div className="wrap hero-inner th-row">
          <h1 className="th-title ld">{name}</h1>
          <ul className="th-facts ld" style={{ ['--i' as string]: 1 }}>
            <li><StatusPill status={t.status === 'live' ? (live ? 'live' : 'upcoming') : t.status} /> {ST[t.status]}</li>
            <li>{dateRange(t.start_date, t.end_date)}</li>
          </ul>
          {live || t.status === 'live' ? <LiveRefresher cls="ld" /> : null}
        </div>
      </section>

      {stages.length ? (
        stages.map(({ def, matches }, i) => {
          const elim = def.format === 'double_elim' || def.format === 'single_elim';
          const table = def.format === 'group' || def.format === 'swiss' ? standings(matches) : [];
          return (
            <Section
              key={def.key}
              id={`stage-${def.key}`}
              tone={i % 2 ? 'cream' : 'dark'}
              cls={`sec--tight${i === 0 ? ' th-first' : ''}`}
              labelledBy={elim}
              head={
                elim ? (
                  <div className="bk-head">
                    <h2 className="bk-title" id={`stage-${def.key}-h`}>
                      <span className="bk-title-t">{def.label}</span>
                      <span className="bk-title-k">{FORMAT_JP[def.format]}</span>
                    </h2>
                  </div>
                ) : (
                  <SecHead id={`stage-${def.key}`} kicker={FORMAT_JP[def.format] || 'Stage'} en="Stage" jp={def.label} />
                )
              }
            >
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
            </Section>
          );
        })
      ) : (
        <Section id="stages" tone="dark" cls="sec--tight">
          <Empty>試合はまだ登録されていません。</Empty>
        </Section>
      )}

      {liveViews.length ? (
        <Section id="now" tone="surface" cls="sec--tight" head={<SecHead id="now" kicker="Now Live" en="On Air" jp="配信中の試合" />}>
          <div className="lcs">
            {liveViews.map((m) => (
              <LiveCard key={m.id} m={m} stream={false} />
            ))}
          </div>
        </Section>
      ) : null}

      {ms.length ? (
        <Section id="days" tone={stages.length % 2 ? 'cream' : 'surface'} cls="sec--tight" head={<SecHead id="days" kicker="Schedule" en="By Day" jp="日程と結果" lead="時間は日本時間です。" />}>
          {days.map(([k, list]) => (
            <DayGroup key={k} label={k === 'tbd' ? '日程未定' : dayLabel(list[0].start)}>
              {list.map((m) => (
                <MatchRow key={m.id} m={m} now={now} showTournament={false} />
              ))}
            </DayGroup>
          ))}
        </Section>
      ) : null}

      <Section id="about" tone="dark" cls="sec--tight th-about" head={<SecHead id="about" kicker="About" en="Event" jp="大会について" />}>
        {t.name_ja ? <p className="th-en">{t.name}</p> : null}
        <ul className="th-facts">
          <li>{dateRange(t.start_date, t.end_date)}</li>
          {t.location ? <li>{t.location}</li> : null}
        </ul>
        {t.summary ? <p className="th-sum">{t.summary}</p> : null}
        {streams.length ? (
          <div className="btns th-streams">
            {streams.map((s) => (
              <a key={s.url} className="btn btn--sm" href={s.url} target="_blank" rel="noopener">
                {s.label} <span aria-hidden="true">↗</span>
              </a>
            ))}
          </div>
        ) : null}
        <div className="btns th-more">
          <Link className="btn" href="/live">← LIVE トップ</Link>
          {t.region === 'Japan' ? <Link className="btn" href="/japan">日本予選のしくみ</Link> : null}
        </div>
      </Section>
    </SiteShell>
  );
}
