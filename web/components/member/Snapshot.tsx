// /me (snapshot parts): the viewer's community stats as last synced by the bot (community_members) — level / XP,
// FP, ranks, prediction record, achievements. Shown on /me, and as the fallback on /me/data while the bot is offline.
import Link from 'next/link';
import { formatDuration, FpCoin, n, signed, Stat, XpBar } from '@/components/community/bits';
import { IconCheck, IconDiscord } from '@/components/ui/icons';
import type { Viewer } from '@/lib/auth';
import { selfRankMember, type MyCommunity } from '@/lib/community/data';
import { accuracy, boardSize, groupAchievements, MIN_PICKS, pct, rankOf, type BoardKey } from '@/lib/community/ranking';
import type { MemberRow } from '@/lib/community/types';
import { COMMUNITY } from '@/lib/site';

const RANKS: { key: BoardKey; label: string }[] = [
  { key: 'level', label: 'レベル' },
  { key: 'dp', label: 'FP' },
  { key: 'accuracy', label: '予想的中率' },
  { key: 'streak', label: '連続的中' },
];

export function Ranks({ c, self }: { c: MyCommunity; self: MemberRow }) {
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

export function Predictions({ self }: { self: MemberRow }) {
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

export function Achievements({ self, more = true }: { self: MemberRow; more?: boolean }) {
  const groups = groupAchievements(self.achievements);
  return (
    <div className="cm-block">
      <div className="cm-block-head">
        <h3><span className="en">Achievements</span>実績<span className="cm-block-count">{self.achievements.length}</span></h3>
        {more ? <Link className="link-arrow" href="/me/data#achievements">進み具合を見る <span className="arrow" aria-hidden="true">→</span></Link> : null}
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

/** /me: achievements per category as compact tiles (count + names), details on /me/data */
export function AchievementSummary({ self }: { self: MemberRow }) {
  const groups = groupAchievements(self.achievements);
  return (
    <div className="cm-block">
      <div className="cm-block-head">
        <h3><span className="en">Achievements</span>実績<span className="cm-block-count">{self.achievements.length}</span></h3>
        <Link className="link-arrow" href="/me/data#achievements">進み具合を見る <span className="arrow" aria-hidden="true">→</span></Link>
      </div>
      {groups.length ? (
        <ul className="mb-achs">
          {groups.map((g) => (
            <li key={g.category} className="mb-achs-t">
              <span className="mb-achs-c">{g.category}</span>
              <b className="mb-achs-n">{g.items.length}</b>
              <span className="mb-achs-l">{g.items.map((a) => a.name).join(' ・ ')}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="cm-empty">まだ実績はありません。</p>
      )}
    </div>
  );
}

/**
 * /me: level / stats, ranks, prediction record, achievements. `live`: the FP balance and daily streak are already shown
 * above (wallet / daily panel), so the stat tiles leave them out.
 */
export function CommunityProfile({ c, self, live = false }: { c: MyCommunity; self: MemberRow; live?: boolean }) {
  const vcMin = Math.floor(self.vc_seconds / 60) % 60;
  return (
    <>
      <div className="cm-block">
        <div className="cm-block-head">
          <h3><span className="en">Status</span>ステータス</h3>
        </div>
        <div className={`cm-dash${live ? ' cm-dash--live' : ''}`}>
          <div className="cm-card cm-card--level">
            <XpBar level={self.level} xpInLevel={self.xp_in_level} xpNeeded={self.xp_needed} xp={self.xp} />
          </div>
          <dl className="cm-stats cm-card">
            {live ? null : <Stat label="FP" value={<><FpCoin />{n(self.dp)}</>} note="FAN Point" />}
            <Stat label="メッセージ" value={n(self.messages)} unit="件" />
            <Stat label="ボイス" value={n(Math.floor(self.vc_seconds / 3600))} unit={`時間${vcMin ? ` ${vcMin}分` : ''}`} note={self.vc_seconds < 3600 ? formatDuration(self.vc_seconds) : undefined} />
            {live ? null : <Stat label="デイリー連続" value={n(self.daily_streak)} unit="日" />}
          </dl>
        </div>
      </div>
      <Ranks c={c} self={self} />
      <Predictions self={self} />
      <AchievementSummary self={self} />
    </>
  );
}

export function NotInCommunity({ c, v }: { c: MyCommunity; v: Viewer }) {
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

