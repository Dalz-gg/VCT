'use client';
// Season map for /format: 3 stages (Kickoff Stage / Stage 1 / Stage 2) × 3 tiers (Open → regional → global),
// like the official season view. Tapping a node "locks it in" (outline + scan + glitch) and opens its detail
// panel below the map. The event running today pulses red (開催中); past ones are dimmed.
// Mobile: one stage at a time (swipe or the stage tabs); PC: all three columns.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Mark as Status } from './Mark';
import type { PointsRow, SeasonNode, SeasonStage } from '@/lib/types';

type Phase = 'done' | 'now' | 'next' | 'later';
const TIER_JP: Record<SeasonNode['tier'], string> = { open: 'オープン予選', regional: '地域大会', global: '世界大会', champions: '世界大会' };
const TERRITORIES = ['AMER', 'EMEA', 'PAC', 'CN'];

const md = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${y.slice(2)}/${m}/${d}`;
};
const nf = (n: number) => n.toLocaleString('en-US');

function phases(stages: SeasonStage[], today: string): Record<string, Phase> {
  const all = stages.flatMap((s) => s.nodes);
  const out: Record<string, Phase> = {};
  let nextSet = false;
  for (const n of [...all].sort((a, b) => a.start.localeCompare(b.start))) {
    const end = n.end || n.start;
    if (end < today) out[n.id] = 'done';
    else if (n.start <= today) out[n.id] = 'now';
    else if (!nextSet) {
      out[n.id] = 'next';
      nextSet = true;
    } else out[n.id] = 'later';
  }
  return out;
}

export function SeasonMap({
  stages,
  table,
  imgs,
  today: today0,
  note,
}: {
  stages: SeasonStage[];
  table: PointsRow[];
  /** node.img → image src */
  imgs: Record<string, string>;
  today: string;
  note?: string;
}) {
  const [today, setToday] = useState(today0);
  useEffect(() => {
    const d = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // JST
    if (d !== today0) setToday(d);
  }, [today0]);
  const ph = useMemo(() => phases(stages, today), [stages, today]);
  const all = useMemo(() => stages.flatMap((s) => s.nodes), [stages]);
  const first = all.find((n) => ph[n.id] === 'now') || all.find((n) => ph[n.id] === 'next') || all[0];
  const [sel, setSel] = useState<string>(first?.id || '');
  const [stage, setStage] = useState(() => Math.max(0, stages.findIndex((s) => s.nodes.some((n) => n.id === first?.id))));
  const [fx, setFx] = useState(0); // restarts the panel animation
  const track = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => new Map(table.map((r) => [r.key, r])), [table]);

  // mobile: keep the tab in sync with the swiped column
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const on = () => {
      if (el.scrollWidth <= el.clientWidth + 4) return;
      const i = Math.round(el.scrollLeft / el.clientWidth);
      setStage((s) => (s === i ? s : i));
    };
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, []);
  // first paint on mobile: show the stage of the selected node
  useEffect(() => {
    const el = track.current;
    if (el && el.scrollWidth > el.clientWidth + 4) el.scrollLeft = stage * el.clientWidth;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goStage = (i: number) => {
    setStage(i);
    const el = track.current;
    if (el && el.scrollWidth > el.clientWidth + 4) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };
  const pick = useCallback((id: string) => {
    setSel(id);
    setFx((x) => x + 1);
    const p = panel.current;
    if (p && window.matchMedia('(max-width: 767px)').matches) {
      const r = p.getBoundingClientRect();
      if (r.top > window.innerHeight * 0.75) p.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, []);

  const node = all.find((n) => n.id === sel) || first;
  const pts = (node?.pts || []).map((k) => rows.get(k)).filter(Boolean) as PointsRow[];
  const best = pts.reduce((m, r) => Math.max(m, r.p[0] || 0), 0);

  const renderNode = (n: SeasonNode, i: number) => {
    const p = ph[n.id];
    const style = { '--d': i, ...(n.img && imgs[n.img] ? { '--img': `url("${imgs[n.img]}")` } : {}) } as CSSProperties;
    return (
      <button
        key={n.id}
        type="button"
        className={`sm-node sm-node--${n.tier} is-${p}${sel === n.id ? ' is-sel' : ''}`}
        style={style}
        aria-pressed={sel === n.id}
        aria-controls="sm-panel"
        onClick={() => pick(n.id)}
      >
        <span className="sm-top">
          {p === 'now' ? <span className="sm-pill sm-pill--live"><i />開催中</span> : <span className="sm-pill">{n.date_text ? `${md(n.start).slice(0, 5)}〜` : md(n.start)}</span>}
          {p === 'done' ? <span className="sm-state">終了</span> : null}
        </span>
        <span className="sm-name">{n.en}</span>
        <span className="sm-sub">{n.tier === 'open' ? n.sub : `${n.city ?? ''} ${TIER_JP[n.tier]}`}</span>
        {n.tier === 'regional' ? (
          <span className="sm-terr" aria-hidden="true">
            {TERRITORIES.map((t) => (
              <i key={t} className={t === 'PAC' ? 'is-pac' : ''}>{t}</i>
            ))}
          </span>
        ) : null}
        <span className="sm-corner" aria-hidden="true" />
        <span className="sm-scan" aria-hidden="true" />
      </button>
    );
  };

  return (
    <div className="sm">
      <div className="sm-tabs" role="tablist" aria-label="ステージ" style={{ '--i': stage } as CSSProperties}>
        {stages.map((s, i) => (
          <button key={s.key} type="button" role="tab" aria-selected={stage === i} className={stage === i ? 'is-on' : ''} onClick={() => goStage(i)}>
            <span className="en">{s.en}</span>
          </button>
        ))}
        <span className="sm-tabs-bar" aria-hidden="true" />
      </div>

      <div className="sm-track" ref={track}>
        {stages.map((s, si) => (
          <div key={s.key} className="sm-col rv" style={{ '--d': si } as CSSProperties} aria-label={s.jp} role="group">
            <p className="sm-stage">
              <span className="en">{s.en}</span>
              <span className="sm-stage-jp">{s.jp}</span>
            </p>
            {s.nodes.map((n, ni) => (
              <div key={n.id} className="sm-cell">
                {ni > 0 ? (
                  <div className={`sm-link${ni === 2 && s.advance?.length ? ' sm-link--adv' : ''}`} aria-hidden={ni !== 2}>
                    {ni === 2
                      ? s.advance?.map((a, k) => (
                          <span key={k} className={`sm-adv${/ポイント/.test(a) ? ' sm-adv--pts' : ''}`}>{a}</span>
                        ))
                      : null}
                  </div>
                ) : null}
                {renderNode(n, si * 3 + ni)}
              </div>
            ))}
          </div>
        ))}
      </div>

      {node ? (
        <div className={`sm-panel sm-panel--${node.tier}`} id="sm-panel" ref={panel} aria-live="polite" key={`${node.id}-${fx}`}>
          <div className="sm-panel-head">
            <p className="sm-panel-k">
              <span className="en">{stages.find((s) => s.nodes.includes(node))?.en}</span>
              <span>{TIER_JP[node.tier]}</span>
              {ph[node.id] === 'now' ? <span className="sm-pill sm-pill--live"><i />開催中</span> : null}
              {ph[node.id] === 'done' ? <span className="sm-pill">終了</span> : null}
            </p>
            <h4 className="sm-panel-t" data-text={node.en}>{node.en}</h4>
            <p className="sm-panel-jp">{node.name}</p>
          </div>
          <dl className="sm-facts">
            <div>
              <dt>日程</dt>
              <dd>
                {node.date_text || `${md(node.start)} 開始${node.when ? `(${node.when})` : ''}`} <Status s={node.status} />
                {node.pac ? (
                  <span className="sm-pac">
                    Pacific:{node.city} {node.pac} <Status s={node.pac_status} />
                  </span>
                ) : node.city ? (
                  <span className="sm-pac">開催地:{node.city}</span>
                ) : null}
              </dd>
            </div>
            {node.teams ? (
              <div><dt>出場</dt><dd>{node.teams}</dd></div>
            ) : null}
            {node.format ? (
              <div><dt>形式</dt><dd>{node.format}</dd></div>
            ) : null}
            {node.next ? (
              <div className="is-next"><dt>次へ</dt><dd>{node.next}</dd></div>
            ) : null}
          </dl>
          {pts.length ? (
            <div className="sm-pts">
              <p className="sm-pts-h">
                <span className="en">Championship Points</span>
                <span>優勝で最大 <b>{nf(best)}</b> pt</span>
                <Status s="reported" />
              </p>
              <ul className="sm-pts-list">
                {pts.map((r) => (
                  <li key={r.key}>
                    <span className="sm-pts-name">{r.name}</span>
                    <span className="sm-pts-ps">
                      {r.p.map((v, k) => (
                        <span key={k}><small>{k + 1}位</small>{nf(v)}</span>
                      ))}
                      {!r.p.length && r.low ? <span className="sm-pts-low">{r.low}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
              <a className="sm-pts-more" href="#points">ポイントのしくみ <span aria-hidden="true">→</span></a>
            </div>
          ) : node.tier === 'champions' ? (
            <div className="sm-pts sm-pts--champ">
              <p className="sm-pts-h"><span className="en">Qualify</span><span>各テリトリー4枠</span></p>
              <div className="sm-slots" aria-label="Cup 2上位2チームと、ポイント上位2チーム">
                <span className="is-cup">Cup 2 上位</span>
                <span className="is-cup">Cup 2 上位</span>
                <span className="is-pt">ポイント上位</span>
                <span className="is-pt">ポイント上位</span>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      {note ? <p className="sm-note">{note}</p> : null}
    </div>
  );
}
