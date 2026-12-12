// /community — community ranking from the Discord bot's stats: レベル / FP / 予想的中率 / 連続的中 tabs.
// Only members who logged in to VCT FAN with Discord and keep 「ランキングに表示する」 on are listed (community_ranking
// view). ISR (60 s) + revalidatePath('/community') after each bot sync. Never crashes: before setup-0009.sql or
// without Supabase it shows an empty state.
import type { Metadata } from 'next';
import Link from 'next/link';
import { BOARDS, n, RankList, SyncTime } from '@/components/community/bits';
import { SiteShell } from '@/components/layout/SiteShell';
import { LiveHead } from '@/components/live/LiveHead';
import { IconDiscord } from '@/components/ui/icons';
import { Section } from '@/components/ui/sections';
import { getCommunityBoard } from '@/lib/community/data';
import { BOARD_LIMIT, MIN_PICKS, rankBoard } from '@/lib/community/ranking';
import { getSiteData } from '@/lib/data';
import { PageCtx } from '@/lib/page';
import { COMMUNITY } from '@/lib/site';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'コミュニティランキング',
  description: 'VCT FAN の Discord サーバーのランキング。レベル・FP・試合予想の的中率と連続的中。',
};

export default async function CommunityPage() {
  const [site, board] = await Promise.all([getSiteData(), getCommunityBoard()]);
  const ctx = new PageCtx('/community', site);
  const boards = BOARDS.map((b) => ({ ...b, rows: rankBoard(board.members, b.key, BOARD_LIMIT) }));

  const howTo = (
    <div className="cm-howto">
      <p>
        ランキングに載るのは、<b>VCT FAN に Discord でログインし、マイページの「ランキングに表示する」がオンの人だけ</b>です。
        サーバーにいるだけの人の名前やアイコンは、このページには出ません。
      </p>
      <p>名前を押すと、その人のプロフィール(レベル・予想の成績・実績)を見られます。</p>
      <div className="btns">
        <Link className="btn btn--sm" href="/me">マイページで設定 <span className="arrow" aria-hidden="true">→</span></Link>
        <a className="btn btn--sm" href={COMMUNITY.discord} rel="noopener">
          <IconDiscord size={16} />
          Discord サーバーに参加
        </a>
      </div>
    </div>
  );

  let body;
  if (board.state === 'off' || board.state === 'missing') {
    body = (
      <div className="soon">
        <span className="en">Coming Soon</span>
        <p>コミュニティランキングは準備中です。</p>
      </div>
    );
  } else if (board.state === 'error') {
    body = <p className="live-empty">ランキングを読み込めませんでした。しばらくしてから開き直してください。</p>;
  } else if (board.state === 'empty') {
    body = <p className="live-empty">まだランキングに載っている人がいません。Discord でログインすると、ここに名前が並びます。</p>;
  } else {
    body = (
      <div className="tabs cm-tabs">
        <nav className="tab-list" aria-label="ランキングの種類">
          {boards.map((b) => (
            <a key={b.key} className="tab" href={`#${b.key}`}>
              <span className="en">{b.en}</span>
              {b.jp}
            </a>
          ))}
        </nav>
        {boards.map((b) => (
          <section key={b.key} className="tab-panel" id={b.key} aria-label={`${b.jp}のランキング`}>
            <h2 className="panel-title panel-title--tabbed"><span className="en">{b.en}</span>{b.jp}</h2>
            <p className="cm-lead">{b.lead}</p>
            {b.rows.length ? (
              <RankList rows={b.rows} board={b.key} />
            ) : (
              <p className="live-empty">
                {b.key === 'accuracy' ? `予想が${MIN_PICKS}回以上の人がまだいません。` : b.key === 'streak' ? 'まだ的中した人がいません。' : 'まだいません。'}
              </p>
            )}
          </section>
        ))}
      </div>
    );
  }

  return (
    <SiteShell ctx={ctx} current="community" drawers={false}>
      <LiveHead
        en="Ranking"
        jp="コミュニティランキング"
        lead="VCT FAN の Discord サーバーで貯めたレベル・FP と、試合予想の成績のランキングです。"
      />
      {board.fixture ? <p className="fixture-note wrap">DEV_COMMUNITY_FIXTURE：開発用のサンプルデータです(本番ビルドでは無効)。</p> : null}
      <Section id="ranking" tone="dark" cls="sec--tight cm-sec">
        {board.guild && board.state !== 'missing' ? (
          <div className="cm-meta">
            <span className="cm-guild">{board.guild.name}</span>
            <SyncTime iso={board.guild.synced_at} />
            {board.state === 'ok' ? <span className="cm-count">掲載 {n(board.members.length)}人</span> : null}
          </div>
        ) : null}
        <div className="cm-layout">
          <div className="cm-main">{body}</div>
          <aside className="cm-aside" aria-label="ランキングに載る人">{howTo}</aside>
        </div>
      </Section>
    </SiteShell>
  );
}
