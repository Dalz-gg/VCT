// /me/customize — 着せ替え: equip / take off owned items per kind with the card re-rendered live, and edit the
// one-line bio. Data from the community bot; offline / not set up → notice.
import type { Metadata } from 'next';
import { SiteShell } from '@/components/layout/SiteShell';
import { CustomizeView } from '@/components/member/CustomizeView';
import { BotNotice, MeGate, MeHero, memberBase } from '@/components/member/frame';
import { botContext, botInventory, botMe, isBotFail } from '@/lib/bot/client';

export const metadata: Metadata = { title: '着せ替え', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function CustomizePage() {
  const { ctx, v } = await memberBase('/me/customize');
  let body = MeGate({ v, next: '/me/customize', what: '持っているアイテムでプロフィールカードを着せ替えたり、自己紹介を書いたりできます。' });
  if (!body) {
    const bot = await botContext(v);
    if (isBotFail(bot)) body = <BotNotice fail={bot} />;
    else {
      const [inv, me] = await Promise.all([botInventory(bot), botMe(bot)]);
      if (!inv.ok) body = <BotNotice fail={inv} />;
      else if (!me.ok) body = <BotNotice fail={me} />;
      else {
        body = (
          <>
            {bot.fixture ? <p className="fixture-note mb-fx">DEV_BOT_FIXTURE：開発用のサンプルです(本番ビルドでは無効)。</p> : null}
            <CustomizeView items={inv.data.items} equipped={inv.data.equipped} bio={me.data.member.bio} />
          </>
        );
      }
    }
  }
  return (
    <SiteShell ctx={ctx} current="community" solidHead drawers={false}>
      <MeHero en="Customize" jp="着せ替え" lead="持っているアイテムを選ぶと、すぐにプロフィールカードに反映されます。" />
      <section className="sec sec--dark sec--tight mb-sec">
        <div className="wrap">{body}</div>
      </section>
    </SiteShell>
  );
}
