'use client';
// 「大会の種類」 on /format: five tabs (Open → Champions) along a red progress rail; the panel wipes in
// VALORANT-style when the tab changes. Arrow keys move between tabs.
import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { FormatEvent } from '@/lib/types';

const KIND: Record<string, string> = { open: 'オンライン予選', kickoff: '地域大会(LAN)', cup: '地域大会(LAN)', masters: '世界大会', champions: '世界大会' };

export function EventTabs({ events }: { events: FormatEvent[] }) {
  const [i, setI] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const e = events[i];
  const key = (ev: KeyboardEvent) => {
    const d = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    ev.preventDefault();
    const n = (i + d + events.length) % events.length;
    setI(n);
    tabs.current[n]?.focus();
  };
  if (!e) return null;
  return (
    <div className="evt" style={{ '--i': i, '--n': events.length } as CSSProperties}>
      <div className="evt-tabs" role="tablist" aria-label="大会の種類" onKeyDown={key}>
        {events.map((x, k) => (
          <button
            key={x.key}
            ref={(el) => {
              tabs.current[k] = el;
            }}
            type="button"
            role="tab"
            id={`evt-tab-${x.key}`}
            aria-selected={k === i}
            aria-controls="evt-panel"
            tabIndex={k === i ? 0 : -1}
            className={`evt-tab evt-tab--${x.key}${k === i ? ' is-on' : ''}${k < i ? ' is-past' : ''}`}
            onClick={() => setI(k)}
          >
            <span className="evt-tab-i en">{String(k + 1).padStart(2, '0')}</span>
            <span className="evt-tab-n en">{x.en}</span>
          </button>
        ))}
        <span className="evt-rail" aria-hidden="true"><i /></span>
      </div>
      <div className={`evt-panel evt-panel--${e.key}`} id="evt-panel" role="tabpanel" aria-labelledby={`evt-tab-${e.key}`} key={e.key}>
        <div className="evt-big" aria-hidden="true">
          <span className="evt-num en">{e.num}</span>
          <span className="evt-unit">{e.unit}</span>
        </div>
        <div className="evt-body">
          <p className="evt-kind">{KIND[e.key] || ''}</p>
          <h4 className="evt-name"><span className="en">{e.en}</span><small>{e.jp}</small></h4>
          <p className="evt-line">{e.line}</p>
          <dl className="evt-facts">
            {e.format ? <div><dt>形式</dt><dd>{e.format}</dd></div> : null}
            {e.who ? <div><dt>出場</dt><dd>{e.who}</dd></div> : null}
            {e.next ? <div><dt>次へ</dt><dd>{e.next}</dd></div> : null}
          </dl>
        </div>
      </div>
    </div>
  );
}
