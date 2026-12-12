'use client';
// /me/blackjack — the FP blackjack table. The bot deals and settles every hand (bot-actions → /games/blackjack); this
// component only animates what came back: cards fly in from the shoe, the hole card turns over, the dealer draws one
// card at a time, then the result banner and the FP count. Keyboard: H ヒット / S スタンド / D ダブル / P スプリット /
// Enter 配る. Off-motion users get the same flow without movement.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { bjAct, bjLoad, bjStart, type ActionResult } from '@/app/me/bot-actions';
import {
  BJ_CHIPS, BJ_RESULT_LABEL, cardFace, dKey, pKey, planDeal, type BjAction, type BjGame, type BjHand, type BjResult, type BjTable, type DealPlan,
} from '@/lib/bot/blackjack';
import { Coin, FpCounter, useWallet } from './wallet';

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fp = (n: number) => n.toLocaleString('ja-JP');
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fp(Math.abs(n))}`;
const BET_KEY = 'vct-bj-bet';

const ACTION_UI: Record<BjAction, { label: string; en: string; key: string }> = {
  hit: { label: 'ヒット', en: 'HIT', key: 'H' },
  stand: { label: 'スタンド', en: 'STAND', key: 'S' },
  double: { label: 'ダブル', en: 'DOUBLE', key: 'D' },
  split: { label: 'スプリット', en: 'SPLIT', key: 'P' },
};
const KEY_ACTION: Record<string, BjAction> = { h: 'hit', s: 'stand', d: 'double', p: 'split' };

const RESULT_EN: Record<BjResult, string> = { win: 'WIN', lose: 'LOSE', push: 'PUSH', blackjack: 'BLACKJACK' };

// ---------- one card ----------
function Card({ code, delay, flipAt, small }: { code: string | null; delay?: number; flipAt?: number | null; small?: boolean }) {
  const face = code ? cardFace(code) : null;
  const cls = ['bj-card'];
  if (delay !== undefined) cls.push('is-deal');
  if (small) cls.push('is-small');
  const inner = ['bj-card-in'];
  if (!code) inner.push('is-down');
  else if (flipAt !== undefined && flipAt !== null) inner.push('is-flip');
  const style = { ['--d' as string]: `${delay ?? 0}ms`, ['--fd' as string]: `${flipAt ?? 0}ms` } as CSSProperties;
  return (
    <span className={cls.join(' ')} style={style} role="img" aria-label={face ? face.name : '伏せたカード'}>
      <span className={inner.join(' ')}>
        <span className={`bj-face bj-front${face?.red ? ' is-red' : ''}`} aria-hidden="true">
          {face ? (
            <>
              <span className="bj-ix"><b>{face.label}</b><i>{face.pip}</i></span>
              <span className="bj-pip">{face.pip}</span>
              <span className="bj-ix bj-ix--r"><b>{face.label}</b><i>{face.pip}</i></span>
            </>
          ) : null}
        </span>
        <span className="bj-face bj-back" aria-hidden="true"><span className="bj-back-mark" /></span>
      </span>
    </span>
  );
}

// ---------- count-up for the result banner ----------
function useCount(target: number, run: boolean) {
  const [v, setV] = useState(run ? 0 : target);
  useEffect(() => {
    if (!run || reduced()) {
      setV(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const D = 900;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / D);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, run]);
  return v;
}

function overallOf(g: BjGame): BjResult {
  const rs = g.hands.map((h) => h.result);
  if (rs.length === 1) return rs[0] || 'lose';
  const net = g.result?.net ?? 0;
  return net > 0 ? 'win' : net < 0 ? 'lose' : 'push';
}

function Banner({ game }: { game: BjGame }) {
  const r = overallOf(game);
  const net = game.result?.net ?? 0;
  const n = useCount(net, true);
  return (
    <div className={`bj-banner is-${r}`} role="status" aria-live="polite">
      <span className="bj-banner-en en" aria-hidden="true">{RESULT_EN[r]}</span>
      <span className="bj-banner-t">
        <b>{BJ_RESULT_LABEL[r]}</b>
        <span className="bj-banner-fp"><Coin />{signed(n)}<small>FP</small></span>
        {game.result ? <span className="bj-banner-sub">ベット {fp(game.result.bet_total)} FP・払い戻し {fp(game.result.payout)} FP</span> : null}
      </span>
      {net > 0 && !reduced() ? (
        <span className="bj-burst" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => <i key={i} style={{ ['--a' as string]: `${i * 30 + 8}deg`, ['--r' as string]: `${90 + (i % 3) * 34}px` }} />)}
        </span>
      ) : null}
    </div>
  );
}

// ---------- a hand ----------
function HandView({ hand, idx, count, gameId, plan, shown, active }: {
  hand: BjHand; idx: number; count: number; gameId: string; plan: DealPlan; shown: BjHand | null; active: boolean;
}) {
  const st = shown?.status;
  const res = shown?.result;
  const tag = res ? BJ_RESULT_LABEL[res] : st === 'bust' ? 'バースト' : st === 'blackjack' ? 'ブラックジャック' : null;
  const tone = res === 'win' || res === 'blackjack' || st === 'blackjack' ? 'win' : res === 'lose' || st === 'bust' ? 'lose' : res === 'push' ? 'push' : '';
  return (
    <div className={`bj-hand${active ? ' is-active' : ''}${tone ? ` is-${tone}` : ''}${st === 'bust' ? ' is-bust' : ''}`}>
      <div className="bj-hand-head">
        {count > 1 ? <span className="bj-hand-no">HAND {idx + 1}</span> : <span className="bj-hand-no">YOU</span>}
        <span className="bj-score" aria-label={`合計 ${shown?.score ?? '?'}`}>
          {shown ? (shown.soft && (st === 'playing' || st === 'waiting') ? `${shown.score - 10} / ${shown.score}` : shown.score) : '–'}
        </span>
        {tag ? <span className={`bj-tag is-${tone || 'push'}`}>{tag}</span> : null}
        {active ? <span className="bj-turn">プレイ中</span> : null}
      </div>
      <div className="bj-cards" style={{ ['--n' as string]: hand.cards.length } as CSSProperties}>
        {hand.cards.map((c, i) => {
          const key = pKey(idx, i, c);
          return <Card key={`${gameId}-${key}`} code={c} delay={plan.delays[key]} />;
        })}
      </div>
      <div className="bj-bet">
        <span className="bj-chip bj-chip--sm" data-v={chipTone(hand.bet)} aria-hidden="true" />
        <span>BET <b>{fp(hand.bet)}</b> FP</span>
        {hand.doubled ? <span className="bj-x2">×2</span> : null}
        {shown?.payout ? <span className="bj-pay">+{fp(shown.payout)}</span> : null}
      </div>
    </div>
  );
}

function chipTone(v: number) {
  return v >= 1000 ? '1000' : v >= 500 ? '500' : v >= 100 ? '100' : v >= 50 ? '50' : '10';
}

// ---------- the table ----------
type View = { table: BjTable; plan: DealPlan };
const EMPTY_PLAN: DealPlan = { delays: {}, flipAt: null, settleAt: 0 };

export function BlackjackTable({ initial }: { initial: BjTable }) {
  const wallet = useWallet();
  const [view, setView] = useState<View>({ table: initial, plan: EMPTY_PLAN });
  // the table as it is once every card has landed (scores, tags, banner and buttons follow this one)
  const [shown, setShown] = useState<BjTable>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rules, setRules] = useState(false);
  const lim = initial.limits;
  const [bet, setBet] = useState<number>(() => initial.game?.bet || 100);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feltRef = useRef<HTMLDivElement>(null);
  const settled = shown === view.table;
  const game = view.table.game;
  const sgame = shown.game && game && shown.game.id === game.id ? shown.game : null;
  const playing = !!game && game.status === 'playing';

  // remembered bet (per browser; only a convenience)
  useEffect(() => {
    if (initial.game) return;
    try {
      const v = Number(localStorage.getItem(BET_KEY));
      if (Number.isInteger(v) && v >= lim.min && v <= lim.max) setBet(v);
    } catch { /* storage blocked */ }
  }, [initial.game, lim.min, lim.max]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const current = useRef(initial);
  const show = useCallback((next: BjTable) => {
    const plan = next.game ? planDeal(current.current.game, next.game) : EMPTY_PLAN;
    const wait = reduced() ? Math.min(plan.settleAt, 250) : plan.settleAt;
    current.current = next;
    setView({ table: next, plan });
    if (timer.current) clearTimeout(timer.current);
    // the bet leaves the wallet at once; winnings arrive with the banner
    if (next.game?.status !== 'finished') wallet.setDp(next.balance);
    const finish = () => {
      setShown(next);
      wallet.setDp(next.balance);
    };
    if (wait > 0) timer.current = setTimeout(finish, wait);
    else finish();
  }, [wallet]);

  const run = useCallback(async (p: Promise<ActionResult<BjTable>>) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await p;
      if (r.ok) {
        show(r.data);
      } else {
        setErr(r.msg);
        if (r.code === 'no_game' || r.code === 'game_in_progress' || r.code === 'bad_action') {
          const again = await bjLoad();
          if (again.ok) {
            current.current = again.data;
            setView({ table: again.data, plan: EMPTY_PLAN });
            setShown(again.data);
            wallet.setDp(again.data.balance);
          }
        }
      }
    } catch {
      setErr('通信できませんでした。しばらくしてから試してください。');
    } finally {
      setBusy(false);
    }
  }, [show, wallet]);

  const balance = wallet.dp;
  const betProblem = bet < lim.min ? `ベットは ${fp(lim.min)} FP から` : bet > lim.max ? `ベットは ${fp(lim.max)} FP まで` : bet > balance ? 'FP が足りません' : null;
  const canDeal = !playing && settled && !busy && !betProblem;

  const deal = useCallback(() => {
    if (!canDeal) return;
    try {
      localStorage.setItem(BET_KEY, String(bet));
    } catch { /* storage blocked */ }
    // phones: bring the felt to the top so the cards and the buttons are on screen together
    const el = feltRef.current;
    if (el && window.innerWidth < 768) {
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom + 96 > window.innerHeight) el.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    void run(bjStart(bet));
  }, [canDeal, bet, run]);

  const act = useCallback((a: BjAction) => {
    if (!game || !playing || !settled || busy || !game.actions.includes(a)) return;
    void run(bjAct(game.id, a));
  }, [game, playing, settled, busy, run]);

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) {
        if (e.key === 'Enter' && t.tagName === 'INPUT' && t.classList.contains('bj-bet-in')) {
          e.preventDefault();
          deal();
        }
        return;
      }
      const a = KEY_ACTION[e.key.toLowerCase()];
      if (a && playing) {
        e.preventDefault();
        act(a);
      } else if (e.key === 'Enter' && !playing) {
        // Enter deals, also right after picking a chip (instead of adding the same chip again)
        const onButton = t && (t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SUMMARY');
        if (onButton && !t.closest('.bj-chips, .bj-quick')) return;
        e.preventDefault();
        deal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act, deal, playing]);

  const addChip = (v: number) => setBet((b) => Math.min(lim.max, Math.max(0, (b || 0) + v)));
  const sum = shown.summary;
  const rate = sum.games ? Math.round((sum.wins / sum.games) * 100) : null;
  const dealerShown = sgame?.dealer ?? null;
  const cost = game && playing && game.active !== null ? game.hands[game.active].bet : 0;

  return (
    <div className={`bj${playing ? ' is-playing' : ''}${busy ? ' is-busy' : ''}`}>
      {/* status strip */}
      <div className="bj-top">
        <span className="bj-wallet">
          <span className="bj-wallet-l">FP 残高</span>
          <span className="bj-wallet-v"><Coin /><FpCounter value={balance} /><small>FP</small></span>
        </span>
        <dl className="bj-stats">
          <div><dt>プレイ</dt><dd>{fp(sum.games)}</dd></div>
          <div><dt>勝率</dt><dd>{rate === null ? '–' : `${rate}%`}</dd></div>
          <div><dt>通算</dt><dd className={sum.net > 0 ? 'is-up' : sum.net < 0 ? 'is-down' : ''}>{signed(sum.net)}</dd></div>
          <div><dt>最高</dt><dd>{sum.best > 0 ? `+${fp(sum.best)}` : '–'}</dd></div>
        </dl>
        <button type="button" className="bj-rules-btn" aria-expanded={rules} aria-controls="bj-rules" onClick={() => setRules((x) => !x)}>
          ルール
        </button>
      </div>

      {rules ? <Rules lim={lim} /> : null}

      {/* felt */}
      <div className="bj-felt" ref={feltRef}>
        <div className="bj-shoe" aria-hidden="true"><i /><i /><i /></div>
        <p className="bj-felt-rule en" aria-hidden="true">BLACKJACK PAYS 3 TO 2 · DEALER STANDS ON 17</p>

        <div className="bj-row bj-row--dealer">
          <div className="bj-hand bj-hand--dealer">
            <div className="bj-hand-head">
              <span className="bj-hand-no">DEALER</span>
              <span className="bj-score">{dealerShown ? (dealerShown.cards.some((c) => !c) ? `${dealerShown.score} + ?` : dealerShown.score) : '–'}</span>
              {sgame?.status === 'finished' && sgame.dealer.blackjack ? <span className="bj-tag is-lose">ブラックジャック</span> : null}
              {sgame?.status === 'finished' && sgame.dealer.score > 21 ? <span className="bj-tag is-win">バースト</span> : null}
            </div>
            <div className="bj-cards" style={{ ['--n' as string]: game?.dealer.cards.length || 2 } as CSSProperties}>
              {game ? game.dealer.cards.map((c, i) => {
                const key = dKey(i, c);
                return <Card key={`${game.id}-${key}`} code={c} delay={view.plan.delays[key]} flipAt={i === 1 ? view.plan.flipAt : undefined} />;
              }) : <><span className="bj-slot" /><span className="bj-slot" /></>}
            </div>
          </div>
        </div>

        <div className="bj-mid">
          {settled && shown.game?.status === 'finished' ? <Banner key={shown.game.id} game={shown.game} /> : null}
          {!game ? <p className="bj-hello">チップを選んで <b>配る</b> を押すとゲームが始まります</p> : null}
        </div>

        <div className={`bj-row bj-row--you${game && game.hands.length > 1 ? ' is-split' : ''}`}>
          {game ? game.hands.map((h, i) => (
            <HandView
              key={`${game.id}-h${i}`} hand={h} idx={i} count={game.hands.length} gameId={game.id} plan={view.plan}
              shown={sgame ? sgame.hands[i] ?? null : null} active={playing && settled && game.active === i && game.hands.length > 1}
            />
          )) : (
            <div className="bj-hand"><div className="bj-hand-head"><span className="bj-hand-no">YOU</span></div><div className="bj-cards"><span className="bj-slot" /><span className="bj-slot" /></div></div>
          )}
        </div>
      </div>

      {err ? <p className="bj-err" role="alert">{err}</p> : null}

      {/* controls */}
      <div className="bj-ctl">
        {playing ? (
          <div className="bj-acts">
            {(['hit', 'stand', 'double', 'split'] as BjAction[]).map((a) => {
              const ok = settled && !busy && game!.actions.includes(a);
              const extra = a === 'double' || a === 'split';
              return (
                <button key={a} type="button" className={`bj-act bj-act--${a}`} disabled={!ok} onClick={() => act(a)} aria-keyshortcuts={ACTION_UI[a].key}>
                  <span className="bj-act-en en" aria-hidden="true">{ACTION_UI[a].en}</span>
                  <b>{ACTION_UI[a].label}</b>
                  {extra ? <small>+{fp(cost)} FP</small> : null}
                  <kbd aria-hidden="true">{ACTION_UI[a].key}</kbd>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="bj-betbar">
            <div className="bj-chips" role="group" aria-label="チップを足す">
              {BJ_CHIPS.map((v) => (
                <button key={v} type="button" className="bj-chip" data-v={String(v)} onClick={() => addChip(v)} disabled={busy} aria-label={`${v} FP 足す`}>
                  <span>{v >= 1000 ? '1K' : v}</span>
                </button>
              ))}
            </div>
            <div className="bj-betline">
              <label className="bj-bet-field">
                <span>ベット</span>
                <input
                  className="bj-bet-in" type="number" inputMode="numeric" min={lim.min} max={lim.max} step={10} value={bet || ''}
                  onChange={(e) => setBet(Math.max(0, Math.min(lim.max * 10, Math.floor(Number(e.target.value) || 0))))}
                />
                <small>FP</small>
              </label>
              <div className="bj-quick">
                <button type="button" onClick={() => setBet(0)} disabled={busy}>クリア</button>
                <button type="button" onClick={() => setBet((b) => Math.max(lim.min, Math.floor(b / 2)))} disabled={busy}>½</button>
                <button type="button" onClick={() => setBet((b) => Math.min(lim.max, Math.max(lim.min, b * 2)))} disabled={busy}>×2</button>
                <button type="button" onClick={() => setBet(Math.max(lim.min, Math.min(lim.max, Math.floor(balance / 10) * 10)))} disabled={busy}>MAX</button>
              </div>
              <button type="button" className="bj-deal" onClick={deal} disabled={!canDeal} aria-keyshortcuts="Enter">
                <span className="bj-act-en en" aria-hidden="true">DEAL</span>
                <b>{shown.game?.status === 'finished' ? 'もう一度' : '配る'}</b>
                <kbd aria-hidden="true">Enter</kbd>
              </button>
            </div>
            <p className="bj-betnote">{betProblem && bet > 0 ? betProblem : `${fp(lim.min)}〜${fp(lim.max)} FP。チップを押すと足されます。`}</p>
          </div>
        )}
      </div>

      {/* recent */}
      {sum.recent.length ? (
        <div className="bj-recent">
          <span className="bj-recent-l">直近の結果</span>
          <ol>
            {sum.recent.map((r) => (
              <li key={r.id} className={`is-${r.net > 0 ? 'win' : r.net < 0 ? 'lose' : 'push'}`} title={`${BJ_RESULT_LABEL[r.result]}（${signed(r.net)} FP）`}>
                <b>{r.result === 'blackjack' ? 'BJ' : r.result === 'win' ? 'W' : r.result === 'lose' ? 'L' : 'P'}</b>
                <small>{signed(r.net)}</small>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

function Rules({ lim }: { lim: { min: number; max: number } }) {
  const items: [string, ReactNode][] = [
    ['目的', 'カードの合計をディーラーより 21 に近づけます。21 を超えたらバースト（負け）。'],
    ['数え方', '2〜10 はそのまま、J・Q・K は 10、A は 1 か 11 の都合のいいほう。'],
    ['ヒット / スタンド', 'ヒットで 1 枚引く。スタンドでそのハンドを終わりにします。'],
    ['ダブル', '最初の 2 枚のときだけ。ベットを 2 倍にして 1 枚だけ引いて終わり。'],
    ['スプリット', '同じ数字の 2 枚を 2 つのハンドに分けます（1 回まで・同額を追加）。A を分けたときは 1 枚ずつで終わり。'],
    ['ディーラー', '17 以上になるまで引きます。'],
    ['払い戻し', '勝ちは 2 倍、最初の 2 枚で 21（ブラックジャック）は 2.5 倍、引き分けはベットが戻ります。'],
    ['ベット', `${fp(lim.min)}〜${fp(lim.max)} FP。30 分操作しないゲームは自動でスタンドして精算します。Discord の /blackjack と同じゲームです。`],
  ];
  return (
    <div className="bj-rules" id="bj-rules">
      <dl>
        {items.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <p className="bj-rules-keys">キーボード：<kbd>H</kbd> ヒット <kbd>S</kbd> スタンド <kbd>D</kbd> ダブル <kbd>P</kbd> スプリット <kbd>Enter</kbd> 配る</p>
    </div>
  );
}
