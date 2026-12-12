// Community ranking / my page building blocks (server components).
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { accuracy, formatDuration, levelProgress, MIN_PICKS, pct, PROFILE_ID_RE, profileHref, signed, type BoardKey, type RankMember, type Ranked } from '@/lib/community/ranking';
import { dayLabel, hm } from '@/lib/live/time';
import { relTime } from '@/lib/time';

export const n = (x: number) => x.toLocaleString('ja-JP');

/** FAN Point(FP)のコイン。Discord ボットの絵文字と同じ絵柄 */
export function FpCoin() {
  return <img className="cm-fp" src="/assets/img/community/fp-coin.png" alt="" width={128} height={128} />;
}

export const BOARDS: { key: BoardKey; en: string; jp: string; lead: string }[] = [
  { key: 'level', en: 'Level', jp: 'レベル', lead: 'チャットとボイスで貯まる XP のレベル順。' },
  { key: 'dp', en: 'FP', jp: 'FP', lead: 'FAN Point(サーバー内のポイント)の多い順。' },
  { key: 'accuracy', en: 'Accuracy', jp: '予想的中率', lead: `試合予想の的中率順。予想が${MIN_PICKS}回以上の人が対象です。` },
  { key: 'streak', en: 'Streak', jp: '連続的中', lead: '試合予想の最高連続的中の順。' },
];

/** main value of a row on each board */
export function boardValue(m: RankMember, key: BoardKey): { main: ReactNode; sub: ReactNode } {
  switch (key) {
    case 'level':
      return { main: <><small>LV</small>{m.level}</>, sub: `${n(m.xp)} XP` };
    case 'dp':
      return { main: <><FpCoin />{n(m.dp)}<small>FP</small></>, sub: `LV ${m.level}` };
    case 'accuracy':
      return { main: pct(accuracy(m)), sub: `${n(m.pred_correct)} / ${n(m.pred_total)} 的中` };
    case 'streak':
      return { main: <>{m.pred_best_streak}<small>連続</small></>, sub: `いま ${m.pred_current_streak} 連続` };
  }
}

export function RankList({ rows, board, selfKey }: { rows: Ranked[]; board: BoardKey; selfKey?: string | null }) {
  return (
    <ol className="cm-list">
      {rows.map(({ rank, member: m }) => {
        const v = boardValue(m, board);
        const me = !!selfKey && m.key === selfKey;
        return (
          <li key={m.key} className={`cm-row${rank <= 3 ? ` cm-row--top cm-row--${rank}` : ''}${me ? ' is-me' : ''}`}>
            <span className="cm-rank" aria-label={`${rank}位`}>{rank}</span>
            <Avatar src={m.avatar_url} name={m.name} size={40} />
            <span className="cm-who">
              <span className="cm-name">
                {PROFILE_ID_RE.test(m.key) ? <Link className="cm-name-a" href={profileHref(m.key)}>{m.name}</Link> : m.name}
                {me ? <span className="cm-you">あなた</span> : null}
              </span>
              {m.title ? <span className="cm-title">{m.title}</span> : null}
            </span>
            <span className="cm-val">
              <b>{v.main}</b>
              <span>{v.sub}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** 「最終同期 12月11日(金) 21:04(3分前)」 */
export function SyncTime({ iso, label = '最終同期', rel = false }: { iso: string | null | undefined; label?: string; rel?: boolean }) {
  if (!iso) return null;
  return (
    <span className="cm-sync">
      <span className="cm-sync-l">{label}</span>
      <time dateTime={iso}>{dayLabel(iso)} {hm(iso)}</time>
      {rel ? <span className="cm-sync-rel">({relTime(iso)})</span> : null}
    </span>
  );
}

export function XpBar({ level, xpInLevel, xpNeeded, xp }: { level: number; xpInLevel: number; xpNeeded: number; xp: number }) {
  const p = levelProgress(xpInLevel, xpNeeded);
  return (
    <div className="cm-xp">
      <div className="cm-xp-head">
        <span className="cm-lv"><small>LV</small><b>{level}</b></span>
        <span className="cm-xp-num">
          {xpNeeded > 0 ? <>{n(xpInLevel)} / {n(xpNeeded)} XP</> : <>{n(xp)} XP</>}
        </span>
      </div>
      <div className="cm-xp-track" role="progressbar" aria-label={`レベル ${level + 1} まで`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}>
        <span className="cm-xp-fill" style={{ width: `${(p * 100).toFixed(1)}%` }} />
      </div>
      <p className="cm-xp-foot">
        <span>累計 {n(xp)} XP</span>
        {xpNeeded > 0 ? <span>次のレベルまで {n(Math.max(0, xpNeeded - xpInLevel))} XP</span> : null}
      </p>
    </div>
  );
}

export function Stat({ label, value, unit, note }: { label: string; value: ReactNode; unit?: string; note?: ReactNode }) {
  return (
    <div className="cm-stat">
      <dt>{label}</dt>
      <dd>
        <b>{value}</b>
        {unit ? <small>{unit}</small> : null}
        {note ? <span className="cm-stat-note">{note}</span> : null}
      </dd>
    </div>
  );
}

export { formatDuration, signed };
