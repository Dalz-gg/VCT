// /live — the hub: 「今やってる試合」 (NOW LIVE stage: score, maps, stream; tabs when several) or, with nothing live,
// the NEXT MATCH stage (JST start, flip countdown); 「この後の試合」 as a horizontal row; then the ways on: each
// featured tournament (bracket teaser), 日程 and 結果. No full bracket / schedule / results here (they have their
// own pages). ISR (30 s) + revalidatePath('/live') on every admin save / ingest; refreshes itself (Realtime + 60 s).
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/layout/SiteShell';
import { FixtureNote, LiveHead } from '@/components/live/LiveHead';
import { LiveTabs } from '@/components/live/LiveTabs';
import { MatchCard } from '@/components/live/MatchCard';
import { LiveStage, NextStage } from '@/components/live/StageCard';
import { TournamentTile } from '@/components/live/TournamentTile';
import { TeamMark } from '@/components/live/bits';
import { Arrow, Go, SoonPanel } from '@/components/ui/primitives';
import { SecHead, Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { getLiveOverview, getSchedule, getTournamentPage } from '@/lib/live/data';
import { countWithin, summarize } from '@/lib/live/group';
import { dayLabel, shortWhen } from '@/lib/live/time';
import { matchView, teamHero, type MatchView } from '@/lib/live/view';
import { PageCtx } from '@/lib/page';

export const revalidate = 30;

export const metadata: Metadata = {
  title: 'LIVE・試合',
  description: 'いま配信中のVCTの試合と次の試合(日本時間)。日程・結果・トーナメント表へ。',
};

export default async function LivePage() {
  const [site, ov, sched] = await Promise.all([getSiteData(), getLiveOverview(), getSchedule()]);
  const ctx = new PageCtx('/live', site);
  const now = Date.now();

  if (!ov.configured) {
    return (
      <SiteShell ctx={ctx} current="live">
        <LiveHead en="Live" jp="LIVE・試合" lead="ライブ速報は準備中です。" />
        <Section id="soon" tone="dark" cls="sec--tight">
          <SoonPanel text="試合の速報・日程・結果は準備中です。それまでは日本予選のページで日程を確認できます。" links={[['/japan', '日本予選へ'], ['/news', 'ニュース一覧']]} />
        </Section>
      </SiteShell>
    );
  }

  const v = (list: typeof ov.live) => list.map((m) => matchView(site, m, ov.tournaments));
  const live = v(ov.live);
  const upcoming = v(ov.upcoming).filter((m) => !m.start || Date.parse(m.start) > now - 3600e3);
  const recent = v(ov.recent);
  const next = live.length ? null : upcoming.find((m) => m.start && Date.parse(m.start) > now) || upcoming[0] || null;
  const bracketOf = (m: MatchView) => (m.tournament ? `/live/${m.tournament.slug}` : null);
  // team hero images used as stage backgrounds → credits
  for (const m of next ? [next] : live) for (const t of [m.t1, m.t2]) ctx.credit(teamHero(site, t.slug)?.credit);

  // ------------------------------------------------------------ stage
  let stage;
  if (live.length > 1) {
    stage = (
      <LiveTabs
        variant="seg"
        label="配信中の試合"
        items={live.map((m) => ({ id: `live-${m.id}`, label: <>{m.t1.short} <i className="vs">vs</i> {m.t2.short}</>, title: `${m.t1.name} 対 ${m.t2.name}`, live: true }))}
      >
        {live.map((m, i) => (
          // 先頭の試合だけ自動再生(ミュート)。複数の配信が同時に流れないように。
          <LiveStage key={m.id} m={m} autoload={i === 0} bracketHref={bracketOf(m)} />
        ))}
      </LiveTabs>
    );
  } else if (live.length) {
    stage = <LiveStage m={live[0]} bracketHref={bracketOf(live[0])} />;
  } else if (next) {
    stage = <NextStage m={next} now={now} bracketHref={bracketOf(next)} />;
  } else {
    stage = (
      <div className="hub-none">
        <p className="hub-none-t">いま配信中の試合と、予定されている試合はありません。</p>
        <div className="btns">
          <Link className="btn btn--sm" href="/live/results">最近の結果 <Arrow /></Link>
          <Link className="btn btn--sm" href="/live/tournaments">大会の一覧 <Arrow /></Link>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------ after this
  const after = upcoming.filter((m) => m.id !== next?.id).slice(0, 8);

  // ------------------------------------------------------------ ways on
  const featured = ov.featured.slice(0, 3);
  const pages = await Promise.all(featured.map((t) => getTournamentPage(t.slug)));
  const tiles = featured.map((t, i) => {
    const ms = pages[i].matches;
    return <TournamentTile key={t.id} t={t} matches={ms} sum={summarize(ms, now)} d={i} big={i === 0} />;
  });
  const week = countWithin(sched.matches, now, 7);
  const nextAny = sched.matches.find((m) => m.status === 'upcoming' && m.start_time && Date.parse(m.start_time) > now);
  const last = recent[0];

  return (
    <SiteShell ctx={ctx} current="live">
      <LiveHead
        en="Live"
        jp={live.length ? '配信中の試合' : '次の試合'}
        lead={live.length ? `${live.length}試合が配信中です。時間は日本時間。` : 'いま配信中の試合はありません。時間は日本時間。'}
        refresh
        cls="lh--hub"
      />
      <FixtureNote on={ov.fixture} />

      <section className="hub-stage" aria-label={live.length ? '配信中の試合' : '次の試合'}>
        <div className="wrap">{stage}</div>
      </section>

      {after.length ? (
        <Section
          id="after"
          tone="surface"
          cls="sec--tight hub-after"
          head={
            <div className="sec-head-row">
              <SecHead id="after" kicker="Up Next" en="Coming Up" jp="この後の試合" />
              <Link className="link-arrow rv" href="/live/schedule">日程をすべて見る <Arrow /></Link>
            </div>
          }
        >
          <div className="hrow" role="region" aria-label="この後の試合(横にスクロールできます)" tabIndex={0}>
            {after.map((m, i) => (
              <MatchCard key={m.id} m={m} now={now} showDate d={i} cls="rv" />
            ))}
            <Link className="hrow-more rv" href="/live/schedule" style={{ ['--d' as string]: after.length }}>
              <span className="en">Schedule</span>
              日程をすべて見る
              <Go />
            </Link>
          </div>
        </Section>
      ) : null}

      <Section id="explore" tone="dark" cls="sec--tight hub-nav-sec" head={<SecHead id="explore" kicker="Explore" en="Events & More" jp="大会・日程・結果" />}>
        <div className="hub-nav">
          {tiles[0] ?? null}
          <div className="hn-pair">
            <Link className="card hn hn--schedule rv" href="/live/schedule" style={{ ['--d' as string]: 1 }}>
              <span className="hn-en en">Schedule</span>
              <span className="hn-jp">日程</span>
              <span className="hn-big"><b>{week}</b><small>試合</small></span>
              <span className="hn-sub">今週(7日以内)の試合{nextAny ? <><br />次は {shortWhen(nextAny.start_time, nextAny.time_tbd)}</> : null}</span>
              <Go />
            </Link>
            <Link className="card hn hn--results rv" href="/live/results" style={{ ['--d' as string]: 2 }}>
              <span className="hn-en en">Results</span>
              <span className="hn-jp">結果</span>
              {last ? (
                <>
                  <span className="hn-res">
                    <TeamMark t={last.t1} size="sm" />
                    <b className={last.winner === 1 ? 'w' : undefined}>{last.s1 ?? 0}</b>
                    <i>-</i>
                    <b className={last.winner === 2 ? 'w' : undefined}>{last.s2 ?? 0}</b>
                    <TeamMark t={last.t2} size="sm" />
                  </span>
                  <span className="hn-sub">最新の結果 {dayLabel(last.start)}<br />{last.t1.short} 対 {last.t2.short}</span>
                </>
              ) : (
                <span className="hn-sub">結果はまだありません</span>
              )}
              <Go />
            </Link>
          </div>
          {tiles.slice(1)}
        </div>
        <p className="hub-all rv">
          <Link className="link-arrow" href="/live/tournaments">すべての大会 <Arrow /></Link>
        </p>
      </Section>
    </SiteShell>
  );
}
