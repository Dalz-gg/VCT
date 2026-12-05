'use client';
// Quick live scoring for a phone: big +1 / −1 per team for the current map, map name + pick, finish map,
// finish match (winner / loser auto-advance to the next match slots), re-open. Every tap is saved right away
// (absolute values, queued in order); the server's answer becomes the state once the queue is empty.
import { useRef, useState } from 'react';
import { finishMatch, reopenMatch, scoreMap, setMatchStatus, setSeries, type LiveResult, type MapPatch, type ScoreState } from '@/app/admin/live/actions';
import { MAP_POOL } from '@/lib/admin/live-form';
import { isDecided, seriesFromMaps, winsNeeded } from '@/lib/live/bracket';
import type { MatchMap } from '@/lib/live/types';

export interface ScorerTeam { name: string; short: string; slug: string | null; tc: string; tca: string }

export function Scorer({ initial, t1, t2, readOnly }: { initial: ScoreState; t1: ScorerTeam; t2: ScorerTeam; readOnly: boolean }) {
  const [st, setSt] = useState<ScoreState>(initial);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);
  const m = st.match;
  const bo = m.best_of || 3;
  const liveMap = st.maps.find((x) => x.status === 'live');
  const firstOpen = Array.from({ length: bo }, (_, i) => i + 1).find((o) => st.maps.find((x) => x.map_order === o)?.status !== 'finished') ?? bo;
  const [cur, setCur] = useState<number>(liveMap?.map_order ?? firstOpen);
  const map: MatchMap = st.maps.find((x) => x.map_order === cur) || { id: 0, match_id: m.id, map_order: cur, map_name: null, score1: null, score2: null, picked_by: null, status: 'upcoming' };
  const series = st.maps.some((x) => x.status === 'finished') ? seriesFromMaps(st.maps) : { s1: m.score1 ?? 0, s2: m.score2 ?? 0 };
  const decided = isDecided(series.s1, series.s2, bo);
  const finished = m.status === 'finished';
  const [nameDraft, setNameDraft] = useState<string | null>(null);

  function send(fn: () => Promise<LiveResult<ScoreState>>, optimistic?: (s: ScoreState) => ScoreState, after?: (s: ScoreState) => void) {
    if (readOnly) return setMsg({ ok: false, t: '読み取り専用です(Supabase 未設定)。' });
    if (optimistic) setSt((s) => optimistic(s));
    pending.current++;
    setBusy((b) => b + 1);
    queue.current = queue.current.then(async () => {
      let r: LiveResult<ScoreState>;
      try {
        r = await fn();
      } catch (e) {
        r = { ok: false, error: `通信エラー：${(e as Error).message}` };
      }
      pending.current--;
      setBusy((b) => b - 1);
      if (!r.ok) {
        setMsg({ ok: false, t: r.error });
        return;
      }
      const fresh = { match: r.match, maps: r.maps };
      if (pending.current === 0) setSt(fresh);
      setMsg({ ok: true, t: `${r.msg || '保存しました。'} ${new Date().toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo' })}` });
      after?.(fresh);
    });
  }

  const patchLocal = (p: MapPatch) => (s: ScoreState): ScoreState => {
    const has = s.maps.some((x) => x.map_order === cur);
    const base = has ? s.maps.find((x) => x.map_order === cur)! : map;
    const next = { ...base, ...p, status: p.status ?? (base.status === 'upcoming' && (p.score1 !== undefined || p.score2 !== undefined) ? 'live' : base.status) } as MatchMap;
    const maps = has ? s.maps.map((x) => (x.map_order === cur ? next : x)) : [...s.maps, next].sort((a, b) => a.map_order - b.map_order);
    return { match: { ...s.match, status: s.match.status === 'upcoming' && next.status !== 'upcoming' ? 'live' : s.match.status }, maps };
  };
  const bump = (side: 1 | 2, d: 1 | -1) => {
    const k = side === 1 ? 'score1' : 'score2';
    const v = Math.max(0, Math.min(99, (map[k] ?? 0) + d));
    const p: MapPatch = { [k]: v };
    send(() => scoreMap(m.id, cur, p), patchLocal(p));
  };
  const setMapName = (name: string) => {
    setNameDraft(null);
    if ((map.map_name || '') === name.trim()) return;
    const p: MapPatch = { map_name: name.trim() || null };
    send(() => scoreMap(m.id, cur, p), patchLocal(p));
  };
  const setPick = (v: string) => {
    const p: MapPatch = { picked_by: v || null };
    send(() => scoreMap(m.id, cur, p), patchLocal(p));
  };
  const finishMap = () => {
    if (map.score1 == null || map.score2 == null || map.score1 === map.score2) return setMsg({ ok: false, t: '引き分けのスコアではマップを終了できません。' });
    const p: MapPatch = { status: 'finished' };
    send(() => scoreMap(m.id, cur, p), patchLocal(p), (s) => {
      const open = Array.from({ length: bo }, (_, i) => i + 1).find((o) => s.maps.find((x) => x.map_order === o)?.status !== 'finished');
      if (open && !isDecided(s.match.score1, s.match.score2, bo)) setCur(open);
    });
  };
  const reopenMap = () => {
    const p: MapPatch = { status: 'live' };
    send(() => scoreMap(m.id, cur, p), patchLocal(p));
  };
  const endMatch = () => {
    const w = series.s1 > series.s2 ? t1.name : t2.name;
    if (!window.confirm(`${series.s1}-${series.s2} で試合を終了し、${w} を次の試合へ進めます。よろしいですか？`)) return;
    send(() => finishMatch(m.id));
  };

  const pad = (side: 1 | 2, t: ScorerTeam) => {
    const v = side === 1 ? map.score1 : map.score2;
    const style = { ['--tc' as string]: t.tc, ['--tca' as string]: t.tca } as React.CSSProperties;
    return (
      <div className="sc-pad" style={style}>
        <span className="sc-pad-t">{t.name}</span>
        <b className="sc-n" aria-live="polite">{v ?? 0}</b>
        <button type="button" className="sc-plus" disabled={finished || map.status === 'finished'} onClick={() => bump(side, 1)} aria-label={`${t.name} +1`}>
          +1
        </button>
        <button type="button" className="sc-minus" disabled={finished || map.status === 'finished' || !v} onClick={() => bump(side, -1)} aria-label={`${t.name} −1`}>
          −1
        </button>
      </div>
    );
  };

  return (
    <div className="sc">
      <header className="sc-top">
        <p className="sc-series">
          <span className="sc-tn">{t1.short}</span>
          <b>{series.s1}</b>
          <span className="sc-colon">:</span>
          <b>{series.s2}</b>
          <span className="sc-tn">{t2.short}</span>
        </p>
        <p className="sc-meta">
          <span className={`pill${m.status === 'live' ? ' pill--live' : m.status === 'finished' ? ' pill--done' : ''}`}>{m.status === 'live' ? <><i aria-hidden="true" />LIVE</> : m.status === 'finished' ? '終了' : '予定'}</span>
          BO{bo}(先に{winsNeeded(bo)}本){m.round_label ? ` · ${m.round_label}` : ''}
          {busy ? <span className="sc-saving">保存中…</span> : null}
        </p>
      </header>

      <div className="sc-maps" role="tablist" aria-label="マップ">
        {Array.from({ length: bo }, (_, i) => i + 1).map((o) => {
          const x = st.maps.find((y) => y.map_order === o);
          return (
            <button key={o} type="button" role="tab" aria-selected={o === cur} className={`sc-map-tab sc-map-tab--${x?.status || 'none'}`} onClick={() => setCur(o)}>
              <span>MAP {o}</span>
              <small>{x?.map_name || '—'}{x && x.score1 != null ? ` ${x.score1}-${x.score2}` : ''}</small>
            </button>
          );
        })}
      </div>

      <section className="sc-map" aria-label={`MAP ${cur}`}>
        <div className="sc-mapset">
          <label className="sr-only" htmlFor="sc-name">マップ名</label>
          <input
            id="sc-name"
            className="field field--sm"
            list="sc-pool"
            placeholder="マップ名"
            value={nameDraft ?? map.map_name ?? ''}
            disabled={finished}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={(e) => setMapName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
          <datalist id="sc-pool">{MAP_POOL.map((x) => <option key={x} value={x} />)}</datalist>
          <label className="sr-only" htmlFor="sc-pick">ピック</label>
          <select id="sc-pick" className="field field--sm" value={map.picked_by || ''} disabled={finished} onChange={(e) => setPick(e.target.value)}>
            <option value="">ピック：未入力</option>
            <option value={t1.slug || t1.name}>{t1.short} のピック</option>
            <option value={t2.slug || t2.name}>{t2.short} のピック</option>
            <option value="decider">ディサイダー</option>
          </select>
        </div>
        <div className="sc-pads">
          {pad(1, t1)}
          {pad(2, t2)}
        </div>
        {map.status === 'finished' ? (
          <button type="button" className="sc-wide" disabled={finished} onClick={reopenMap}>このマップを再開する</button>
        ) : (
          <button type="button" className="sc-wide sc-wide--go" disabled={finished || map.score1 == null || map.score1 === map.score2} onClick={finishMap}>
            MAP {cur} を終了する
          </button>
        )}
      </section>

      <section className="sc-end" aria-label="試合">
        {m.status === 'upcoming' ? (
          <button type="button" className="sc-wide sc-wide--live" onClick={() => send(() => setMatchStatus(m.id, 'live'))}>試合開始(LIVE にする)</button>
        ) : null}
        {!finished ? (
          <button type="button" className={`sc-wide${decided ? ' sc-wide--go' : ''}`} disabled={series.s1 === series.s2} onClick={endMatch}>
            試合終了 → 勝者を次の試合へ
          </button>
        ) : (
          <button type="button" className="sc-wide" onClick={() => window.confirm('試合を再開します(進めたチームは、まだ始まっていない次の試合から外れます)。') && send(() => reopenMatch(m.id))}>
            試合を再開する(修正)
          </button>
        )}
        {!finished ? (
          <details className="sc-manual">
            <summary>マップなしでシリーズのスコアだけ入れる</summary>
            <div className="sc-manual-row">
              {[1, 2].map((side) => (
                <div key={side} className="sc-manual-t">
                  <span>{side === 1 ? t1.short : t2.short}</span>
                  <button type="button" className="ed-mini" onClick={() => send(() => setSeries(m.id, Math.max(0, (m.score1 ?? 0) - (side === 1 ? 1 : 0)), Math.max(0, (m.score2 ?? 0) - (side === 2 ? 1 : 0))))}>−</button>
                  <b>{side === 1 ? m.score1 ?? 0 : m.score2 ?? 0}</b>
                  <button type="button" className="ed-mini" onClick={() => send(() => setSeries(m.id, (m.score1 ?? 0) + (side === 1 ? 1 : 0), (m.score2 ?? 0) + (side === 2 ? 1 : 0)))}>＋</button>
                </div>
              ))}
            </div>
          </details>
        ) : null}
      </section>

      <p className={`sc-msg${msg ? (msg.ok ? ' is-ok' : ' is-err') : ''}`} role="status">{msg?.t || ' '}</p>
    </div>
  );
}
