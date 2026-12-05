// /live — NOW LIVE (stream + score), 今日・これから (JST, countdown), 最近の結果, featured tournaments.
// ISR (revalidate 30 s) + revalidatePath('/live') on every admin save / ingest; the page refreshes itself
// (Supabase Realtime on matches / match_maps, polling every 30 s as a fallback). Without env: 「準備中」.
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/layout/SiteShell';
import { DayGroup, Empty, MatchRow } from '@/components/live/bits';
import { LiveCard } from '@/components/live/LiveCard';
import { LiveRefresher } from '@/components/live/LiveRefresher';
import { TournamentCard } from '@/components/live/TournamentCard';
import { SoonPanel } from '@/components/ui/primitives';
import { SecHead, Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { getLiveOverview } from '@/lib/live/data';
import { dayLabel, jstDay } from '@/lib/live/time';
import { matchView, type MatchView } from '@/lib/live/view';
import { PageCtx } from '@/lib/page';

export const revalidate = 30;

export const metadata: Metadata = {
  title: 'LIVE・試合',
  description: '配信中のVCTの試合、今日の日程(日本時間)、最近の結果、トーナメント表。',
};

function byDay(list: MatchView[]) {
  const out: [string, MatchView[]][] = [];
  for (const m of list) {
    const k = m.start ? jstDay(m.start) : 'tbd';
    const g = out.find((x) => x[0] === k);
    if (g) g[1].push(m);
    else out.push([k, [m]]);
  }
  return out;
}

export default async function LivePage() {
  const [site, ov] = await Promise.all([getSiteData(), getLiveOverview()]);
  const ctx = new PageCtx('/live', site);
  const now = Date.now();
  const v = (list: typeof ov.live) => list.map((m) => matchView(site, m, ov.tournaments));
  const live = v(ov.live);
  const upcoming = v(ov.upcoming);
  const recent = v(ov.recent);
  const today = jstDay(new Date(now).toISOString());
  const next = upcoming.find((m) => m.start && Date.parse(m.start) > now);

  const hero = (
    <section className="hero hero--plain live-hero">
      <div className="wrap hero-inner">
        <span className="kicker ld">Live</span>
        <h1 className="hero-title ld" style={{ ['--i' as string]: 1 }}>LIVE</h1>
        <p className="hero-lead ld" style={{ ['--i' as string]: 2 }}>
          {ov.configured ? '配信中の試合・日程・結果。時間は日本時間です。' : 'ライブ速報は準備中です。'}
        </p>
        {ov.configured ? <LiveRefresher /> : null}
      </div>
    </section>
  );

  if (!ov.configured) {
    return (
      <SiteShell ctx={ctx} current="live">
        {hero}
        <Section id="soon" tone="dark">
          <SoonPanel text="試合の速報・日程・結果は準備中です。それまでは日本予選のページで日程を確認できます。" links={[['/japan', '日本予選へ'], ['/news', 'ニュース一覧']]} />
        </Section>
      </SiteShell>
    );
  }

  return (
    <SiteShell ctx={ctx} current="live">
      {hero}
      {ov.fixture ? <p className="fixture-note wrap">DEV_LIVE_FIXTURE=1：開発用のサンプルデータです(本番ビルドでは無効)。</p> : null}

      <Section id="now" tone="dark" cls="sec--tight live-now" head={<SecHead id="now" kicker="Now Live" en="On Air" jp="配信中の試合" />}>
        {live.length ? (
          <div className="lcs">
            {live.map((m, i) => (
              // 先頭の試合だけ自動再生(ミュート)。複数の配信が同時に流れないように。
              <LiveCard key={m.id} m={m} autoload={i === 0} />
            ))}
          </div>
        ) : (
          <Empty>
            いま配信中の試合はありません。
            {next ? (
              <>
                <br />
                次は <Link href={next.href}>{dayLabel(next.start)} {next.tbd ? '' : new Date(next.start!).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' })} {next.t1.name} 対 {next.t2.name}</Link> です。
              </>
            ) : null}
          </Empty>
        )}
      </Section>

      <Section id="schedule" tone="cream" cls="sec--tight" head={<SecHead id="schedule" kicker="Schedule" en="Up Next" jp="今日・これから" />}>
        {upcoming.length ? (
          byDay(upcoming).map(([k, list]) => (
            <DayGroup key={k} label={k === today ? `今日 ${dayLabel(list[0].start)}` : k === 'tbd' ? '日程未定' : dayLabel(list[0].start)}>
              {list.map((m) => (
                <MatchRow key={m.id} m={m} now={now} />
              ))}
            </DayGroup>
          ))
        ) : (
          <Empty>予定されている試合はまだありません。</Empty>
        )}
      </Section>

      <Section id="results" tone="dark" cls="sec--tight" head={<SecHead id="results" kicker="Results" en="Results" jp="最近の結果" />}>
        {recent.length ? (
          <ul className="mrows">
            {recent.map((m) => (
              <MatchRow key={m.id} m={m} now={now} showDate />
            ))}
          </ul>
        ) : (
          <Empty>結果はまだありません。</Empty>
        )}
      </Section>

      {ov.featured.length ? (
        <Section id="events" tone="surface" cls="sec--tight" head={<SecHead id="events" kicker="Events" en="Brackets" jp="大会とトーナメント表" />}>
          <div className="grid grid--3">
            {ov.featured.map((t, i) => (
              <TournamentCard key={t.id} t={t} d={i} />
            ))}
          </div>
        </Section>
      ) : null}
    </SiteShell>
  );
}
