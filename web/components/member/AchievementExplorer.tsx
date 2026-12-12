'use client';
// Achievements by category: category tiles (unlocked / total + bar) as tabs, and the selected category's achievements
// in one panel. Arrow keys / Home / End move between categories; the choice is kept in the URL hash (#chat).
// PC: tiles on the left, the panel on the right (sticky). Phone: tiles in a grid, the panel below (scrolled to on tap).
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { IconCheck } from '@/components/ui/icons';
import { achTotals, type AchCategory, type AchItem } from '@/lib/community/achievements';
import { dayLabel } from '@/lib/live/time';

const n = (x: number) => x.toLocaleString('ja-JP');
const ratio = (done: number, total: number | null) => (total ? Math.max(0, Math.min(1, done / total)) : 0);
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Item({ a }: { a: AchItem }) {
  const hasProg = !a.unlocked && a.progress !== null && a.goal !== null;
  const p = hasProg ? Math.max(0, Math.min(1, a.progress! / Math.max(1, a.goal!))) : 0;
  return (
    <li className={`mb-a${a.unlocked ? ' is-done' : ''}${a.secret && !a.unlocked ? ' is-secret' : ''}`}>
      <span className="mb-a-ic" aria-hidden="true">{a.unlocked ? <IconCheck size={14} /> : null}</span>
      <span className="mb-a-b">
        <span className="mb-a-name">
          {a.name}
          {a.secret ? <span className="mb-a-sec">シークレット</span> : null}
          <span className="sr-only">{a.unlocked ? '(解除済み)' : '(未解除)'}</span>
        </span>
        {a.description ? <span className="mb-a-desc">{a.description}</span> : null}
        {a.unlocked ? (
          <span className="mb-a-when">
            {a.unlocked_at ? `${dayLabel(a.unlocked_at, true)} に解除` : '解除済み'}
            {a.rewards.length ? ` · 報酬 ${a.rewards.join(' / ')}` : ''}
          </span>
        ) : hasProg ? (
          <span className="mb-a-prog">
            <span className="mb-pbar" role="progressbar" aria-label={`${a.name}の進み具合`} aria-valuemin={0} aria-valuemax={a.goal!} aria-valuenow={a.progress!}>
              <i style={{ width: `${(p * 100).toFixed(1)}%` }} />
            </span>
            <span className="mb-a-num">{n(a.progress!)} / {n(a.goal!)}</span>
            {a.rewards.length ? <span className="mb-a-rw">報酬 {a.rewards.join(' / ')}</span> : null}
          </span>
        ) : (
          <span className="mb-a-when">未解除</span>
        )}
      </span>
    </li>
  );
}

export function AchievementExplorer({ cats, label = '実績のカテゴリー', note }: { cats: AchCategory[]; label?: string; note?: string }) {
  const uid = useId().replace(/:/g, '');
  const [sel, setSel] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const panel = useRef<HTMLElement | null>(null);

  // #<category key> → that category
  useEffect(() => {
    const read = () => {
      const h = decodeURIComponent(window.location.hash.slice(1));
      const i = h ? cats.findIndex((c) => c.key === h) : -1;
      if (i >= 0) setSel(i);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [cats]);

  if (!cats.length) return <p className="cm-empty">まだ実績はありません。</p>;
  const cur = cats[Math.min(sel, cats.length - 1)];
  const tot = achTotals(cats);

  const choose = (i: number, opts: { focus?: boolean; scroll?: boolean } = {}) => {
    setSel(i);
    try {
      window.history.replaceState(null, '', `#${encodeURIComponent(cats[i].key)}`);
    } catch {
      /* ignore */
    }
    if (opts.focus) tabs.current[i]?.focus();
    if (opts.scroll && panel.current) {
      const top = panel.current.getBoundingClientRect().top;
      if (top > window.innerHeight * 0.7 || top < 0) panel.current.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    }
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const last = cats.length - 1;
    const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    choose(to > last ? 0 : to < 0 ? last : to, { focus: true });
  };

  const pTot = ratio(tot.done, tot.total);
  const curP = ratio(cur.done, cur.total);
  return (
    <div className="ach-x">
      <div className="ach-sum">
        <p className="ach-sum-n">
          <b>{n(tot.done)}</b>
          {tot.total !== null ? <small> / {n(tot.total)}</small> : null}
          <span>解除</span>
        </p>
        {tot.total ? (
          <span className="mb-pbar mb-pbar--lg ach-sum-bar" role="progressbar" aria-label="実績の解除" aria-valuemin={0} aria-valuemax={tot.total} aria-valuenow={tot.done}>
            <i style={{ width: `${(pTot * 100).toFixed(1)}%` }} />
          </span>
        ) : null}
        {note ? <p className="ach-sum-note">{note}</p> : null}
      </div>
      <div className="ach-x-body">
        <div className="ach-tiles" role="tablist" aria-label={label} aria-orientation="horizontal">
          {cats.map((c, i) => {
            const on = c === cur;
            const full = c.total !== null && c.total > 0 && c.done >= c.total;
            return (
              <button
                key={c.key}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`${uid}-t${i}`}
                aria-selected={on}
                aria-controls={`${uid}-p`}
                tabIndex={on ? 0 : -1}
                className={`ach-tile${on ? ' is-on' : ''}${full ? ' is-full' : ''}${c.done ? '' : ' is-zero'}`}
                style={{ ['--cat' as string]: c.color || 'var(--red)' }}
                onClick={() => choose(i, { scroll: true })}
                onKeyDown={(e) => onKey(e, i)}
              >
                <span className="ach-tile-name">{c.name}</span>
                <span className="ach-tile-n">
                  <b>{c.done}</b>
                  {c.total !== null ? <small>/ {c.total}</small> : <small>解除</small>}
                </span>
                {c.total ? (
                  <span className="mb-pbar ach-tile-bar" aria-hidden="true"><i style={{ width: `${(ratio(c.done, c.total) * 100).toFixed(1)}%` }} /></span>
                ) : null}
                {full ? <span className="ach-tile-ok">COMPLETE</span> : null}
              </button>
            );
          })}
        </div>
        <section
          ref={panel}
          className="ach-panel"
          role="tabpanel"
          id={`${uid}-p`}
          aria-labelledby={`${uid}-t${cats.indexOf(cur)}`}
          tabIndex={0}
          style={{ ['--cat' as string]: cur.color || 'var(--red)' }}
        >
          <div className="ach-panel-head">
            <h3 className="ach-panel-h">
              <span className="ach-panel-dot" aria-hidden="true" />
              {cur.name}
            </h3>
            <span className="ach-panel-n">
              <b>{cur.done}</b>
              {cur.total !== null ? <small> / {cur.total} 解除</small> : <small> 解除</small>}
            </span>
            {cur.total ? <span className="mb-pbar ach-panel-bar" aria-hidden="true"><i key={cur.key} style={{ width: `${(curP * 100).toFixed(1)}%` }} /></span> : null}
          </div>
          <ul className="ach-list" key={cur.key}>
            {cur.items.map((a) => (
              <Item key={a.id} a={a} />
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
