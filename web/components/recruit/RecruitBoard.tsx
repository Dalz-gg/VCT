'use client';
// /recruit — the open rank recruitments (Discord's ランク募集) with a join button. Joining goes through the bot (same as the
// Discord button: the dedicated VC is opened to you and the Discord post is updated), then the VC link opens.
// Refreshes every 20 s while the tab is visible.
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useState } from 'react';
import { joinRecruit } from '@/app/me/bot-actions';
import { LoginButton } from '@/components/account/LoginButton';
import { IconDiscord } from '@/components/ui/icons';
import { openSpots, rankIcon, rankLabel, vcLabel, type Recruit, type RecruitList, type RecruitSlot } from '@/lib/bot/recruits';

type Board = RecruitList & { member?: boolean; notMember?: boolean };
const REFRESH_MS = 20_000;
const FORMATION_EN: Record<string, string> = { デュオ: 'Duo', トリオ: 'Trio', フルパ: 'Full Party' };

function useNow() {
  const [now, setNow] = useState<number | null>(null); // null until mounted (no clock in the server render)
  useEffect(() => {
    setNow(Date.now() / 1000);
    const t = setInterval(() => setNow(Date.now() / 1000), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Slot({ s, i }: { s: RecruitSlot | null; i: number }) {
  if (!s) {
    return (
      <li className="rc-slot rc-slot--open" style={{ ['--i' as string]: i }}>
        <span className="rc-slot-ic rc-slot-ic--open" aria-hidden="true">+</span>
        <span className="rc-slot-t">空き</span>
      </li>
    );
  }
  if (s.kind === 'reserved') {
    return (
      <li className="rc-slot rc-slot--res" style={{ ['--i' as string]: i }}>
        <span className="rc-slot-ic rc-slot-ic--res" aria-hidden="true" />
        <span className="rc-slot-t">予約済</span>
      </li>
    );
  }
  const icon = rankIcon(s.rank);
  return (
    <li className={`rc-slot${s.host ? ' rc-slot--host' : ''}`} style={{ ['--i' as string]: i }}>
      {icon ? <img className="rc-slot-ic" src={icon} alt="" width={40} height={40} loading="lazy" /> : <span className="rc-slot-ic" aria-hidden="true" />}
      <span className="rc-slot-t">
        {s.name ? <b>{s.name}</b> : null}
        <span className="rc-slot-rank">{rankLabel(s.rank)}</span>
      </span>
      {s.host ? <span className="rc-host en">Host</span> : null}
    </li>
  );
}

function Card({ r, now, member, signedIn, busy, onJoin, error, invite }: {
  invite: string; r: Recruit; now: number | null; member: boolean; signedIn: boolean; busy: boolean; error: string | null; onJoin: (r: Recruit) => void;
}) {
  const slots: (RecruitSlot | null)[] = [...r.slots, ...Array(Math.max(0, r.max_players - r.slots.length)).fill(null)];
  const left = now == null ? null : Math.max(0, Math.ceil((r.expires_at - now) / 60));
  const spots = openSpots(r);
  let action;
  if (r.joined) {
    action = (
      <button type="button" className="btn btn--solid rc-act" disabled={busy} onClick={() => onJoin(r)}>
        {busy ? '開いています…' : r.vc.mode === 'ingame' ? '参加中(ゲーム内VC)' : '参加中 — VCを開く'}
      </button>
    );
  } else if (!signedIn) {
    action = <LoginButton next="/recruit" />;
  } else if (!member) {
    action = (
      <a className="btn rc-act" href={invite} target="_blank" rel="noopener noreferrer">
        <IconDiscord />
        Discord サーバーに参加
      </a>
    );
  } else {
    action = (
      <button type="button" className="btn btn--solid rc-act" disabled={busy || spots === 0} onClick={() => onJoin(r)}>
        {busy ? '参加しています…' : spots === 0 ? '満員' : '参加する'}
      </button>
    );
  }
  return (
    <article className={`rc-card${r.joined ? ' is-joined' : ''}`}>
      <header className="rc-head">
        <span className="rc-form">
          <span className="en">{FORMATION_EN[r.formation] || 'Rank'}</span>
          {r.formation}
        </span>
        <h3 className="rc-title">{r.title || `${r.formation}ランク募集`}</h3>
        <span className="rc-count en" aria-label={`${r.count}人 / ${r.max_players}人`}>
          <b>{r.count}</b>/{r.max_players}
        </span>
      </header>
      <ul className="rc-slots">
        {slots.map((s, i) => <Slot key={i} s={s} i={i} />)}
      </ul>
      <dl className="rc-meta">
        <div><dt>VC</dt><dd>{vcLabel(r)}</dd></div>
        {r.scheduled_time ? <div><dt>開始</dt><dd>{r.scheduled_time}</dd></div> : null}
        <div><dt>締切</dt><dd>{left == null ? '—' : `あと ${left} 分`}</dd></div>
        <div><dt>空き</dt><dd>{spots} 人</dd></div>
      </dl>
      <div className="rc-foot">
        {action}
        {r.message_url ? (
          <a className="rc-disc" href={r.message_url} target="_blank" rel="noopener noreferrer">Discord で見る</a>
        ) : null}
      </div>
      {error ? <p className="rc-err" role="alert">{error}</p> : null}
    </article>
  );
}

export function RecruitBoard({ initial, signedIn, invite, fixture = false }: { initial: Board; signedIn: boolean; invite: string; fixture?: boolean }) {
  const [board, setBoard] = useState<Board>(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const now = useNow();

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(signedIn ? '/api/me/recruits' : '/api/recruits', { cache: 'no-store' });
      if (res.ok) setBoard((await res.json()) as Board);
    } catch {
      /* keep what we have */
    }
  }, [signedIn]);

  useEffect(() => {
    if (fixture) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, REFRESH_MS);
    return () => clearInterval(t);
  }, [refresh, fixture]);

  const onJoin = async (r: Recruit) => {
    setBusy(r.id);
    setErrors((e) => ({ ...e, [r.id]: '' }));
    const res = await joinRecruit(r.id);
    setBusy(null);
    if (!res.ok) {
      setErrors((e) => ({ ...e, [r.id]: res.msg }));
      if (res.code === 'closed') refresh();
      return;
    }
    const joined = res.data.recruit;
    setBoard((b) => ({ ...b, recruits: b.recruits.map((x) => (x.id === r.id ? joined || { ...x, joined: true } : x)) }));
    if (res.data.vc_url) window.location.assign(res.data.vc_url);
  };

  const list = board.recruits;
  const member = !!board.member;
  return (
    <div className="rc-board">
      {board.offline ? (
        <p className="rc-note" role="status">BOT がオフラインのため、募集を読み込めませんでした。しばらくしてから開き直してください。</p>
      ) : null}
      {signedIn && !member && board.notMember ? (
        <div className="rc-join">
          <span className="rc-join-en en" aria-hidden="true">Join Us</span>
          <div className="rc-join-t">
            <h2>Discord サーバーに参加して、一緒にランクへ</h2>
            <p>募集への参加は VCT FAN の Discord サーバーのメンバー向けです。参加は無料で、参加するとすぐにこのページから募集に入れます。</p>
          </div>
          <a className="btn btn--solid" href={invite} target="_blank" rel="noopener noreferrer">
            <IconDiscord />
            サーバーに参加する
          </a>
        </div>
      ) : !signedIn && list.length ? (
        <p className="rc-note">Discord でログインすると、名前を見てここから参加できます。</p>
      ) : null}
      {list.length ? (
        <div className="rc-grid">
          {list.map((r) => (
            <Card key={r.id} r={r} now={now} member={member} signedIn={signedIn} busy={busy === r.id} error={errors[r.id] || null} onJoin={onJoin} invite={invite} />
          ))}
        </div>
      ) : !board.offline ? (
        <div className="rc-empty">
          <span className="en">No Recruit</span>
          <p>いまは募集がありません。Discord の「ランク募集」チャンネルから部屋を作ると、ここにも表示されます。</p>
          <a className="btn" href={invite} target="_blank" rel="noopener noreferrer">
            <IconDiscord />
            Discord を開く
          </a>
        </div>
      ) : null}
      {board.register_url ? (
        <p className="rc-reg">
          参加にはランクの登録が必要です。<a href={board.register_url} target="_blank" rel="noopener noreferrer">ランク登録チャンネル</a>から登録できます。
        </p>
      ) : null}
    </div>
  );
}
