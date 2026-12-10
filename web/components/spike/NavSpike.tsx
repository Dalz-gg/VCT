'use client';
// C. Page-transition indicator: after an internal link click, if the next page takes longer than 200 ms,
// a small chip with a charging spike appears under the header; it goes away when the route changes.
// Skipped while the full loading screen (app/loading.tsx) is up.
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Spike } from './Spike';

export function NavSpike() {
  const path = usePathname();
  const [on, setOn] = useState(false);
  const t = useRef<number[]>([]);

  const stop = () => {
    t.current.forEach(clearTimeout);
    t.current = [];
    setOn(false);
  };

  useEffect(stop, [path]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      // (next/link always calls preventDefault, so defaultPrevented can't be used here)
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target && a.target !== '_self' || a.hasAttribute('download')) return;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin) return;
      if (u.pathname === location.pathname && u.search === location.search) return; // same page / hash only
      t.current.forEach(clearTimeout);
      t.current = [
        window.setTimeout(() => { if (!document.querySelector('.ld-screen')) setOn(true); }, 200),
        window.setTimeout(() => setOn(false), 8000),
      ];
    };
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('click', onClick);
      t.current.forEach(clearTimeout);
    };
  }, []);

  return (
    <div className={`nav-spk${on ? ' is-on' : ''}`} role="status" aria-live="polite">
      {on ? (
        <>
          <Spike size={40} state="charge" />
          <span className="nav-spk-t"><b>LOADING</b><span className="nav-spk-bar" /></span>
          <span className="sr-only">読み込み中</span>
        </>
      ) : null}
    </div>
  );
}
