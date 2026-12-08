// /live/schedule — upcoming (and live) matches: day tabs (今日 / 明日 / 12/9 …, sticky under the sub-nav) +
// tournament filter, dark match cards in a grid (1 / 2 / 3 columns). Without JS every day is listed in order.
// ISR (30 s) + revalidatePath on admin saves; refreshes itself (Realtime + 60 s).
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/layout/SiteShell';
import { DayTabs, filterOptions } from '@/components/live/Boards';
import { TournamentFilter } from '@/components/live/Filter';
import { FixtureNote, LiveHead } from '@/components/live/LiveHead';
import { Empty } from '@/components/live/bits';
import { Arrow, SoonPanel } from '@/components/ui/primitives';
import { Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { getSchedule } from '@/lib/live/data';
import { matchView } from '@/lib/live/view';
import { PageCtx } from '@/lib/page';

export const revalidate = 30;

export const metadata: Metadata = {
  title: '日程',
  description: 'VCTのこれからの試合の日程(日本時間)。日付と大会で絞り込めます。',
};

export default async function SchedulePage() {
  const [site, data] = await Promise.all([getSiteData(), getSchedule()]);
  const ctx = new PageCtx('/live/schedule', site);
  const now = Date.now();
  const list = data.matches.map((m) => matchView(site, m, data.tournaments));
  return (
    <SiteShell ctx={ctx} current="live">
      <LiveHead en="Schedule" back jp="日程" lead={data.configured ? 'これからの試合。時間はすべて日本時間です。' : '日程は準備中です。'} refresh={data.configured} />
      <FixtureNote on={data.fixture} />
      <Section id="schedule" tone="dark" cls="sec--tight lv-board">
        {!data.configured ? (
          <SoonPanel text="試合の日程は準備中です。" links={[['/japan', '日本の今へ'], ['/live', 'LIVE へ']]} />
        ) : list.length ? (
          <TournamentFilter options={filterOptions(list)}>
            <DayTabs list={list} now={now} />
          </TournamentFilter>
        ) : (
          <Empty>
            予定されている試合はまだありません。
            <br />
            <Link className="link-arrow" href="/live/results">最近の結果を見る <Arrow /></Link>
          </Empty>
        )}
      </Section>
    </SiteShell>
  );
}
