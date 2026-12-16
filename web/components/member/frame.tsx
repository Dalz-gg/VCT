// Shared frame of the member pages (/me, /me/shop, /me/customize, /me/achievements, /me/data): hero, login gate, the
// bot notice shown instead of the interactive parts while the bot is offline / not set up, and helpers to read the bot for the viewer.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { LoginButton } from '@/components/account/LoginButton';
import { IconDiscord } from '@/components/ui/icons';
import { getViewer, type Viewer } from '@/lib/auth';
import { botContext, botMe, isBotFail, type BotCtx } from '@/lib/bot/client';
import type { BotFail, BotMe } from '@/lib/bot/types';
import type { MemberRow } from '@/lib/community/types';
import { getSiteData } from '@/lib/data';
import { PageCtx } from '@/lib/page';
import { COMMUNITY } from '@/lib/site';
import { devAdminBypass, hasSupabase } from '@/lib/supabase/env';

export async function memberBase(path: string) {
  const [site, v] = await Promise.all([getSiteData(), getViewer()]);
  return { site, ctx: new PageCtx(path, site), v };
}

/** Compact page head of the member pages: 「← マイページ」 back link (sub-pages), kicker, title, lead, optional aside. */
export function MeHero({ en, jp, lead, back = true, aside }: { en: string; jp: string; lead?: string; back?: boolean; aside?: ReactNode }) {
  return (
    <section className="mb-head">
      <div className="wrap">
        {back ? <MeBack /> : null}
        <div className="mb-head-row">
          <div className="mb-head-t">
            <span className="kicker ld">{en}</span>
            <h1 className="mb-head-h ld" style={{ ['--i' as string]: 1 }}>{jp}</h1>
            {lead ? <p className="mb-head-lead ld" style={{ ['--i' as string]: 2 }}>{lead}</p> : null}
          </div>
          {aside ? <div className="mb-head-aside">{aside}</div> : null}
        </div>
      </div>
    </section>
  );
}

/** 「← マイページ」 back link (top-left of the sub-pages) */
export function MeBack() {
  return (
    <Link className="mb-back" href="/me">
      <span className="mb-back-ar" aria-hidden="true">←</span>
      マイページ
    </Link>
  );
}

/** Body for visitors who are not signed in (or when login is not set up). null = signed in. */
export function MeGate({ v, next, what }: { v: Viewer | null; next: string; what: string }): ReactNode {
  if (!hasSupabase() && !devAdminBypass()) {
    return (
      <div className="eng-soon">
        <span className="en">Coming Soon</span>
        <p>ログイン機能は準備中です。</p>
      </div>
    );
  }
  if (v) return null;
  return (
    <div className="mb-login">
      <p>Discord でログインすると、{what}</p>
      <div className="btns">
        <LoginButton next={next} />
      </div>
    </div>
  );
}

export type BotMeLoad = { ok: true; ctx: BotCtx; me: BotMe } | BotFail;

export async function loadBotMe(v: Viewer | null): Promise<BotMeLoad> {
  const ctx = await botContext(v);
  if (isBotFail(ctx)) return ctx;
  const r = await botMe(ctx);
  return r.ok ? { ok: true, ctx, me: r.data } : r;
}

/** The bot's live member data in the shape of the synced community_members row (for the shared stat blocks). */
export function memberRowFromBot(me: BotMe): MemberRow {
  const m = me.member;
  return {
    guild_id: me.guild.id, discord_id: m.discord_id, name: m.name, avatar_url: m.avatar, level: m.level, xp: m.xp,
    xp_in_level: m.xp_in_level, xp_needed: m.xp_needed, dp: m.dp, messages: m.messages || 0, vc_seconds: m.vc_seconds || 0,
    daily_streak: m.daily_streak, title: m.title,
    achievements: me.achievements.filter((a) => a.unlocked).map((a) => ({ id: a.id, name: a.name, category: a.category })),
    pred_total: me.predictions.total, pred_correct: me.predictions.correct, pred_current_streak: me.predictions.current_streak,
    pred_best_streak: me.predictions.best_streak, pred_profit: me.predictions.profit, synced_at: new Date().toISOString(),
  };
}

/** Shown instead of the shop / customize / daily parts when the bot cannot be used. */
export function BotNotice({ fail, snapshot = false }: { fail: BotFail; snapshot?: boolean }) {
  let en = 'Offline';
  let title = 'BOT がオフラインのため、ショップ・着せ替えは今使えません';
  let body: ReactNode = 'デイリー報酬の受け取りやプロフィールカードの表示も、BOT が動いているときだけ使えます。しばらくしてから開き直してください。';
  let join = false;
  if (fail.kind === 'off' && fail.code === 'no_discord') {
    en = 'Discord';
    title = 'Discord アカウントを確認できませんでした';
    body = 'いちどログアウトして、Discord でログインし直してください。';
  } else if (fail.kind === 'off') {
    en = 'Coming Soon';
    title = 'BOT との連携は準備中です';
    body = 'ショップ・着せ替え・デイリー報酬は、まだサイトからは使えません。Discord サーバーではいつもどおり使えます。';
  } else if (fail.kind === 'not_member') {
    en = 'Join';
    title = 'VCT FAN の Discord サーバーに参加しよう';
    body = 'マイページのレベル・FP・実績、ショップと着せ替え、デイリー報酬、試合予想は、Discord サーバーのメンバー向けの機能です。参加は無料で、参加するとすぐに使えるようになります。';
    join = true;
  } else if (fail.kind === 'error') {
    title = 'BOT から読み込めませんでした';
    body = 'しばらくしてから開き直してください。';
  }
  return (
    <div className={`mb-off mb-off--${fail.kind}`} role="status">
      <p className="mb-off-en en" aria-hidden="true">{en}</p>
      <div className="mb-off-t">
        <h2>{title}</h2>
        <p>{body}</p>
        {snapshot && fail.kind !== 'not_member' ? <p className="mb-off-sub">下のレベル・FP・実績などは、最後に同期したときのデータです。</p> : null}
        {join ? (
          <div className="btns">
            <a className="btn btn--sm btn--solid" href={COMMUNITY.discord} target="_blank" rel="noopener"><IconDiscord size={16} />Discord サーバーに参加</a>
          </div>
        ) : null}
        {join ? (
          <p className="mb-off-sub">参加したら、このページを開き直してください。</p>
        ) : null}
      </div>
    </div>
  );
}

export interface MeQuickMeta {
  /** show the FP balance on the shop card (inside a WalletProvider only) */
  fp?: ReactNode;
  /** unlocked / total achievements (total null = unknown) */
  ach?: { done: number; total: number | null } | null;
}

/** The four main menu cards of /me: ショップ / 着せ替え / 実績 / マイデータ. */
export function MeQuick({ meta = {}, layout = 'grid' }: { meta?: MeQuickMeta; layout?: 'grid' | 'row' }) {
  const ach = meta.ach;
  const achP = ach && ach.total ? Math.max(0, Math.min(1, ach.done / ach.total)) : 0;
  const items: { h: string; en: string; jp: string; d: string; extra?: ReactNode }[] = [
    { h: '/me/shop', en: 'Shop', jp: 'ショップ', d: '背景・称号などを試着して買う', extra: meta.fp ? <span className="mb-nav-meta"><span className="mb-nav-ml">残高</span>{meta.fp}</span> : null },
    { h: '/me/customize', en: 'Customize', jp: '着せ替え', d: 'カードの着せ替えと自己紹介' },
    {
      h: '/me/achievements', en: 'Achievements', jp: '実績', d: 'カテゴリーごとの実績と進み具合',
      extra: ach ? (
        <span className="mb-nav-meta">
          <span className="mb-nav-ml">解除</span>
          <b>{ach.done.toLocaleString('ja-JP')}</b>
          {ach.total !== null ? <small>/ {ach.total.toLocaleString('ja-JP')}</small> : null}
          {ach.total ? <span className="mb-pbar mb-nav-bar" aria-hidden="true"><i style={{ width: `${(achP * 100).toFixed(1)}%` }} /></span> : null}
        </span>
      ) : null,
    },
    { h: '/me/data', en: 'My Data', jp: 'マイデータ', d: 'FP の履歴・活動グラフ・絵文字・試合予想' },
  ];
  return (
    <nav className={`mb-nav mb-nav--${layout}`} aria-label="マイページのメニュー">
      {items.map((x, i) => (
        <Link key={x.h} href={x.h} className="mb-nav-a">
          <span className="mb-nav-no" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
          <span className="mb-nav-en en" aria-hidden="true">{x.en}</span>
          <span className="mb-nav-t">
            <b>{x.jp}</b>
            <span className="mb-nav-d">{x.d}</span>
          </span>
          {x.extra}
          <span className="go" aria-hidden="true">→</span>
        </Link>
      ))}
    </nav>
  );
}

/** a face-up card for decorations (same look as the blackjack table) */
function DecoCard({ label, pip, red }: { label: string; pip: string; red?: boolean }) {
  return (
    <span className="bj-card" aria-hidden="true">
      <span className="bj-card-in">
        <span className={`bj-face bj-front${red ? ' is-red' : ''}`}>
          <span className="bj-ix"><b>{label}</b><i>{pip}</i></span>
          <span className="bj-pip">{pip}</span>
        </span>
      </span>
    </span>
  );
}

/** /me: the game banner under the menu cards */
export function MeGames() {
  return (
    <Link href="/me/blackjack" className="mb-game">
      <span className="mb-game-cards">
        <DecoCard label="A" pip="♠" />
        <DecoCard label="K" pip="♥" red />
      </span>
      <span className="mb-game-t">
        <span className="kicker">Game</span>
        <b>ブラックジャック</b>
        <span>FP を賭けてディーラーと勝負。Discord の /blackjack と同じゲームです。</span>
      </span>
      <span className="mb-game-en en" aria-hidden="true">Blackjack</span>
      <span className="go" aria-hidden="true">→</span>
    </Link>
  );
}
