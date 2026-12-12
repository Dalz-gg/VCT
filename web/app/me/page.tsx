// /me — my page. Top: the viewer's community profile from the Discord bot (level / XP, FP, ranks, prediction record,
// achievements, title, last sync) when their Discord account is in the synced data; otherwise how to get there.
// Below: settings — 「ランキングに表示する」, 推しチーム, いいねした記事, admin link, logout. Dynamic (cookies).
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDuration, FpCoin, n, signed, Stat, SyncTime, XpBar } from '@/components/community/bits';
import { FavTeamForm } from '@/components/account/FavTeamForm';
import { LoginButton } from '@/components/account/LoginButton';
import { RankingSwitch } from '@/components/account/RankingSwitch';
import { SiteShell } from '@/components/layout/SiteShell';
import { Avatar } from '@/components/ui/Avatar';
import { IconCheck, IconDiscord } from '@/components/ui/icons';
import { getViewer, type Viewer } from '@/lib/auth';
import { getMyCommunity, selfRankMember, type MyCommunity } from '@/lib/community/data';
import { accuracy, boardSize, groupAchievements, MIN_PICKS, pct, rankOf, type BoardKey } from '@/lib/community/ranking';
import type { MemberRow } from '@/lib/community/types';
import { getSiteData } from '@/lib/data';
import { PageCtx } from '@/lib/page';
import { COMMUNITY, dotDate } from '@/lib/site';
import { devAdminBypass, hasSupabase } from '@/lib/supabase/env';
import { createServerSupabase } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'マイページ', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const RANKS: { key: BoardKey; label: string }[] = [
  { key: 'level', label: 'レベル' },
  { key: 'dp', label: 'FP' },
  { key: 'accuracy', label: '予想的中率' },
  { key: 'streak', label: '連続的中' },
];

function Ranks({ c, self }: { c: MyCommunity; self: MemberRow }) {
  const me = selfRankMember(self, c.selfKey || 'self');
  return (
    <div className="cm-block">
      <div className="cm-block-head">
        <h3><span className="en">Rank</span>順位</h3>
        <Link className="link-arrow" href="/community">ランキングを見る <span className="arrow" aria-hidden="true">→</span></Link>
      </div>
      <ul className="cm-ranks">
        {RANKS.map(({ key, label }) => {
          const r = rankOf(c.members, me, key);
          return (
            <li key={key} className="cm-rk">
              <span className="cm-rk-l">{label}</span>
              {r ? (
                <>
                  <b className="cm-rk-n"><small>#</small>{r}</b>
                  <span className="cm-rk-of">{n(boardSize(c.members, me, key))}人中</span>
                </>
              ) : (
                <>
                  <b className="cm-rk-n cm-rk-n--none">–</b>
                  <span className="cm-rk-of">{key === 'accuracy' ? `予想${MIN_PICKS}回から` : '的中すると対象'}</span>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {c.visible === false ? (
        <p className="cm-note">いまはランキングに表示していません。ここの順位は、表示した場合の順位です。</p>
      ) : null}
    </div>
  );
}

function Predictions({ self }: { self: MemberRow }) {
  const has = self.pred_total > 0;
  return (
    <div className="cm-block">
      <div className="cm-block-head">
        <h3><span className="en">Predictions</span>試合予想</h3>
      </div>
      {has ? (
        <div className="cm-pred">
          <div className="cm-pred-main">
            <span className="cm-pred-l">的中率</span>
            <b>{pct(accuracy(self))}</b>
            <span className="cm-pred-sub">{n(self.pred_correct)} / {n(self.pred_total)} 的中</span>
          </div>
          <dl className="cm-stats cm-stats--pred">
            <Stat label="いまの連続的中" value={self.pred_current_streak} unit="連続" />
            <Stat label="最高連続的中" value={self.pred_best_streak} unit="連続" />
            <Stat label="予想の収支" value={signed(self.pred_profit)} unit="FP" />
          </dl>
        </div>
      ) : (
        <p className="cm-empty">まだ予想の記録がありません。Discord サーバーの試合予想に参加すると、ここに成績が出ます。</p>
      )}
    </div>
  );
}

function Achievements({ self }: { self: MemberRow }) {
  const groups = groupAchievements(self.achievements);
  return (
    <div className="cm-block">
      <div className="cm-block-head">
        <h3><span className="en">Achievements</span>実績<span className="cm-block-count">{self.achievements.length}</span></h3>
      </div>
      {groups.length ? (
        <div className="cm-ach">
          {groups.map((g) => (
            <section key={g.category} className="cm-ach-g" aria-label={g.category}>
              <h4>{g.category}<span>{g.items.length}</span></h4>
              <ul>
                {g.items.map((a) => (
                  <li key={a.id}>
                    <IconCheck size={14} />
                    {a.name}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <p className="cm-empty">まだ実績はありません。</p>
      )}
    </div>
  );
}

function CommunityProfile({ c, self }: { c: MyCommunity; self: MemberRow }) {
  return (
    <>
      <div className="cm-dash">
        <div className="cm-card cm-card--level">
          <XpBar level={self.level} xpInLevel={self.xp_in_level} xpNeeded={self.xp_needed} xp={self.xp} />
        </div>
        <dl className="cm-stats cm-card">
          <Stat label="FP" value={<><FpCoin />{n(self.dp)}</>} note="FAN Point" />
          <Stat label="メッセージ" value={n(self.messages)} unit="件" />
          <Stat label="ボイス" value={n(Math.floor(self.vc_seconds / 3600))} unit={`時間${Math.floor(self.vc_seconds / 60) % 60 ? ` ${Math.floor(self.vc_seconds / 60) % 60}分` : ''}`} note={self.vc_seconds < 3600 ? formatDuration(self.vc_seconds) : undefined} />
          <Stat label="デイリー連続" value={n(self.daily_streak)} unit="日" />
        </dl>
      </div>
      <Ranks c={c} self={self} />
      <Predictions self={self} />
      <Achievements self={self} />
    </>
  );
}

function NotInCommunity({ c, v }: { c: MyCommunity; v: Viewer }) {
  const soon = c.state === 'off' || c.state === 'missing';
  return (
    <div className="cm-join">
      <p className="cm-join-en en" aria-hidden="true">Community</p>
      <h3>{soon ? 'コミュニティの成績は準備中です' : 'コミュニティの成績はまだありません'}</h3>
      {soon ? (
        <p>VCT FAN の Discord サーバーでのレベル・FP・実績・試合予想の成績が、ここに表示されるようになります。</p>
      ) : c.state === 'error' ? (
        <p>読み込めませんでした。しばらくしてから開き直してください。</p>
      ) : !v.discordId && !v.dev ? (
        <p>Discord アカウントを確認できませんでした。いちどログアウトして、Discord でログインし直してください。</p>
      ) : (
        <p>
          VCT FAN の Discord サーバーに参加して、チャット・ボイス・試合予想をすると、ここにレベル・FP・実績・予想の成績が表示されます。
          反映はおよそ10分ごとです。
        </p>
      )}
      <div className="btns">
        <a className="btn btn--sm btn--solid" href={COMMUNITY.discord} rel="noopener">
          <IconDiscord size={16} />
          Discord サーバーに参加
        </a>
        <Link className="btn btn--sm" href="/community">ランキングを見る <span className="arrow" aria-hidden="true">→</span></Link>
      </div>
    </div>
  );
}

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
    const [c] = await Promise.all([
      getMyCommunity(v),
      (async () => {
        if (!v.id) return;
        const sb = await createServerSupabase();
        const { data } = (await sb?.from('news_likes').select('news_id, created_at').eq('profile_id', v.id).order('created_at', { ascending: false }).limit(100)) || { data: null };
        const byId = new Map(site.news.map((x) => [x.id, x]));
        liked = ((data || []) as { news_id: string }[]).map((r) => byId.get(r.news_id)).filter((x) => !!x).map((x) => ({ id: x!.id, title: x!.title, date: x!.date }));
      })(),
    ]);
    const self = c.self;
    top = (
      <section className="sec sec--dark sec--tight me-top" aria-label="コミュニティの成績">
        <div className="wrap">
          {c.fixture ? <p className="fixture-note">DEV_COMMUNITY_FIXTURE：開発用のサンプルデータです(本番ビルドでは無効)。</p> : null}
          <div className="me-id">
            <Avatar src={self?.avatar_url || v.avatarUrl} name={self?.name || v.name} size={80} />
            <div className="me-id-t">
              <p className="me-name">{self?.name || v.name}</p>
              <p className="me-sub">
                <span className="cmt-badge">Discord</span>
                {self?.title ? <span className="cm-title-tag">{self.title}</span> : null}
                {v.isAdmin ? <span className="acct-role">{v.dev ? 'DEV ADMIN' : 'ADMIN'}</span> : null}
              </p>
            </div>
            {self ? (
              <p className="me-id-sync">
                {c.guild ? <span className="cm-guild">{c.guild.name}</span> : null}
                <SyncTime iso={self.synced_at} rel />
              </p>
            ) : null}
          </div>
          {self ? <CommunityProfile c={c} self={self} /> : <NotInCommunity c={c} v={v} />}
        </div>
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
      <section className="hero hero--plain">
        <div className="wrap hero-inner">
          <span className="kicker ld">My Page</span>
          <h1 className="ld legal-title">マイページ</h1>
        </div>
      </section>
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
