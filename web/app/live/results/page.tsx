// /live/results — finished matches, newest first: tournament filter + date groups of dark result cards (winner
// emphasised, map score pills, VOD). The first days show at once, the rest behind 「もっと見る」 (all shown without JS).
// ISR (30 s) + revalidatePath on admin saves.
import type { Metadata } from 'next';
import { SiteShell } from '@/components/layout/SiteShell';
import { DayGroups, filterOptions } from '@/components/live/Boards';
import { ShowMore, TournamentFilter } from '@/components/live/Filter';
import { FixtureNote, LiveHead } from '@/components/live/LiveHead';
import { Empty } from '@/components/live/bits';
import { SoonPanel } from '@/components/ui/primitives';
import { Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { getResults } from '@/lib/live/data';
import { groupByDay } from '@/lib/live/group';
import { matchView } from '@/lib/live/view';
import { PageCtx } from '@/lib/page';

export const revalidate = 30;

export const metadata: Metadata = {
  title: '結果',
  description: 'VCTの試合結果(新しい順)。マップごとのスコアとアーカイブ(VOD)。',
};

/** matches shown before 「もっと見る」 (whole days) */
const FIRST = 12;

export default async function ResultsPage() {
  const [site, data] = await Promise.all([getSiteData(), getResults()]);
  const ctx = new PageCtx('/live/results', site);
  const now = Date.now();
  const list = data.matches.map((m) => matchView(site, m, data.tournaments));
  // split on a day boundary after ~FIRST matches
  let cut = 0;
  for (const g of groupByDay(list, (m) => m.start)) {
    if (cut >= FIRST) break;
    cut += g.items.length;
  }
  const head = list.slice(0, cut);
  const rest = list.slice(cut);
  return (
    <SiteShell ctx={ctx} current="live">
      <LiveHead en="Results" back jp="結果" lead={data.configured ? '終わった試合を新しい順に。時間は日本時間です。' : '結果は準備中です。'} />
      <FixtureNote on={data.fixture} />
      <Section id="results" tone="dark" cls="sec--tight lv-board">
        {!data.configured ? (
          <SoonPanel text="試合結果は準備中です。" links={[['/live', 'LIVE へ']]} />
        ) : list.length ? (
          <TournamentFilter options={filterOptions(list)}>
            <DayGroups list={head} now={now} />
            {rest.length ? (
              <ShowMore label={`もっと見る(あと${rest.length}試合)`}>
                <DayGroups list={rest} now={now} startIdx={100} />
              </ShowMore>
            ) : null}
          </TournamentFilter>
        ) : (
          <Empty>結果はまだありません。</Empty>
        )}
      </Section>
    </SiteShell>
  );
}
