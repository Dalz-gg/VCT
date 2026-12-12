'use client';
// FP balance shared by the member widgets on one page (daily reward, shop, customize): the number animates (count
// up / down + a short colour flash) whenever it changes. Off under prefers-reduced-motion.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

/** FAN Point coin (same art as the Discord bot's emoji) */
export function Coin() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="cm-fp" src="/assets/img/community/fp-coin.png" alt="" width={128} height={128} />;
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function FpCounter({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const [dir, setDir] = useState<'up' | 'down' | null>(null);
  const cur = useRef(value);
  useEffect(() => {
    const start = cur.current;
    if (start === value) return;
    setDir(value > start ? 'up' : 'down');
    let raf = 0;
    let t: ReturnType<typeof setTimeout> | undefined;
    if (reduced()) {
      cur.current = value;
      setShown(value);
      t = setTimeout(() => setDir(null), 900);
    } else {
      const t0 = performance.now();
      const D = 850;
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / D);
        const v = Math.round(start + (value - start) * (1 - Math.pow(1 - p, 3)));
        cur.current = v;
        setShown(v);
        if (p < 1) raf = requestAnimationFrame(step);
        else t = setTimeout(() => setDir(null), 600);
      };
      raf = requestAnimationFrame(step);
    }
    return () => {
      cancelAnimationFrame(raf);
      if (t) clearTimeout(t);
    };
  }, [value]);
  return <span className={`mb-fp-num${dir ? ` is-${dir}` : ''}`}>{shown.toLocaleString('ja-JP')}</span>;
}

type Wallet = { dp: number; setDp: (n: number) => void; add: (n: number) => void; rev: number };
const WalletCtx = createContext<Wallet | null>(null);

export function WalletProvider({ initial, children }: { initial: number; children: ReactNode }) {
  const [dp, setDp] = useState(initial);
  // rev: bumped on every balance change so the profile card (which shows FP / level) is fetched again
  const [rev, setRev] = useState(0);
  const set = (n: number) => {
    setDp(n);
    setRev((r) => r + 1);
  };
  const add = (n: number) => {
    setDp((x) => x + n);
    setRev((r) => r + 1);
  };
  return <WalletCtx.Provider value={{ dp, setDp: set, add, rev }}>{children}</WalletCtx.Provider>;
}

/** balance revision (0 outside a WalletProvider) */
export const useWalletRev = () => useContext(WalletCtx)?.rev ?? 0;

export function useWallet(): Wallet {
  const w = useContext(WalletCtx);
  if (!w) throw new Error('WalletProvider missing');
  return w;
}

/** compact 「FP 残高 [coin] 4,820 FP」 for toolbars (shop) */
export function WalletChip() {
  const { dp } = useWallet();
  return (
    <span className="mb-chip">
      <span className="mb-chip-l">FP 残高</span>
      <span className="mb-chip-v">
        <Coin />
        <FpCounter value={dp} />
        <small>FP</small>
      </span>
    </span>
  );
}

/** FP tile inside the /me status block (a <dl> child) */
export function WalletStat() {
  const { dp } = useWallet();
  return (
    <div className="cm-stat">
      <dt>FP 残高</dt>
      <dd>
        <b className="mb-stat-fp"><Coin /><FpCounter value={dp} /></b>
        <small>FP</small>
      </dd>
    </div>
  );
}

/** 「[coin] 4,820 FP」 inline (shop menu card on /me) */
export function WalletInline() {
  const { dp } = useWallet();
  return (
    <span className="mb-inline-fp">
      <Coin />
      <FpCounter value={dp} />
      <small>FP</small>
    </span>
  );
}
