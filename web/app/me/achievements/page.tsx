// /me/achievements — the member's achievements by category: category tiles (unlocked / total) and the selected
// category's achievements with progress, live from the community bot. While the bot is offline: a notice plus the last
// synced snapshot (unlocked ones; with the cached catalog also the locked ones and totals).
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/layout/SiteShell';
import { AchievementExplorer } from '@/components/member/AchievementExplorer';
import { BotNotice, loadBotMe, MeGate, MeHero, memberBase } from '@/components/member/frame';
import { botCatalog } from '@/lib/bot/client';
import { categoriesFromBot, categoriesFromSnapshot } from '@/lib/community/achievements';
import { getMyCommunity } from '@/lib/community/data';

export const metadata: Metadata = { title: '実績', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AchievementsPage() {
  const { ctx, v } = await memberBase('/me/achievements');
  let body = MeGate({ v, next: '/me/achievements', what: 'Discord サーバーでの実績の解除状況と進み具合を、カテゴリーごとに見られます。' });
  if (!body && v) {
    const bot = await loadBotMe(v);
    if (bot.ok) {
      body = (
        <>
          {bot.ctx.fixture ? <p className="fixture-note mb-fx">DEV_BOT_FIXTURE：開発用のサンプルです(本番ビルドでは無効)。</p> : null}
          <AchievementExplorer cats={categoriesFromBot(bot.me.achievements, bot.me.categories)} />
        </>
      );
    } else {
      const [c, catalog] = await Promise.all([getMyCommunity(v), botCatalog()]);
      body = (
        <>
          <BotNotice fail={bot} snapshot={!!c.self} />
          {c.self ? (
            <div className="mb-gap">
              <AchievementExplorer
                cats={categoriesFromSnapshot(c.self.achievements, catalog)}
                note="最後に同期したときの解除状況です。進み具合は BOT が動いているときに表示されます。"
              />
            </div>
          ) : (
            <p className="cm-empty mb-gap">まだ表示できる実績がありません。<Link href="/me">マイページへ</Link></p>
          )}
        </>
      );
    }
  }
  return (
    <SiteShell ctx={ctx} current="community" solidHead drawers={false}>
      <MeHero en="Achievements" jp="実績" lead="カテゴリーを選ぶと、その実績と進み具合を見られます。" />
      <section className="sec sec--dark mb-sec">
        <div className="wrap">{body}</div>
      </section>
    </SiteShell>
  );
}
