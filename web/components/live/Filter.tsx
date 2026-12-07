'use client';
// Tournament filter chips for /live/schedule and /live/results. Cards carry data-t="<tournament slug>"; the filter
// writes one CSS rule (no DOM changes to server-rendered cards, so router.refresh() keeps working). Groups / day tabs
// without a match of the chosen tournament are hidden / dimmed (data-tokens), and an empty note shows instead.
// Without JS the chips are not shown and everything is listed.
import { useState, type ReactNode } from 'react';

export function TournamentFilter({ options, children, label = '大会で絞り込み' }: {
  options: { slug: string; name: string; n: number }[];
  children: ReactNode;
  label?: string;
}) {
  const [cur, setCur] = useState('');
  const ok = /^[a-z0-9-]+$/.test(cur);
  const css = cur && ok
    ? `.flt [data-t]:not([data-t="${cur}"]){display:none!important}` +
      `.flt [data-group]:not(:has([data-t="${cur}"])){display:none!important}` +
      `.flt .lt-tab[data-tokens]:not([data-tokens~="${cur}"]){opacity:.38}` +
      `.flt .lt-panel:not(:has([data-t="${cur}"])) .flt-none{display:block}`
    : '';
  return (
    <div className="flt">
      {options.length > 1 ? (
        <div className="flt-chips" role="group" aria-label={label}>
          <button type="button" className="flt-chip" aria-pressed={!cur} onClick={() => setCur('')}>
            すべて
          </button>
          {options.map((o) => (
            <button key={o.slug} type="button" className="flt-chip" aria-pressed={cur === o.slug} onClick={() => setCur(o.slug)}>
              {o.name}
              <small>{o.n}</small>
            </button>
          ))}
        </div>
      ) : null}
      {css ? <style>{css}</style> : null}
      {children}
    </div>
  );
}

/** 「もっと見る」: everything after the first part stays hidden (JS only) until the button is pressed. */
export function ShowMore({ children, label = 'もっと見る' }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`more-box${open ? ' is-open' : ''}`}>
      <div className="more-box-body">{children}</div>
      {!open ? (
        <button type="button" className="more-bar more-box-btn" onClick={() => setOpen(true)}>
          <span className="more-t">{label}</span>
          <span className="arrow" aria-hidden="true">↓</span>
        </button>
      ) : null}
    </div>
  );
}
