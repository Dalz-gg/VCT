// /me/shop — the community bot's shop (backgrounds, fonts, titles, theme colours) for the signed-in member: browse by
// kind, try an item on (the bot renders the card with it), buy with confirmation. Bot offline / not set up → notice.
import type { Metadata } from 'next';
import { SiteShell } from '@/components/layout/SiteShell';
import { BotNotice, MeGate, MeHero, memberBase } from '@/components/member/frame';
import { ShopView } from '@/components/member/ShopView';
import { WalletProvider } from '@/components/member/wallet';
import { botContext, botShop, isBotFail } from '@/lib/bot/client';

export const metadata: Metadata = { title: 'ショップ', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function ShopPage() {
  const { ctx, v } = await memberBase('/me/shop');
  let body = MeGate({ v, next: '/me/shop', what: 'Discord サーバーの FP で、プロフィールカードの背景・フォント・称号・テーマカラーを買えます。' });
  if (!body) {
    const bot = await botContext(v);
    const shop = isBotFail(bot) ? bot : await botShop(bot);
    if (!shop.ok) {
      body = <BotNotice fail={shop} />;
    } else {
      body = (
        <>
          {!isBotFail(bot) && bot.fixture ? <p className="fixture-note mb-fx">DEV_BOT_FIXTURE：開発用のサンプルです(本番ビルドでは無効)。</p> : null}
          <WalletProvider initial={shop.data.dp}>
            <ShopView items={shop.data.items} kinds={shop.data.kinds} wallet={shop.data.wallet} />
          </WalletProvider>
        </>
      );
    }
  }
  return (
    <SiteShell ctx={ctx} current="community" solidHead drawers={false}>
      <MeHero en="Shop" jp="ショップ" lead="FAN Point(FP)でプロフィールカードのアイテムを買えます。選ぶと試着できます。" />
      <section className="sec sec--dark sec--tight mb-sec">
        <div className="wrap">{body}</div>
      </section>
    </SiteShell>
  );
}
