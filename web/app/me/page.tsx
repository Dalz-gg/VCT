// /me — my page. Top: the viewer's community profile. When the bot's member API answers (lib/bot/client.ts): the
// profile card next to the four main menu cards (ショップ / 着せ替え / 実績 / マイデータ), then the status block with
// FP, messages, voice and the daily reward (claim), ranks and prediction record. Otherwise a notice, the menu and the
// last synced snapshot, or how to get there.
// Below: settings — 「ランキングに表示する」, 推しチーム, いいねした記事, admin link, logout. Dynamic (cookies).
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SyncTime } from '@/components/community/bits';
import { FavTeamForm } from '@/components/account/FavTeamForm';
import { LoginButton } from '@/components/account/LoginButton';
import { RankingSwitch } from '@/components/account/RankingSwitch';
import { SiteShell } from '@/components/layout/SiteShell';
import { DailyPanel } from '@/components/member/DailyPanel';
import { BotNotice, loadBotMe, MeGames, MeHero, MeQuick, memberRowFromBot } from '@/components/member/frame';
import { ProfileCard } from '@/components/member/ProfileCard';
import { CommunityProfile, NotInCommunity } from '@/components/member/Snapshot';
import { WalletInline, WalletProvider, WalletStat } from '@/components/member/wallet';
import { Avatar } from '@/components/ui/Avatar';
import { getViewer } from '@/lib/auth';
import { achTotals, categoriesFromBot } from '@/lib/community/achievements';
import { getMyCommunity } from '@/lib/community/data';
import { profileHref } from '@/lib/community/profile';
import { getSiteData } from '@/lib/data';
import { PageCtx } from '@/lib/page';
import { dotDate } from '@/lib/site';
import { devAdminBypass, hasSupabase } from '@/lib/supabase/env';
import { createServerSupabase } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'マイページ', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function MePage() {
  const site = await getSiteData();
  const ctx = new PageCtx('/me', site);
  const v = await getViewer();

  const teams = site.teams.map((t) => ({
    slug: t.slug,
    name: t.name,
    group: site.partnerSlugs.has(t.slug) ? 'Pacific パートナー' : t.region === 'Japan' || t.country === 'JP' ? '日本' : 'そのほか',
  }));

  let top = null;
  let head: ReactNode = <MeHero en="My Page" jp="マイページ" back={false} />;
  let body;
  if (!hasSupabase() && !devAdminBypass()) {
    body = (
      <div className="eng-soon">
        <span className="en">Coming Soon</span>
        <p>ログイン機能は準備中です。</p>
      </div>
    );
  } else if (!v) {
    body = (
      <div className="me-login">
        <p className="lead">
          Discord でログインすると、Discord サーバーでのレベル・FP・実績・試合予想の成績を見られます。
          コメントに Discord の名前とアイコンが表示され、推しチームも登録できます。
        </p>
        <div className="btns" style={{ marginTop: 24 }}>
          <LoginButton next="/me" />
        </div>
        <p className="muted" style={{ marginTop: 16, fontSize: 13 }}>
          保存する情報は<Link href="/privacy">プライバシーポリシー</Link>をご覧ください。
        </p>
      </div>
    );
  } else {
    let liked: { id: string; title: string; date: string }[] = [];
    const [c, bot] = await Promise.all([
      getMyCommunity(v),
      loadBotMe(v),
      (async () => {
        if (!v.id) return;
        const sb = await createServerSupabase();
        const { data } = (await sb?.from('news_likes').select('news_id, created_at').eq('profile_id', v.id).order('created_at', { ascending: false }).limit(100)) || { data: null };
        const byId = new Map(site.news.map((x) => [x.id, x]));
        liked = ((data || []) as { news_id: string }[]).map((r) => byId.get(r.news_id)).filter((x) => !!x).map((x) => ({ id: x!.id, title: x!.title, date: x!.date }));
      })(),
    ]);
    // live data from the bot when it answers, else the last synced snapshot
    const live = bot.ok ? bot.me : null;
    const self = live ? memberRowFromBot(live) : c.self;
    const showNotice = !bot.ok && (bot.kind !== 'off' || bot.code === 'no_discord' || bot.code === 'not_configured' || bot.code === 'no_guild');
    const achCount = live ? achTotals(categoriesFromBot(live.achievements, live.categories)) : self ? { done: self.achievements.length, total: null } : null;
    const inner = (
      <>
        {c.fixture ? <p className="fixture-note mb-fx">DEV_COMMUNITY_FIXTURE：開発用のサンプルデータです(本番ビルドでは無効)。</p> : null}
        {bot.ok && bot.ctx.fixture ? <p className="fixture-note mb-fx">DEV_BOT_FIXTURE：BOT の応答は開発用のサンプルです(本番ビルドでは無効)。</p> : null}
        {live ? (
          <>
            <div className="mb-top">
              <div className="mb-stage-card">
                <ProfileCard src="/api/me/card" />
              </div>
              <MeQuick meta={{ fp: <WalletInline />, ach: achCount }} />
            </div>
            <MeGames />
          </>
        ) : (
          <>
            {showNotice && !bot.ok ? <BotNotice fail={bot} snapshot={!!self} /> : null}
            {self ? <MeQuick meta={{ ach: achCount }} layout="row" /> : null}
          </>
        )}
        {self ? (
          <CommunityProfile
            c={c}
            self={self}
            live={live ? {
              fp: <WalletStat />,
              daily: <DailyPanel claimed={live.member.daily_claimed_today} streak={live.member.daily_streak} nextAt={live.member.daily_next_at} />,
            } : undefined}
          />
        ) : !showNotice || (!bot.ok && bot.kind === 'off') ? <NotInCommunity c={c} v={v} /> : null}
      </>
    );
    // the public profile exists only while 「ランキングに表示する」 is on
    const pubLink = self && c.visible && c.selfKey ? (
      <Link className="link-arrow me-pub" href={profileHref(c.selfKey)}>公開プロフィールを見る <span className="arrow" aria-hidden="true">→</span></Link>
    ) : null;
    head = (
      <section className="mb-head mb-head--me">
        <div className="wrap">
          <div className="me-id">
            <Avatar src={self?.avatar_url || v.avatarUrl} name={self?.name || v.name} size={72} />
            <div className="me-id-t">
              <span className="kicker ld">My Page</span>
              <h1 className="me-name ld" style={{ ['--i' as string]: 1 }}>{self?.name || v.name}</h1>
              <p className="me-sub">
                <span className="cmt-badge">Discord</span>
                {self?.title ? <span className="cm-title-tag">{self.title}</span> : null}
                {v.isAdmin ? <span className="acct-role">{v.dev ? 'DEV ADMIN' : 'ADMIN'}</span> : null}
              </p>
            </div>
            {live ? (
              <p className="me-id-sync">
                {live.guild.name ? <span className="cm-guild">{live.guild.name}</span> : null}
                <span className="cm-sync"><span className="cm-sync-l">Live</span>BOT から最新のデータ</span>
                {pubLink}
              </p>
            ) : self ? (
              <p className="me-id-sync">
                {c.guild ? <span className="cm-guild">{c.guild.name}</span> : null}
                <SyncTime iso={self.synced_at} rel />
                {pubLink}
              </p>
            ) : null}
          </div>
        </div>
      </section>
    );
    top = (
      <section className="sec sec--dark mb-sec me-top" aria-label="コミュニティの成績">
        <div className="wrap">{live ? <WalletProvider initial={live.member.dp}>{inner}</WalletProvider> : inner}</div>
      </section>
    );
    body = (
      <>
        {v.dev ? <p className="eng-note" style={{ marginTop: 0 }}>DEV_ADMIN_BYPASS の開発用表示です(本番では使えません)。</p> : null}

        <h2 className="me-h">ランキング</h2>
        {c.visible === null ? (
          <p className="eng-empty">ランキングの表示設定は準備中です。</p>
        ) : (
          <RankingSwitch on={c.visible} disabled={!v.id} />
        )}

        <h2 className="me-h">推しチーム</h2>
        <FavTeamForm teams={teams} current={v.favTeam} disabled={!v.id} />

        <h2 className="me-h">いいねした記事</h2>
        {liked.length ? (
          <ul className="me-likes">
            {liked.map((x) => (
              <li key={x.id}>
                <Link className="me-like" href={`/news/${x.id}`}>
                  <time className="news-date" dateTime={x.date}>{dotDate(x.date)}</time>
                  <span className="me-like-t">{x.title}</span>
                  <span className="arrow" aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="eng-empty">まだありません。ニュースの「いいね」がここに並びます。</p>
        )}

        <div className="me-foot">
          {v.isAdmin ? (
            <Link className="link-arrow" href="/admin">管理ページ <span className="arrow">→</span></Link>
          ) : <span />}
          {v.dev ? null : (
            <form action="/auth/signout" method="post">
              <button type="submit" className="btn btn--sm">ログアウト</button>
            </form>
          )}
        </div>
      </>
    );
  }

  return (
    <SiteShell ctx={ctx} current="community" solidHead drawers={false}>
      {head}
      {top}
      <section className="sec sec--cream sec--tight" aria-label={v ? '設定' : undefined}>
        <div className="wrap">
          <div className="me-settings">
            {v ? <p className="me-set-en en" aria-hidden="true">Settings</p> : null}
            {body}
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
