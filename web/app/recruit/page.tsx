// /recruit — Discord's ランク募集 (rank recruitment, cogs/valo.py in the bot) on the site: who is looking for a duo / trio /
// full party, their ranks, and a join button for signed-in server members that opens the VC. Names are only shown to
// signed-in members; everyone else sees ranks and counts.
import type { Metadata } from 'next';
import { SiteShell } from '@/components/layout/SiteShell';
import { MeHero, memberBase } from '@/components/member/frame';
import { RecruitBoard } from '@/components/recruit/RecruitBoard';
import { botContext, botRecruits, isBotFail } from '@/lib/bot/client';
import type { RecruitList } from '@/lib/bot/recruits';
import { COMMUNITY } from '@/lib/site';

export const metadata: Metadata = {
  title: 'ランク募集',
  description: 'VCT FAN の Discord サーバーで募集中の VALORANT ランク(デュオ・トリオ・フルパ)。ログインするとサイトから参加できます。',
};
export const dynamic = 'force-dynamic';

export default async function RecruitPage() {
  const { ctx, v } = await memberBase('/recruit');
  const bot = await botContext(v);
  const member = !isBotFail(bot);
  const r = member ? await botRecruits(bot) : await botRecruits(null);
  const initial: RecruitList & { member: boolean } = r.ok ? { ...r.data, member } : { recruits: [], register_url: null, offline: true, member };
  const fixture = member && bot.fixture;
  return (
    <SiteShell ctx={ctx} current="community" solidHead>
      <MeHero
        back={false}
        en="Rank Recruit"
        jp="ランク募集"
        lead="Discord サーバーで募集中のランク。ログインすると、ここから参加して VC に入れます。"
      />
      <section className="sec sec--dark rc-sec">
        <div className="wrap">
          {fixture ? <p className="fixture-note">DEV_BOT_FIXTURE：開発用のサンプルです(本番ビルドでは無効)。</p> : null}
          <RecruitBoard initial={initial} signedIn={!!v} invite={COMMUNITY.discord} fixture={!!fixture} />
        </div>
      </section>
    </SiteShell>
  );
}
