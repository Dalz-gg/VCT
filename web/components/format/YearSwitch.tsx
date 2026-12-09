'use client';
// 2026 ⇄ 2027 switch for the comparison rows on /format. Values flip in when the year changes.
import { useState, type CSSProperties } from 'react';

export function YearSwitch({ rows }: { rows: [string, string, string][] }) {
  const [y, setY] = useState<2026 | 2027>(2027);
  return (
    <div className={`ys ys--${y}`}>
      <div className="ys-sw" role="group" aria-label="年を切り替え">
        {([2026, 2027] as const).map((v) => (
          <button key={v} type="button" aria-pressed={y === v} className={y === v ? 'is-on' : ''} onClick={() => setY(v)}>
            <span className="en">{v}</span>
          </button>
        ))}
        <span className="ys-knob" aria-hidden="true" />
      </div>
      <dl className="ys-rows" key={y}>
        {rows.map(([label, a, b], i) => (
          <div key={label} className="ys-row" style={{ '--d': i } as CSSProperties}>
            <dt>{label}</dt>
            <dd>{y === 2026 ? a : b}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
