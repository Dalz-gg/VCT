// /me/data blocks from the bot's live data: 30-day summary, FP history, recent events, achievements with progress
// (grouped by category, the category colour as a thin accent), prediction record and pending picks.
import { formatDuration, n, signed } from '@/components/community/bits';
import { IconCheck } from '@/components/ui/icons';
import { safeHex, type BotAchievement, type BotCategory, type BotHistory, type BotPick, type BotPredictions, type HistoryEvent } from '@/lib/bot/types';
import { pct } from '@/lib/community/ranking';
import { dayLabel, hm } from '@/lib/live/time';
import { Coin } from './wallet';

const md = (iso: string) => {
  const d = new Date(Date.parse(iso) + 9 * 3600e3);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};

export function Summary30({ h }: { h: BotHistory }) {
  const days = h.daily.slice(-30);
  const sum = (f: (d: BotHistory['daily'][number]) => number) => days.reduce((a, d) => a + (f(d) || 0), 0);
  const msgs = sum((d) => d.messages);
  const vc = sum((d) => d.vc_seconds);
  const xp = sum((d) => d.xp);
  const dp = sum((d) => d.dp);
  const tiles: [string, React.ReactNode, string, string][] = [
    ['メッセージ', n(msgs), '件', `1日平均 ${n(Math.round(msgs / Math.max(1, days.length)))}件`],
    ['ボイス', vc >= 3600 ? n(Math.floor(vc / 3600)) : n(Math.floor(vc / 60)), vc >= 3600 ? '時間' : '分', formatDuration(vc)],
    ['獲得 XP', n(xp), 'XP', ''],
    ['獲得 FP', <><Coin />{n(dp)}</>, 'FP', 'チャット・ボイスの分も含む'],
  ];
  return (
    <dl className="mb-sum">
      {tiles.map(([l, v, u, note]) => (
        <div key={l} className="mb-sum-t">
          <dt>{l}</dt>
          <dd><b>{v}</b><small>{u}</small></dd>
          {note ? <dd className="mb-sum-note">{note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

export function Ledger({ h }: { h: BotHistory }) {
  if (!h.ledger.length) return <p className="cm-empty">まだ FP の記録がありません。</p>;
  const first = h.ledger.slice(0, 12);
  const rest = h.ledger.slice(12);
  const row = (e: BotHistory['ledger'][number], i: number) => (
    <li key={`${e.at}-${i}`} className={`mb-led${e.amount < 0 ? ' is-minus' : ''}`}>
      <time dateTime={e.at}>{md(e.at)}<small>{hm(e.at)}</small></time>
      <span className="mb-led-l">{e.label || e.reason}</span>
      <b className="mb-led-a">{signed(e.amount)}<small>FP</small></b>
    </li>
  );
  return (
    <div className="mb-ledger">
      <ol>{first.map(row)}</ol>
      {rest.length ? (
        <details className="mb-more">
          <summary>さらに {rest.length}件を見る</summary>
          <ol>{rest.map((e, i) => row(e, i + 12))}</ol>
        </details>
      ) : null}
      <p className="cm-note">チャット・ボイスでの細かい加算は含みません(最新100件まで)。</p>
    </div>
  );
}

const EV_LABEL: Record<HistoryEvent['type'], string> = { achievement: '実績', item: 'アイテム', level: 'レベル' };

export function Events({ events }: { events: HistoryEvent[] }) {
  if (!events.length) return <p className="cm-empty">まだ出来事はありません。</p>;
  return (
    <ol className="mb-events">
      {events.slice(0, 20).map((e, i) => (
        <li key={`${e.at}-${i}`} className={`mb-ev mb-ev--${e.type}`}>
          <span className="mb-ev-k">{EV_LABEL[e.type] || e.type}</span>
          <span className="mb-ev-l">{e.label}</span>
          <time dateTime={e.at}>{dayLabel(e.at)}</time>
        </li>
      ))}
    </ol>
  );
}

export function AchievementBoard({ list, categories }: { list: BotAchievement[]; categories: BotCategory[] }) {
  if (!list.length) return <p className="cm-empty">実績はまだありません。</p>;
  const cats = [...categories];
  for (const a of list) if (!cats.some((c) => c.key === a.category)) cats.push({ key: a.category, name: a.category || 'そのほか', color: '' });
  const groups = cats.map((c) => ({ c, items: list.filter((a) => a.category === c.key) })).filter((g) => g.items.length);
  const done = list.filter((a) => a.unlocked).length;
  return (
    <>
      <div className="mb-ach-total">
        <span><b>{done}</b> / {list.length} 解除</span>
        <span className="mb-pbar mb-pbar--lg" aria-hidden="true"><i style={{ width: `${(done / list.length) * 100}%` }} /></span>
      </div>
      <div className="mb-ach">
        {groups.map(({ c, items }) => {
          const got = items.filter((a) => a.unlocked).length;
          return (
            <section key={c.key} className="mb-ach-g" style={{ ['--cat' as string]: safeHex(c.color) || 'var(--red)' }} aria-label={c.name}>
              <h4>
                <span className="mb-ach-dot" aria-hidden="true" />
                {c.name}
                <span className="mb-ach-n">{got}<small> / {items.length}</small></span>
              </h4>
              <ul>
                {[...items].sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.progress / Math.max(1, b.goal) - a.progress / Math.max(1, a.goal)).map((a) => {
                  const p = a.unlocked ? 1 : Math.max(0, Math.min(1, a.progress / Math.max(1, a.goal)));
                  const rewards = [a.reward_dp ? `${n(a.reward_dp)} FP` : '', a.reward_xp ? `${n(a.reward_xp)} XP` : '', a.reward_title ? `称号「${a.reward_title}」` : ''].filter(Boolean);
                  return (
                    <li key={a.id} className={`mb-a${a.unlocked ? ' is-done' : ''}${a.secret && !a.unlocked ? ' is-secret' : ''}`}>
                      <span className="mb-a-ic" aria-hidden="true">{a.unlocked ? <IconCheck size={14} /> : null}</span>
                      <span className="mb-a-b">
                        <span className="mb-a-name">{a.name}{a.secret ? <span className="mb-a-sec">シークレット</span> : null}</span>
                        <span className="mb-a-desc">{a.secret && !a.unlocked ? a.hint || a.description : a.description}</span>
                        {a.unlocked ? (
                          <span className="mb-a-when">{a.unlocked_at ? `${dayLabel(a.unlocked_at, true)} に解除` : '解除済み'}{rewards.length ? ` · 報酬 ${rewards.join(' / ')}` : ''}</span>
                        ) : (
                          <span className="mb-a-prog">
                            <span className="mb-pbar" role="progressbar" aria-label={`${a.name}の進み具合`} aria-valuemin={0} aria-valuemax={a.goal} aria-valuenow={a.progress}>
                              <i style={{ width: `${(p * 100).toFixed(1)}%` }} />
                            </span>
                            <span className="mb-a-num">{n(a.progress)} / {n(a.goal)}</span>
                            {rewards.length ? <span className="mb-a-rw">報酬 {rewards.join(' / ')}</span> : null}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

export function PredictionsLive({ p, picks }: { p: BotPredictions; picks: BotPick[] }) {
  const acc = p.total > 0 ? p.correct / p.total : 0;
  return (
    <div className="mb-pred">
      {p.total > 0 ? (
        <div className="cm-pred">
          <div className="cm-pred-main">
            <span className="cm-pred-l">的中率</span>
            <b>{pct(acc)}</b>
            <span className="cm-pred-sub">{n(p.correct)} / {n(p.total)} 的中{p.rank_accuracy ? ` · 的中率 ${p.rank_accuracy}位` : ''}</span>
          </div>
          <dl className="cm-stats cm-stats--pred">
            <div className="cm-stat"><dt>いまの連続的中</dt><dd><b>{p.current_streak}</b><small>連続</small></dd></div>
            <div className="cm-stat"><dt>最高連続的中</dt><dd><b>{p.best_streak}</b><small>連続</small></dd></div>
            <div className="cm-stat"><dt>予想の収支</dt><dd><b>{signed(p.profit)}</b><small>FP</small></dd></div>
          </dl>
        </div>
      ) : (
        <p className="cm-empty">まだ予想の記録がありません。Discord サーバーの試合予想に参加すると、ここに成績が出ます。</p>
      )}
      <h4 className="mb-picks-h">結果待ちの予想<span>{picks.length}</span></h4>
      {picks.length ? (
        <ul className="mb-picks">
          {picks.map((x) => (
            <li key={x.id} className="mb-pick">
              <span className="mb-pick-t">{x.title}</span>
              <span className="mb-pick-c"><span className="mb-pick-l">予想</span>{x.choice_name}</span>
              <span className="mb-pick-b"><Coin />{n(x.bet)}<small>FP</small></span>
              <span className="mb-pick-d">締切 {dayLabel(x.closes_at)} {hm(x.closes_at)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-slot-empty">いまは結果待ちの予想はありません。</p>
      )}
    </div>
  );
}
