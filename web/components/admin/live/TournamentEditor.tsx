'use client';
// Tournament editor (admin LIVE). Saves through app/admin/live/actions.ts.
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { deleteTournament, saveTournament } from '@/app/admin/live/actions';
import { LIVE_STATUSES, LIVE_STATUS_JP, STAGE_FORMATS, type TournamentDraft } from '@/lib/admin/live-form';
import { FORMAT_JP, type StageFormat } from '@/lib/live/types';

export function TournamentEditor({ initial, readOnly }: { initial: TournamentDraft; readOnly: boolean }) {
  const router = useRouter();
  const [d, setD] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof TournamentDraft>(k: K, v: TournamentDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const save = () =>
    start(async () => {
      setMsg(null);
      const r = await saveTournament(d);
      if (!r.ok) return setMsg({ ok: false, t: r.error });
      setMsg({ ok: true, t: r.msg || '保存しました。' });
      if (!d.id) router.replace(`/admin/live/tournaments/${r.id}`);
      else router.refresh();
    });
  const del = () => {
    if (!d.id || !window.confirm('この大会と、登録されている試合・マップ・スタッツをすべて削除します。よろしいですか？')) return;
    start(async () => {
      const r = await deleteTournament(d.id!);
      if (!r.ok) return setMsg({ ok: false, t: r.error });
      router.push('/admin/live');
    });
  };
  return (
    <div className="ed">
      <fieldset className="ed-box" disabled={readOnly}>
        <legend>大会</legend>
        <label className="ed-l" htmlFor="t-name">大会名(正式名・英語)</label>
        <input id="t-name" className="field" value={d.name} maxLength={200} placeholder="2027 VCT Pacific Kickoff Japan Qualifier" onChange={(e) => set('name', e.target.value)} />
        <div className="ed-2">
          <div>
            <label className="ed-l" htmlFor="t-ja">日本語名 <small>ページの見出し</small></label>
            <input id="t-ja" className="field" value={d.name_ja} onChange={(e) => set('name_ja', e.target.value)} />
          </div>
          <div>
            <label className="ed-l" htmlFor="t-short">短い名前 <small>パンくず・カード</small></label>
            <input id="t-short" className="field" value={d.short_name} onChange={(e) => set('short_name', e.target.value)} />
          </div>
        </div>
        <label className="ed-l" htmlFor="t-slug">URL 用の名前(スラッグ) <small>/live/〇〇。半角英小文字・数字・ハイフン</small></label>
        <input id="t-slug" className="field" value={d.slug} maxLength={80} onChange={(e) => set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))} />
        <div className="ed-2">
          <div>
            <label className="ed-l" htmlFor="t-start">開始日</label>
            <input id="t-start" type="date" className="field" value={d.start_date} onChange={(e) => set('start_date', e.target.value)} />
          </div>
          <div>
            <label className="ed-l" htmlFor="t-end">終了日</label>
            <input id="t-end" type="date" className="field" value={d.end_date} onChange={(e) => set('end_date', e.target.value)} />
          </div>
          <div>
            <label className="ed-l" htmlFor="t-status">状態</label>
            <select id="t-status" className="field" value={d.status} onChange={(e) => set('status', e.target.value as TournamentDraft['status'])}>
              {LIVE_STATUSES.map((s) => <option key={s} value={s}>{s === 'live' ? '開催中' : s === 'upcoming' ? '開催前' : LIVE_STATUS_JP[s]}</option>)}
            </select>
          </div>
          <div>
            <label className="ed-l" htmlFor="t-region">地域</label>
            <input id="t-region" className="field" value={d.region} placeholder="Japan / Pacific" onChange={(e) => set('region', e.target.value)} />
          </div>
        </div>
        <label className="ed-l" htmlFor="t-loc">場所</label>
        <input id="t-loc" className="field" value={d.location} placeholder="オンライン / シアターGロッソ(東京)" onChange={(e) => set('location', e.target.value)} />
        <label className="ed-l" htmlFor="t-sum">ひと言 <small>大会ページの見出しの下(1〜2文)</small></label>
        <textarea id="t-sum" className="field" rows={2} value={d.summary} onChange={(e) => set('summary', e.target.value)} />
        <div className="ed-2">
          <div>
            <label className="ed-l" htmlFor="t-order">表示順 <small>小さいほど先</small></label>
            <input id="t-order" className="field" inputMode="numeric" value={d.display_order} onChange={(e) => set('display_order', e.target.value)} />
          </div>
          <div>
            <span className="ed-l">LIVE ページ</span>
            <label className="ed-check">
              <input type="checkbox" checked={d.is_featured} onChange={(e) => set('is_featured', e.target.checked)} />
              「大会とトーナメント表」に出す
            </label>
          </div>
        </div>
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>ステージ <small>試合はステージごとにトーナメント表 / 一覧になります</small></legend>
        {d.stages.map((st, i) => (
          <div key={i} className="lv-stage">
            <input className="field field--sm" aria-label={`ステージ${i + 1}のキー`} placeholder="playoffs" value={st.key} onChange={(e) => set('stages', d.stages.map((x, j) => (j === i ? { ...x, key: e.target.value.toLowerCase() } : x)))} />
            <input className="field field--sm" aria-label={`ステージ${i + 1}の名前`} placeholder="Playoffs" value={st.label} onChange={(e) => set('stages', d.stages.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <select className="field field--sm" aria-label={`ステージ${i + 1}の形式`} value={st.format} onChange={(e) => set('stages', d.stages.map((x, j) => (j === i ? { ...x, format: e.target.value as StageFormat } : x)))}>
              {STAGE_FORMATS.map((f) => <option key={f} value={f}>{FORMAT_JP[f]}</option>)}
            </select>
            <button type="button" className="ed-mini ed-mini--x" aria-label="このステージを外す" onClick={() => set('stages', d.stages.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        <button type="button" className="cmt-act" onClick={() => set('stages', [...d.stages, { key: '', label: '', format: 'double_elim' }])}>＋ ステージを追加</button>
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>配信(大会の既定) <small>試合に配信 URL が無いときに使います</small></legend>
        <label className="ed-l" htmlFor="t-streams">1行に1つ「名前 | URL」または URL だけ</label>
        <textarea id="t-streams" className="field" rows={3} value={d.streams} placeholder={'VALORANT JAPAN (Twitch) | https://www.twitch.tv/valorant_jpn'} onChange={(e) => set('streams', e.target.value)} />
      </fieldset>

      <div className="ed-actions">
        {msg ? <p className={msg.ok ? 'form-ok' : 'cmt-err'} role="status">{msg.t}</p> : null}
        <div className="ed-actions-row">
          {d.id ? (
            <>
              <a className="cmt-act" href={`/live/${initial.slug}`} target="_blank" rel="noopener">公開ページ ↗</a>
              <button type="button" className="cmt-act cmt-act--danger" disabled={pending || readOnly} onClick={del}>削除</button>
            </>
          ) : null}
          <span className="ed-spacer" />
          <button type="button" className="btn btn--sm btn--solid" disabled={pending || readOnly} onClick={save}>
            {pending ? '保存中…' : d.id ? '保存する' : '大会を作成'}
          </button>
        </div>
      </div>
    </div>
  );
}
