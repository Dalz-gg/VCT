'use client';
// Match editor (admin LIVE): tournament / stage / bracket position, teams (our teams or free text), JST start,
// best-of, status, score, streams / VODs, routing of winner and loser to the next match slots.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { deleteMatch, saveMatch } from '@/app/admin/live/actions';
import { LIVE_STATUSES, LIVE_STATUS_JP, type MatchDraft } from '@/lib/admin/live-form';
import { shortWhen } from '@/lib/live/time';
import type { StageDef } from '@/lib/live/types';

export interface EdTournament { id: number; name: string; stages: StageDef[] }
export interface EdSibling { id: number; label: string; start: string | null; tbd: boolean }
type Team = { slug: string; name: string };

export function MatchEditor({ initial, tournaments, siblings, teams, readOnly }: {
  initial: MatchDraft;
  tournaments: EdTournament[];
  siblings: EdSibling[];
  teams: Team[];
  readOnly: boolean;
}) {
  const router = useRouter();
  const [d, setD] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof MatchDraft>(k: K, v: MatchDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const t = tournaments.find((x) => x.id === d.tournament_id);
  const others = useMemo(() => siblings.filter((s) => s.id !== d.id), [siblings, d.id]);
  const save = () =>
    start(async () => {
      setMsg(null);
      const r = await saveMatch(d);
      if (!r.ok) return setMsg({ ok: false, t: r.error });
      setMsg({ ok: true, t: r.msg || '保存しました。' });
      if (!d.id) router.replace(`/admin/live/matches/${r.id}`);
      else router.refresh();
    });
  const del = () => {
    if (!d.id || !window.confirm('この試合(マップ・スタッツも)を削除します。よろしいですか？')) return;
    start(async () => {
      const r = await deleteMatch(d.id!);
      if (!r.ok) return setMsg({ ok: false, t: r.error });
      router.push(d.tournament_id ? `/admin/live/tournaments/${d.tournament_id}` : '/admin/live');
    });
  };
  const teamFields = (n: 1 | 2) => {
    const slugK = `team${n}_slug` as const;
    const nameK = `team${n}_name` as const;
    return (
      <div>
        <label className="ed-l" htmlFor={`m-t${n}`}>チーム{n}</label>
        <select
          id={`m-t${n}`}
          className="field"
          value={d[slugK]}
          onChange={(e) => {
            const slug = e.target.value;
            setD((x) => ({ ...x, [slugK]: slug, [nameK]: slug ? teams.find((tm) => tm.slug === slug)?.name || '' : x[nameK] }));
          }}
        >
          <option value="">— 未定 / 下に自由入力 —</option>
          {teams.map((tm) => <option key={tm.slug} value={tm.slug}>{tm.name}</option>)}
        </select>
        <input className="field field--sm lv-mt" aria-label={`チーム${n}の表示名`} placeholder="表示名(サイトにないチームはここに入力)" value={d[nameK]} onChange={(e) => set(nameK, e.target.value)} />
      </div>
    );
  };
  const route = (kind: 'next' | 'loser_next') => {
    const idK = `${kind}_match_id` as const;
    const slotK = `${kind}_match_slot` as const;
    return (
      <div className="lv-route">
        <select className="field field--sm" aria-label={kind === 'next' ? '勝者の行き先' : '敗者の行き先'} value={d[idK]} onChange={(e) => set(idK, e.target.value)}>
          <option value="">{kind === 'next' ? '— なし(決勝など) —' : '— なし(敗退) —'}</option>
          {others.map((s) => <option key={s.id} value={String(s.id)}>#{s.id} {s.label}{s.start ? `(${shortWhen(s.start, s.tbd)})` : ''}</option>)}
        </select>
        <select className="field field--sm" aria-label="枠" value={d[slotK]} onChange={(e) => set(slotK, e.target.value as MatchDraft['next_match_slot'])}>
          <option value="">枠</option>
          <option value="1">チーム1 の枠</option>
          <option value="2">チーム2 の枠</option>
        </select>
      </div>
    );
  };
  return (
    <div className="ed">
      <fieldset className="ed-box" disabled={readOnly}>
        <legend>大会とラウンド</legend>
        <div className="ed-2">
          <div>
            <label className="ed-l" htmlFor="m-t">大会</label>
            <select id="m-t" className="field" value={d.tournament_id ?? ''} onChange={(e) => set('tournament_id', e.target.value ? Number(e.target.value) : null)}>
              <option value="">— 選ぶ —</option>
              {tournaments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </div>
          <div>
            <label className="ed-l" htmlFor="m-stage">ステージ</label>
            <select id="m-stage" className="field" value={d.stage} onChange={(e) => set('stage', e.target.value)}>
              <option value="">—</option>
              {(t?.stages || []).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label className="ed-l" htmlFor="m-round">ラウンド名 <small>例：アッパー準決勝</small></label>
            <input id="m-round" className="field" value={d.round_label} onChange={(e) => set('round_label', e.target.value)} />
          </div>
          <div>
            <label className="ed-l" htmlFor="m-bo">形式</label>
            <select id="m-bo" className="field" value={d.best_of} onChange={(e) => set('best_of', e.target.value as MatchDraft['best_of'])}>
              <option value="1">BO1</option>
              <option value="3">BO3(2本先取)</option>
              <option value="5">BO5(3本先取)</option>
            </select>
          </div>
        </div>
        <p className="ed-l">トーナメント表の位置 <small>側・何回戦目(1〜)・上から何番目(1〜)。試合番号は「Match 11」のような公式の番号(任意)</small></p>
        <div className="lv-4">
          <select className="field field--sm" aria-label="側" value={d.bracket_side} onChange={(e) => set('bracket_side', e.target.value as MatchDraft['bracket_side'])}>
            <option value="">側なし</option>
            <option value="upper">アッパー</option>
            <option value="middle">ミドル</option>
            <option value="lower">ローワー</option>
            <option value="final">決勝</option>
          </select>
          <input className="field field--sm" inputMode="numeric" aria-label="何回戦目" placeholder="回戦" value={d.bracket_round} onChange={(e) => set('bracket_round', e.target.value)} />
          <input className="field field--sm" inputMode="numeric" aria-label="上から何番目" placeholder="位置" value={d.bracket_slot} onChange={(e) => set('bracket_slot', e.target.value)} />
          <input className="field field--sm" inputMode="numeric" aria-label="試合番号" placeholder="Match #" value={d.match_number} onChange={(e) => set('match_number', e.target.value)} />
        </div>
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>チームと日時</legend>
        <div className="ed-2">
          {teamFields(1)}
          {teamFields(2)}
        </div>
        <div className="ed-2">
          <div>
            <label className="ed-l" htmlFor="m-start">開始(日本時間)</label>
            <input id="m-start" type="datetime-local" className="field" value={d.start} onChange={(e) => set('start', e.target.value)} />
          </div>
          <div>
            <span className="ed-l">時間</span>
            <label className="ed-check">
              <input type="checkbox" checked={d.time_tbd} onChange={(e) => set('time_tbd', e.target.checked)} />
              日付だけ分かっている(時間未定)
            </label>
          </div>
        </div>
        <label className="ed-l" htmlFor="m-note">メモ <small>試合ページに小さく出ます(例：Finals・シアターGロッソ)</small></label>
        <input id="m-note" className="field" value={d.note} maxLength={200} onChange={(e) => set('note', e.target.value)} />
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>状態とスコア <small>試合中は「スコア入力」画面が便利です</small></legend>
        <div className="lv-4">
          <select className="field field--sm" aria-label="状態" value={d.status} onChange={(e) => set('status', e.target.value as MatchDraft['status'])}>
            {LIVE_STATUSES.map((s) => <option key={s} value={s}>{LIVE_STATUS_JP[s]}</option>)}
          </select>
          <input className="field field--sm" inputMode="numeric" aria-label="チーム1のマップ数" placeholder="チーム1" value={d.score1} onChange={(e) => set('score1', e.target.value)} />
          <input className="field field--sm" inputMode="numeric" aria-label="チーム2のマップ数" placeholder="チーム2" value={d.score2} onChange={(e) => set('score2', e.target.value)} />
        </div>
        <p className="ed-help">ここで「終了」にしても勝者は進みません。勝者を次の試合へ進めるのは、スコア入力画面の「試合終了」です。</p>
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>勝ち上がり <small>「試合終了」で自動的にこの枠へ入ります</small></legend>
        <span className="ed-l">勝者の行き先</span>
        {route('next')}
        <span className="ed-l">敗者の行き先 <small>ダブルエリミネーションのアッパー側</small></span>
        {route('loser_next')}
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>配信・アーカイブ</legend>
        <label className="ed-l" htmlFor="m-streams">配信 <small>空なら大会の既定の配信。1行に1つ「名前 | URL」または URL</small></label>
        <textarea id="m-streams" className="field" rows={2} value={d.streams} onChange={(e) => set('streams', e.target.value)} />
        <label className="ed-l" htmlFor="m-vods">アーカイブ(VOD)</label>
        <textarea id="m-vods" className="field" rows={2} value={d.vods} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => set('vods', e.target.value)} />
      </fieldset>

      <div className="ed-actions">
        {msg ? <p className={msg.ok ? 'form-ok' : 'cmt-err'} role="status">{msg.t}</p> : null}
        <div className="ed-actions-row">
          {d.id ? (
            <>
              <Link className="cmt-act" href={`/admin/live/matches/${d.id}/score`}>スコア入力 →</Link>
              <a className="cmt-act" href={`/matches/${d.id}`} target="_blank" rel="noopener">公開ページ ↗</a>
              <button type="button" className="cmt-act cmt-act--danger" disabled={pending || readOnly} onClick={del}>削除</button>
            </>
          ) : null}
          <span className="ed-spacer" />
          <button type="button" className="btn btn--sm btn--solid" disabled={pending || readOnly} onClick={save}>
            {pending ? '保存中…' : d.id ? '保存する' : '試合を作成'}
          </button>
        </div>
      </div>
    </div>
  );
}
