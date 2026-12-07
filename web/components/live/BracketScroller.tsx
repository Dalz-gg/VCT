'use client';
// Horizontal scroll container of the bracket. Only this box scrolls (never the page). On load the live / next
// match (data-focus) is brought into view; while the bracket is wider than the screen a 「← 横にスクロール →」
// hint is shown until the first scroll, and the edges fade to show there is more. Without JS it simply scrolls.
import { useEffect, useRef, useState, type ReactNode } from 'react';

export function BracketScroller({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  const [ready, setReady] = useState(false);
  const [moved, setMoved] = useState(false);
  const [edge, setEdge] = useState({ start: true, end: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let programmatic = false;
    const measure = () => {
      const o = el.scrollWidth > el.clientWidth + 4;
      setOver(o);
      setEdge({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
    };
    // bring the live / next match into view (horizontally only — the page does not move)
    const f = el.querySelector<HTMLElement>('[data-focus]');
    if (f && el.scrollWidth > el.clientWidth + 4) {
      const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
      const x = f.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft - pad;
      if (x > 8) {
        programmatic = true;
        el.scrollTo({ left: x, behavior: 'instant' as ScrollBehavior });
        window.setTimeout(() => (programmatic = false), 250);
      }
    }
    measure();
    setReady(true);
    const onScroll = () => {
      if (!programmatic) setMoved(true);
      setEdge({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => {
      el.removeEventListener('scroll', onScroll);
      ro?.disconnect();
    };
  }, []);
  const cls = ['bk', over ? 'is-over' : '', edge.start ? 'at-start' : '', edge.end ? 'at-end' : ''].filter(Boolean).join(' ');
  return (
    <div className={cls}>
      {/* server-rendered (phones / tablets only, by CSS) so it takes no layout shift; hidden when it fits or after a scroll */}
      <p className={`bk-hint${moved ? ' is-gone' : ''}${ready && !over ? ' is-none' : ''}`} aria-hidden="true">
        <span>←</span> 横にスクロール <span>→</span>
      </p>
      <div ref={ref} className="bk-scroll" tabIndex={0} role="region" aria-label={`${label}(横にスクロールできます)`}>
        {children}
      </div>
    </div>
  );
}
