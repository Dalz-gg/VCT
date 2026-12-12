'use client';
// デイリー報酬 from the site (same as /daily in Discord, via the bot). Streak + button; after claiming, the reward
// slides in (+XP / +FP with the coin) and the FP balance on the page counts up. The bot's cooldown is 20 hours
// (not the calendar day), so the next time comes from the bot (daily_next_at / next_at of already_claimed).
import { useState, useTransition } from 'react';
import { claimDaily } from '@/app/me/bot-actions';
import type { DailyResult } from '@/lib/bot/types';
import { dayLabel, hm } from '@/lib/live/time';
import { Coin, useWallet } from './wallet';

/** the bot's daily cooldown (used only to show an estimate right after claiming) */
const COOLDOWN_MS = 20 * 3600_000;

export function DailyPanel({ claimed, streak, nextAt }: { claimed: boolean; streak: number; nextAt: string | null }) {
  const w = useWallet();
  const [st, setSt] = useState({ claimed, streak, nextAt });
  const [reward, setReward] = useState<DailyResult | null>(null);
  const [err, setErr] = useState('');
  const [pending, start] = useTransition();

  const claim = () => {
    if (pending || st.claimed) return;
    setErr('');
    start(async () => {
      const r = await claimDaily();
      if (r.ok) {
        setReward(r.data);
        setSt({ claimed: true, streak: r.data.streak, nextAt: new Date(Date.now() + COOLDOWN_MS).toISOString() });
        w.add(r.data.dp);
      } else {
        setErr(r.msg);
        if (r.code === 'already_claimed') setSt((s) => ({ ...s, claimed: true, nextAt: r.nextAt || s.nextAt }));
      }
    });
  };

  return (
    <div className={`mb-daily${st.claimed ? ' is-claimed' : ''}${reward ? ' is-rewarded' : ''}`}>
      <div className="mb-daily-head">
        <p className="mb-daily-t"><span className="en">Daily</span>デイリー報酬</p>
        <p className="mb-daily-streak" aria-label={`${st.streak}日連続`}>
          <b key={st.streak}>{st.streak}</b>
          <small>日連続</small>
        </p>
      </div>
      {reward ? (
        <div className="mb-daily-reward" role="status">
          <span className="mb-daily-get">
            <b>+{reward.xp.toLocaleString('ja-JP')}</b>
            <small>XP</small>
          </span>
          {reward.dp > 0 ? (
            <span className="mb-daily-get mb-daily-get--fp">
              <Coin />
              <b>+{reward.dp.toLocaleString('ja-JP')}</b>
              <small>FP</small>
            </span>
          ) : null}
          {reward.level_up ? <span className="mb-daily-lv">レベル {reward.level_up.level} に上がりました</span> : null}
          {reward.dp <= 0 ? <span className="mb-daily-note">財布を作ると FP も受け取れます(Discord サーバーで作れます)。</span> : null}
        </div>
      ) : null}
      {st.claimed ? (
        <p className="mb-daily-done">
          {reward ? '受け取りました。' : '受け取り済みです。'}
          {st.nextAt ? <>次は {dayLabel(st.nextAt)} {hm(st.nextAt)}{reward ? ' ごろ' : ''}から</> : '前回から20時間たつと、また受け取れます。'}
        </p>
      ) : (
        <button type="button" className="btn btn--solid mb-daily-btn" onClick={claim} disabled={pending} aria-busy={pending}>
          {pending ? '受け取り中…' : '今日の報酬を受け取る'}
        </button>
      )}
      {err ? <p className="cmt-err" role="alert">{err}</p> : null}
    </div>
  );
}
