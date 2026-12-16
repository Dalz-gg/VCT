// /me/data — the member's own data: 30-day activity (messages / voice / emoji / XP / FP per JST day), emoji records, FP history, recent
// events, prediction record and pending picks — live from the community bot (achievements: /me/achievements). While
// the bot is offline: a notice plus the last synced prediction record.
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/layout/SiteShell';
import { ActivityChart } from '@/components/member/ActivityChart';
import { Events, Ledger, PredictionsLive, Summary30 } from '@/components/member/DataBlocks';
import { EmojiBoard } from '@/components/member/EmojiBoard';
import { BotNotice, loadBotMe, MeGate, MeHero, memberBase } from '@/components/member/frame';
import { Predictions } from '@/components/member/Snapshot';
import { botHistory } from '@/lib/bot/client';
import { getMyCommunity } from '@/lib/community/data';

export const metadata: Metadata = { title: 'マイデータ', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

function Block({ id, en, jp, children, aside }: { id: string; en: string; jp: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="cm-block mb-block" id={id} aria-labelledby={`${id}-h`}>
      <div className="cm-block-head">
        <h2 className="mb-block-h" id={`${id}-h`}><span className="en">{en}</span>{jp}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export default async function DataPage() {
  const { ctx, v } = await memberBase('/me/data');
  let body = MeGate({ v, next: '/me/data', what: 'FP の履歴、毎日の活動のグラフ、絵文字の記録、試合予想の成績を見られます。' });
  if (!body && v) {
    const bot = await loadBotMe(v);
    const hist = bot.ok ? await botHistory(bot.ctx, 30) : null;
    if (bot.ok) {
      const me = bot.me;
      body = (
        <>
          {bot.ctx.fixture ? <p className="fixture-note mb-fx">DEV_BOT_FIXTURE：開発用のサンプルです(本番ビルドでは無効)。</p> : null}
          {hist && hist.ok ? (
            <>
              <Block id="activity" en="Activity" jp="30日間の活動">
                <Summary30 h={hist.data} />
                {hist.data.daily.length ? <ActivityChart daily={hist.data.daily} /> : <p className="cm-empty">日別の記録はこれから貯まります。</p>}
              </Block>
              {hist.data.emojis ? (
                <Block id="emoji" en="Emoji" jp="絵文字の記録">
                  <EmojiBoard summary={hist.data.emojis} daily={hist.data.daily} />
                </Block>
              ) : null}
              <div className="mb-two">
                <Block id="fp" en="FP History" jp="FP の履歴">
                  <Ledger h={hist.data} />
                </Block>
                <Block id="events" en="Timeline" jp="最近の出来事">
                  <Events events={hist.data.events} />
                </Block>
              </div>
            </>
          ) : hist && !hist.ok ? (
            <p className="cm-empty">活動の記録を読み込めませんでした。しばらくしてから開き直してください。</p>
          ) : null}
          <Block id="predictions" en="Predictions" jp="試合予想">
            <PredictionsLive p={me.predictions} picks={me.active_picks} />
          </Block>
        </>
      );
    } else {
      const c = await getMyCommunity(v);
      body = (
        <>
          <BotNotice fail={bot} snapshot={!!c.self} />
          {c.self ? (
            <>
              <Predictions self={c.self} />
            </>
          ) : (
            <p className="cm-empty mb-gap">まだ表示できるデータがありません。<Link href="/me">マイページへ</Link></p>
          )}
        </>
      );
    }
  }
  return (
    <SiteShell ctx={ctx} current="community" solidHead drawers={false}>
      <MeHero en="My Data" jp="マイデータ" lead="Discord サーバーでの活動を、グラフと記録で振り返れます。" />
      <section className="sec sec--dark mb-sec">
        <div className="wrap">{body}</div>
      </section>
    </SiteShell>
  );
}
