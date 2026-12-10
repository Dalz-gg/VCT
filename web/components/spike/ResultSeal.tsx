'use client';
// B. Finished match: the series score and the result stay sealed (spoiler guard) until 「結果を見る」.
// The button detonates the spike — white sphere, ground ring, streaks, cracks, a screen flash — and the score lands.
// Revealed match ids are remembered in localStorage; the inline script in the root layout adds html.rv-open on the
// first paint of a remembered match, so returning visitors never see the seal flash. A match that turns from LIVE to
// finished while the page is open opens by itself.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Spike } from './Spike';

const KEY = 'vctfan:revealed';
const BLAST_OPEN_MS = 1100;
const BLAST_END_MS = 2300;

function readIds(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}
function remember(id: string) {
  try {
    const ids = readIds().filter((x) => x !== id);
    ids.push(id);
    localStorage.setItem(KEY, JSON.stringify(ids.slice(-300)));
  } catch {
    /* private mode etc.: the seal just comes back next time */
  }
}
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

type Ctx = { blowing: boolean; reveal: (fromBelow?: boolean) => void; skip: () => void };
const SealCtx = createContext<Ctx | null>(null);

export function ResultSeal({ id, status, children }: { id: string; status: string; children: ReactNode }) {
  const sealed = status === 'finished';
  const [open, setOpen] = useState(false);
  const [landed, setLanded] = useState(false);
  const [blowing, setBlowing] = useState(false);
  const timers = useRef<number[]>([]);
  const prev = useRef(status);

  // Before paint: a remembered match opens; the first-paint flag from the layout script is no longer needed.
  useLayoutEffect(() => {
    if (readIds().includes(id)) setOpen(true);
    document.documentElement.classList.remove('rv-open');
  }, [id]);

  // LIVE → finished while watching: open it, with the score landing.
  useEffect(() => {
    if (prev.current === 'live' && status === 'finished') {
      remember(id);
      setOpen(true);
      setLanded(true);
    }
    prev.current = status;
  }, [status, id]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const finish = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    remember(id);
    setOpen(true);
    setBlowing(false);
  }, [id]);

  const reveal = useCallback(
    (fromBelow?: boolean) => {
      if (blowing || open) return;
      if (calm()) return finish();
      const go = () => {
        setBlowing(true);
        timers.current.push(
          window.setTimeout(() => {
            remember(id);
            setOpen(true);
            setLanded(true);
          }, BLAST_OPEN_MS),
          window.setTimeout(() => setBlowing(false), BLAST_END_MS),
        );
      };
      if (fromBelow) {
        document.querySelector('.mseal .mh')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        timers.current.push(window.setTimeout(go, 450));
      } else go();
    },
    [blowing, open, finish, id],
  );

  const cls = ['mseal', sealed ? 'is-sealed' : '', open ? 'is-open' : '', blowing ? 'is-blowing' : '', landed ? 'is-landed' : ''].filter(Boolean).join(' ');
  return (
    <SealCtx.Provider value={{ blowing, reveal, skip: finish }}>
      <div className={cls}>{children}</div>
    </SealCtx.Provider>
  );
}

// Streak angles / delays and the crack shapes are fixed so the server and client agree.
const STREAKS = [0, 27, 49, 76, 101, 128, 151, 178, 203, 229, 252, 281, 306, 333].map((r, i) => ({ r, d: (i * 7) % 5 }));
const CRACKS = [
  '320,110 250,96 150,104 60,88 150,112 240,108',
  '320,110 380,92 470,98 590,80 480,108 390,104',
  '320,110 290,140 230,170 170,210 250,160 300,134',
  '320,110 350,142 420,166 500,200 410,150 345,128',
  '320,110 300,70 270,36 310,72',
  '320,110 340,74 372,40 336,78',
];

function Blast() {
  const ctx = useContext(SealCtx);
  return (
    <>
      <div className="bl" aria-hidden="true">
        <span className="bl-cracks">
          <svg viewBox="0 0 640 220" width="100%" height="100%">
            {CRACKS.map((p) => <polygon key={p} points={p} />)}
          </svg>
        </span>
        <span className="bl-ring" />
        <span className="bl-sphere" />
        <span className="bl-streaks">
          {STREAKS.map(({ r, d }) => <i key={r} style={{ ['--r' as string]: `${r}deg`, ['--d' as string]: d } as CSSProperties} />)}
        </span>
      </div>
      {/* fixed layers go to <body>: the header board is transformed, which would trap position:fixed */}
      {createPortal(
        <>
          <span className="bl-flash" aria-hidden="true" />
          <button type="button" className="rs-skip" onClick={ctx?.skip}>スキップ</button>
        </>,
        document.body,
      )}
    </>
  );
}

// The gate in the header's middle column (replaces the series score while sealed).
export function SealGate() {
  const ctx = useContext(SealCtx);
  if (!ctx) return null;
  return (
    <>
      <div className="rs-gate">
        <Spike size={92} state={ctx.blowing ? 'hot' : 'armed'} beat={1.6} />
        <button type="button" className="btn btn--sm btn--solid" onClick={() => ctx.reveal()}>結果を見る</button>
        <p className="rs-note">ネタバレ防止のため結果を隠しています</p>
      </div>
      {ctx.blowing ? <Blast /> : null}
    </>
  );
}

// Wraps a block that would spoil the result (scores, stats): blurred under a cover while sealed.
export function RsHide({ children }: { children: ReactNode }) {
  const ctx = useContext(SealCtx);
  return (
    <div className="rs-hide">
      {children}
      <div className="rs-cover">
        <p>結果は上の「結果を見る」で表示されます</p>
        <button type="button" className="btn btn--sm btn--solid" onClick={() => ctx?.reveal(true)}>結果を見る</button>
      </div>
    </div>
  );
}
