'use client';
// Progressive tabs for the LIVE pages. Server-rendered as anchor links + every panel in order (works without JS:
// the links jump to the sections). With JS (html.js, set before paint) only the current panel shows — CSS hides the
// others before hydration, so nothing jumps — and the tabs become ARIA tabs with a sliding indicator.
// hash: the URL hash follows the tab (#bracket …); a hash that points into a panel (#stage-playoffs, old #days anchors)
// opens that panel. State lives in React, so it survives router.refresh() from LiveRefresher.
// children: exactly one element per tab, in order — wrap fragments / arrays in a <div> (they are flattened).
import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export interface TabItem {
  id: string;
  label: ReactNode;
  /** small number / note after the label */
  badge?: ReactNode;
  /** heading shown above the panel when tabs are not active (no JS) */
  title?: string;
  /** marks the tab (e.g. a day with a live match) */
  live?: boolean;
  /** space separated tokens for CSS filters (tournament slugs) */
  tokens?: string;
}

const useIso = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function LiveTabs({ items, children, variant = 'line', hash = false, sticky = false, label, initial, cls = '' }: {
  items: TabItem[];
  children: ReactNode;
  variant?: 'line' | 'chips' | 'seg';
  hash?: boolean;
  sticky?: boolean;
  label: string;
  initial?: string;
  cls?: string;
}) {
  const panels = Children.toArray(children);
  const first = initial && items.some((t) => t.id === initial) ? initial : items[0]?.id;
  const [cur, setCur] = useState(first);
  const [ready, setReady] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const indRef = useRef<HTMLSpanElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    const list = listRef.current;
    const ind = indRef.current;
    const a = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!list || !ind || !a) return;
    ind.style.width = `${a.offsetWidth}px`;
    ind.style.transform = `translateX(${a.offsetLeft}px)`;
    if (variant === 'seg') ind.style.height = `${a.offsetHeight}px`;
  }, [variant]);

  // pick the tab from the URL hash (the tab itself, or an element inside its panel)
  const fromHash = useCallback(() => {
    const h = decodeURIComponent(location.hash.slice(1));
    if (!h) return null;
    if (items.some((t) => t.id === h)) return h;
    const el = document.getElementById(h);
    const p = el?.closest<HTMLElement>('[data-lt-panel]');
    return p && rootRef.current?.contains(p) ? p.getAttribute('data-lt-panel') : null;
  }, [items]);

  useEffect(() => {
    setReady(true);
    if (!hash) return;
    const h = fromHash();
    if (h) setCur(h);
    const on = () => {
      const x = fromHash();
      if (x) setCur(x);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, [hash, fromHash]);

  useIso(() => {
    place();
    const list = listRef.current;
    const a = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    // keep the current chip visible in a horizontally scrolling list (never scrolls the page)
    if (list && a && list.scrollWidth > list.clientWidth) {
      const left = a.offsetLeft - (list.clientWidth - a.offsetWidth) / 2;
      list.scrollTo({ left: Math.max(0, left), behavior: ready ? 'smooth' : 'auto' });
    }
  }, [cur, ready, place]);

  useEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(place);
    ro.observe(list);
    document.fonts?.ready.then(place).catch(() => {});
    return () => ro.disconnect();
  }, [place]);

  const select = (id: string, focus = false) => {
    setCur(id);
    if (hash && history.replaceState) history.replaceState(history.state, '', `#${id}`);
    if (focus) listRef.current?.querySelector<HTMLElement>(`[data-lt-tab="${id}"]`)?.focus();
  };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    let n: number | null = null;
    if (e.key === 'ArrowRight') n = (i + 1) % items.length;
    if (e.key === 'ArrowLeft') n = (i - 1 + items.length) % items.length;
    if (e.key === 'Home') n = 0;
    if (e.key === 'End') n = items.length - 1;
    if (n !== null) {
      e.preventDefault();
      select(items[n].id, true);
    }
  };

  return (
    <div ref={rootRef} className={`lt lt--${variant}${sticky ? ' lt--sticky' : ''}${ready ? ' is-ready' : ''}${cls ? ` ${cls}` : ''}`}>
      <div className="lt-bar">
        <div ref={listRef} className="lt-list" role={ready ? 'tablist' : undefined} aria-label={label}>
          {items.map((t, i) => {
            const on = t.id === cur;
            return (
              <a
                key={t.id}
                href={`#${t.id}`}
                data-lt-tab={t.id}
                data-tokens={t.tokens}
                className={`lt-tab${t.live ? ' is-live' : ''}`}
                role={ready ? 'tab' : undefined}
                aria-selected={ready ? on : undefined}
                aria-controls={ready ? t.id : undefined}
                id={`${t.id}-tab`}
                tabIndex={ready && !on ? -1 : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  select(t.id);
                }}
                onKeyDown={(e) => onKey(e, i)}
              >
                {t.live ? <i className="lt-live" aria-hidden="true" /> : null}
                <span className="lt-label">{t.label}</span>
                {t.badge != null ? <span className="lt-badge">{t.badge}</span> : null}
              </a>
            );
          })}
          <span ref={indRef} className="lt-ind" aria-hidden="true" />
        </div>
      </div>
      {items.map((t, i) => (
        <section
          key={t.id}
          id={t.id}
          data-lt-panel={t.id}
          className={`lt-panel${t.id === cur ? ' is-on' : ''}`}
          role={ready ? 'tabpanel' : undefined}
          aria-labelledby={ready ? `${t.id}-tab` : undefined}
          tabIndex={ready ? -1 : undefined}
        >
          {t.title ? <h2 className="lt-ph">{t.title}</h2> : null}
          {panels[i]}
        </section>
      ))}
    </div>
  );
}
