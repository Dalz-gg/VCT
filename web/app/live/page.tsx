// /live — the hub: 「今やってる試合」 (NOW LIVE stage: score, maps, stream; tabs when several) or, with nothing live,
// the NEXT MATCH stage (JST start, flip countdown); then the ways on: each
// featured tournament (bracket teaser), 日程 and 結果. No full bracket / schedule / results here (they have their
// own pages). ISR (30 s) + revalidatePath('/live') on every admin save / ingest; refreshes itself (Realtime + 60 s).
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/layout/SiteShell';
import { FixtureNote, LiveHead } from '@/components/live/LiveHead';
import { LiveTabs } from '@/components/live/LiveTabs';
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

/** Dated matches first (soonest after now, then ones that already passed their start), undated last. */
const soonest = (now: number) => (a: MatchView, b: MatchView) => {
  const ka = a.start ? Date.parse(a.start) : Infinity;
  const kb = b.start ? Date.parse(b.start) : Infinity;
  const fa = ka > now ? 0 : ka === Infinity ? 2 : 1;
  const fb = kb > now ? 0 : kb === Infinity ? 2 : 1;
  return fa - fb || ka - kb;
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
          <SoonPanel text="試合の速報・日程・結果は準備中です。それまでは日本のページで今の状況を確認できます。" links={[['/japan', '日本の今へ'], ['/news', 'ニュース一覧']]} />
        </Section>
      </SiteShell>
    );
  }

  const v = (list: typeof ov.live) => list.map((m) => matchView(site, m, ov.tournaments));
  const live = v(ov.live);
  const upcoming = v(ov.upcoming).filter((m) => !m.start || Date.parse(m.start) > now - 3600e3);
  const recent = v(ov.recent);
  // The next match of every tournament that has nothing live right now (soonest first), so two events running
  // side by side (e.g. Red Bull Home Ground and the Pacific Kickoff qualifier) both show up top.
  const liveT = new Set(live.map((m) => m.tournament?.slug ?? ''));
  const nexts: MatchView[] = [];
  for (const m of [...upcoming].sort(soonest(now))) {
    const k = m.tournament?.slug ?? '';
    if (liveT.has(k) || nexts.some((x) => (x.tournament?.slug ?? '') === k)) continue;
    nexts.push(m);
  }
  const stageMs = [...live, ...nexts];
  const bracketOf = (m: MatchView) => (m.tournament ? `/live/${m.tournament.slug}` : null);
  // team hero images used as stage backgrounds → credits
  for (const m of stageMs) for (const t of [m.t1, m.t2]) ctx.credit(teamHero(site, t.slug)?.credit);

  // ------------------------------------------------------------ stage
  // Tab label: the tournament's short name when it names one match only, else the two teams.
  const tName = (m: MatchView) => m.tournament?.name ?? '';
  const label = (m: MatchView) =>
    tName(m) && stageMs.filter((x) => tName(x) === tName(m)).length === 1 ? tName(m) : <>{m.t1.short} <i className="vs">vs</i> {m.t2.short}</>;
  const panel = (m: MatchView, i: number) =>
    m.status === 'live' ? (
      // 先頭の試合だけ自動再生(ミュート)。複数の配信が同時に流れないように。
      <LiveStage key={m.id} m={m} autoload={i === 0} bracketHref={bracketOf(m)} />
    ) : (
      <NextStage key={m.id} m={m} now={now} bracketHref={bracketOf(m)} />
    );
  const stageLabel = live.length ? (nexts.length ? '配信中の試合・次の試合' : '配信中の試合') : '次の試合';
  let stage;
  if (stageMs.length > 1) {
    stage = (
      <LiveTabs
        variant="seg"
        label={stageLabel}
        items={stageMs.map((m) => ({
          id: `${m.status === 'live' ? 'live' : 'next'}-${m.id}`,
          label: label(m),
          title: `${m.status === 'live' ? '配信中' : '次の試合'}：${tName(m) ? `${tName(m)} ` : ''}${m.t1.name} 対 ${m.t2.name}`,
          live: m.status === 'live',
        }))}
      >
        {stageMs.map(panel)}
      </LiveTabs>
    );
  } else if (stageMs.length) {
    stage = panel(stageMs[0], 0);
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
        lead={
          (live.length ? `${live.length}試合が配信中です。` : 'いま配信中の試合はありません。') +
          (nexts.length > 1 || (live.length && nexts.length) ? '大会ごとの次の試合はタブで切り替えられます。' : '') +
          '時間は日本時間。'
        }
        refresh
        cls="lh--hub"
      />
      <FixtureNote on={ov.fixture} />

      <section className="hub-stage" aria-label={stageLabel}>
        <div className="wrap">{stage}</div>
      </section>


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
