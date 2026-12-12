// Community stat blocks (server components): status (level / XP, FP, messages, voice, daily), ranks and prediction
// record. Used on /me (the viewer's live or synced data), /me/data (offline fallback) and public profiles (/u/[id]).
import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatDuration, FpCoin, n, signed, Stat, XpBar } from '@/components/community/bits';
import { IconDiscord } from '@/components/ui/icons';
import type { Viewer } from '@/lib/auth';
import { selfRankMember, type MyCommunity } from '@/lib/community/data';
import { accuracy, boardSize, MIN_PICKS, pct, rankOf, type BoardKey, type RankMember } from '@/lib/community/ranking';
import type { MemberRow } from '@/lib/community/types';
import { COMMUNITY } from '@/lib/site';

const RANKS: { key: BoardKey; label: string }[] = [
  { key: 'level', label: 'レベル' },
  { key: 'dp', label: 'FP' },
  { key: 'accuracy', label: '予想的中率' },
  { key: 'streak', label: '連続的中' },
];

type PredFields = Pick<MemberRow, 'pred_total' | 'pred_correct' | 'pred_current_streak' | 'pred_best_streak' | 'pred_profit'>;
type StatusFields = Pick<MemberRow, 'level' | 'xp' | 'xp_in_level' | 'xp_needed' | 'dp' | 'messages' | 'vc_seconds' | 'daily_streak'>;

/** 順位 on the four boards among the public members. `me` is matched by key and counted once. */
export function Ranks({ members, me, note, heading = '順位' }: { members: RankMember[]; me: RankMember; note?: ReactNode; heading?: string }) {
  return (
    <div className="cm-block">
      <div className="cm-block-head">
        <h3><span className="en">Rank</span>{heading}</h3>
        <Link className="link-arrow" href="/community">ランキングを見る <span className="arrow" aria-hidden="true">→</span></Link>
      </div>
      <ul className="cm-ranks">
        {RANKS.map(({ key, label }) => {
          const r = rankOf(members, me, key);
          return (
            <li key={key} className="cm-rk">
              <span className="cm-rk-l">{label}</span>
              {r ? (
                <>
                  <b className="cm-rk-n"><small>#</small>{r}</b>
                  <span className="cm-rk-of">{n(boardSize(members, me, key))}人中</span>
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
      {note ? <p className="cm-note">{note}</p> : null}
    </div>
  );
}

export function Predictions({ self }: { self: PredFields }) {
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

/**
 * ステータス: level / XP, then FP, messages, voice and the daily reward. `live` (/me with the bot online): the FP tile
 * and the daily reward panel (streak + claim) come from the page so they update after claiming.
 */
export function StatusBlock({ m, live }: { m: StatusFields; live?: { fp: ReactNode; daily: ReactNode } }) {
  const vcMin = Math.floor(m.vc_seconds / 60) % 60;
  const voice = <Stat label="ボイス" value={n(Math.floor(m.vc_seconds / 3600))} unit={`時間${vcMin ? ` ${vcMin}分` : ''}`} note={m.vc_seconds < 3600 ? formatDuration(m.vc_seconds) : undefined} />;
  return (
    <div className="cm-block cm-block--status">
      <div className="cm-block-head">
        <h3><span className="en">Status</span>ステータス</h3>
      </div>
      <div className={`cm-dash${live ? ' cm-dash--live' : ''}`}>
        <div className="cm-card cm-card--level">
          <XpBar level={m.level} xpInLevel={m.xp_in_level} xpNeeded={m.xp_needed} xp={m.xp} />
        </div>
        {live ? (
          <div className="cm-card cm-card--stats">
            <dl className="cm-stats cm-stats--3">
              {live.fp}
              <Stat label="メッセージ" value={n(m.messages)} unit="件" />
              {voice}
            </dl>
            {live.daily}
          </div>
        ) : (
          <dl className="cm-stats cm-card">
            <Stat label="FP" value={<><FpCoin />{n(m.dp)}</>} note="FAN Point" />
            <Stat label="メッセージ" value={n(m.messages)} unit="件" />
            {voice}
            <Stat label="デイリー連続" value={n(m.daily_streak)} unit="日" />
          </dl>
        )}
      </div>
    </div>
  );
}

/** /me: status, ranks and prediction record (achievements have their own page, /me/achievements). */
export function CommunityProfile({ c, self, live }: { c: MyCommunity; self: MemberRow; live?: { fp: ReactNode; daily: ReactNode } }) {
  return (
    <>
      <StatusBlock m={self} live={live} />
      <Ranks
        members={c.members}
        me={selfRankMember(self, c.selfKey || 'self')}
        note={c.visible === false ? 'いまはランキングに表示していません。ここの順位は、表示した場合の順位です。' : undefined}
      />
      <Predictions self={self} />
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

