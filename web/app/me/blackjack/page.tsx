// /me/blackjack — FP blackjack against the bot's dealer (the same game as Discord's /blackjack). The bot deals and
// settles; the table only animates. Bot offline / not a member → the shared notice.
import type { Metadata } from 'next';
import { SiteShell } from '@/components/layout/SiteShell';
import { BlackjackTable } from '@/components/member/BlackjackTable';
import { BotNotice, MeGate, MeHero, memberBase } from '@/components/member/frame';
import { WalletProvider } from '@/components/member/wallet';
import { botBlackjack, botContext, isBotFail } from '@/lib/bot/client';

export const metadata: Metadata = { title: 'ブラックジャック', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function BlackjackPage() {
  const { ctx, v } = await memberBase('/me/blackjack');
  let body = MeGate({ v, next: '/me/blackjack', what: 'Discord サーバーの FP でブラックジャックを遊べます。' });
  if (!body) {
    const bot = await botContext(v);
    const table = isBotFail(bot) ? bot : await botBlackjack(bot);
    if (!table.ok) {
      body = <BotNotice fail={table} />;
    } else {
      body = (
        <>
          {!isBotFail(bot) && bot.fixture ? <p className="fixture-note mb-fx">DEV_BOT_FIXTURE：開発用のサンプルです(本番ビルドでは無効)。</p> : null}
          <WalletProvider initial={table.data.balance}>
            <BlackjackTable initial={table.data} />
          </WalletProvider>
        </>
      );
    }
  }
  return (
    <SiteShell ctx={ctx} current="community" solidHead drawers={false}>
      <MeHero en="Blackjack" jp="ブラックジャック" lead="FAN Point(FP)を賭けてディーラーと勝負。Discord の /blackjack と同じゲームです。" />
      <section className="sec sec--dark mb-sec bj-sec">
        <div className="wrap">{body}</div>
      </section>
    </SiteShell>
  );
}
