// /live/tournaments — every tournament as a card (bracket teaser, progress, next match): 開催中 / これから / 終了.
// ISR (60 s).
import type { Metadata } from 'next';
import { SiteShell } from '@/components/layout/SiteShell';
import { FixtureNote, LiveHead } from '@/components/live/LiveHead';
import { TournamentTile } from '@/components/live/TournamentTile';
import { Empty } from '@/components/live/bits';
import { SoonPanel } from '@/components/ui/primitives';
import { Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { getTournamentList, getTournamentPage } from '@/lib/live/data';
import { liveFixtureOn } from '@/lib/live/fixture';
import { summarize } from '@/lib/live/group';
import type { Tournament } from '@/lib/live/types';
import { PageCtx } from '@/lib/page';

export const revalidate = 60;

export const metadata: Metadata = {
  title: '大会・トーナメント表',
  description: 'VCTの大会の一覧。トーナメント表・日程・結果は各大会のページで。',
};

const GROUPS: [Tournament['status'], string, string][] = [
  ['live', 'Now', '開催中'],
  ['upcoming', 'Upcoming', 'これから'],
  ['finished', 'Finished', '終了'],
];

export default async function TournamentsPage() {
  const [site, data] = await Promise.all([getSiteData(), getTournamentList()]);
  const ctx = new PageCtx('/live/tournaments', site);
  const now = Date.now();
  // matches for the bracket teasers (featured / live ones and the latest few; the rest show their summary)
  const withMatches = new Set(data.tournaments.filter((t) => t.status !== 'finished').slice(0, 8).map((t) => t.id));
  const pages = new Map(
    await Promise.all(data.tournaments.filter((t) => withMatches.has(t.id)).map(async (t) => [t.id, (await getTournamentPage(t.slug)).matches] as const)),
  );
  return (
    <SiteShell ctx={ctx} current="live">
      <LiveHead en="Events" back jp="大会・トーナメント表" lead={data.configured ? '大会を選ぶと、トーナメント表・日程・結果が見られます。' : '大会の情報は準備中です。'} />
      <FixtureNote on={liveFixtureOn()} />
      <Section id="events" tone="dark" cls="sec--tight lv-board">
        {!data.configured ? (
          <SoonPanel text="大会とトーナメント表は準備中です。" links={[['/japan', '日本予選へ'], ['/live', 'LIVE へ']]} />
        ) : data.tournaments.length ? (
          GROUPS.map(([st, en, jp]) => {
            const ts = data.tournaments.filter((t) => t.status === st);
            if (!ts.length) return null;
            return (
              <section key={st} className="tg" aria-labelledby={`tg-${st}`}>
                <h2 className="tg-h" id={`tg-${st}`}><span className="en">{en}</span>{jp}</h2>
                <div className="tgrid">
                  {ts.map((t, i) => {
                    const ms = pages.get(t.id) || [];
                    return <TournamentTile key={t.id} t={t} matches={ms} sum={summarize(ms, now)} d={i} />;
                  })}
                </div>
              </section>
            );
          })
        ) : (
          <Empty>大会はまだ登録されていません。</Empty>
        )}
      </Section>
    </SiteShell>
  );
}
