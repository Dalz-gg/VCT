'use client';
// Team editor (admin): basics, logo + team image, texts, achievements, players (with photos), staff, links.
// Images go straight from the browser to Storage (news-images/teams/<slug>/…) with a signed upload URL;
// saving goes through app/admin/teams/actions.ts.
/* eslint-disable @next/next/no-img-element */
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { createTeamImageUpload, resetTeam, saveTeam } from '@/app/admin/teams/actions';
import {
  FACT_OPTIONS,
  LINK_FIELDS,
  REGION_OPTIONS,
  TEXT_FIELDS,
  type AchievementForm,
  type CreditForm,
  type PlayerForm,
  type TeamForm,
} from '@/lib/admin/team-form';
import { getBrowserSupabase } from '@/lib/supabase/client';
import { storagePublicUrl } from '@/lib/supabase/env';
import type { FactStatus } from '@/lib/types';

const imgSrc = (p: string) => (!p ? null : /^\/?assets\//.test(p) ? `/${p.replace(/^\//, '')}` : storagePublicUrl(p));

function move<T>(a: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= a.length) return a;
  const b = [...a];
  [b[i], b[j]] = [b[j], b[i]];
  return b;
}

const DEFAULT_CREDIT: CreditForm = { author: '', kind: 'photo' };
const emptyPlayer = (): PlayerForm => ({ ign: '', name: '', country: '', role: '', photo: '', note: '' });

export function TeamEditor({ slug, initial, edited, readOnly, pageHref }: { slug: string; initial: TeamForm; edited: boolean; readOnly: boolean; pageHref: string | null }) {
  const router = useRouter();
  const [f, setF] = useState<TeamForm>(initial);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const set = <K extends keyof TeamForm>(k: K, v: TeamForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const setCredit = (file: string, c: Partial<CreditForm>) =>
    setF((x) => ({ ...x, credits: { ...x.credits, [file]: { ...DEFAULT_CREDIT, ...(x.credits[file] || {}), ...c } } }));
  const setPlayer = (i: number, p: Partial<PlayerForm>) => setF((x) => ({ ...x, players: x.players.map((q, j) => (j === i ? { ...q, ...p } : q)) }));

  /** Uploads a file and returns its Storage path (or null). */
  async function upload(file: File, kind: string, defaultKind: CreditForm['kind']): Promise<string | null> {
    setMsg(null);
    const sb = getBrowserSupabase();
    if (!sb) {
      setMsg({ ok: false, t: 'Supabase が未設定です。' });
      return null;
    }
    setBusy(kind);
    try {
      const r = await createTeamImageUpload(slug, kind, file.type, file.size);
      if (!r.ok) {
        setMsg({ ok: false, t: r.error });
        return null;
      }
      const { error } = await sb.storage.from('news-images').uploadToSignedUrl(r.path!, r.token!, file, { contentType: file.type });
      if (error) {
        setMsg({ ok: false, t: `アップロードできませんでした：${error.message}` });
        return null;
      }
      setCredit(r.path!, { kind: defaultKind });
      setMsg({ ok: true, t: '画像をアップロードしました。「保存」を押すとサイトに反映されます。' });
      return r.path!;
    } finally {
      setBusy(null);
    }
  }

  function save() {
    setMsg(null);
    start(async () => {
      const r = await saveTeam(slug, f);
      setMsg(r.ok ? { ok: true, t: r.msg || '保存しました。' } : { ok: false, t: r.error });
      if (r.ok) router.refresh();
    });
  }
  function reset() {
    if (!window.confirm('編集した内容を消して、元のデータに戻しますか？(アップロードした画像は使われなくなります)')) return;
    setMsg(null);
    start(async () => {
      const r = await resetTeam(slug);
      if (!r.ok) return setMsg({ ok: false, t: r.error });
      setMsg({ ok: true, t: r.msg || '元に戻しました。' });
      router.refresh();
    });
  }

  const credit = (file: string, label: string, id: string) =>
    file ? (
      <div className="ed-2 te-credit">
        <div>
          <label className="ed-l" htmlFor={`${id}-a`}>{label}のクレジット <small>(例：ZETA DIVISION公式)</small></label>
          <input id={`${id}-a`} className="field field--sm" value={f.credits[file]?.author || ''} onChange={(e) => setCredit(file, { author: e.target.value })} />
        </div>
        <div>
          <label className="ed-l" htmlFor={`${id}-k`}>種類</label>
          <select id={`${id}-k`} className="field field--sm" value={f.credits[file]?.kind || 'photo'} onChange={(e) => setCredit(file, { kind: e.target.value as CreditForm['kind'] })}>
            <option value="photo">写真</option>
            <option value="graphic">画像(ロゴ・告知画像)</option>
          </select>
        </div>
      </div>
    ) : null;

  const imageBox = (k: 'logo' | 'hero', label: string, hint: string) => {
    const src = imgSrc(f[k]);
    const id = `te-${k}`;
    return (
      <div className={`te-img te-img--${k}`}>
        <div className={`te-prev te-prev--${k}`}>{src ? <img src={src} alt="" /> : <span className="ed-img-none">{k === 'logo' ? 'ロゴなし(略称を表示)' : '画像なし'}</span>}</div>
        <div>
          <label className="ed-l" htmlFor={id}>{label} <small>{hint}</small></label>
          <input
            id={id}
            type="file"
            accept="image/png,image/webp,image/jpeg,image/avif,image/gif"
            disabled={!!busy || readOnly}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              const p = await upload(file, k, k === 'logo' ? 'graphic' : 'photo');
              if (p) set(k, p);
            }}
          />
          {busy === k ? <p className="mod-meta">アップロード中…</p> : null}
          {f[k] ? <button type="button" className="cmt-act" onClick={() => set(k, '')}>画像を外す</button> : null}
          {credit(f[k], label, id)}
        </div>
      </div>
    );
  };

  return (
    <div className="ed te">
      <div className="ed-head">
        <p className="ed-id">
          <span className={`adm-st adm-st--${edited ? 'published' : 'draft'}`}>{edited ? '編集済み' : '元のデータ'}</span>
          <code>{slug}</code>
        </p>
        {pageHref ? (
          <a className="link-arrow" href={pageHref} target="_blank" rel="noopener">
            チームのページを開く <span className="arrow" aria-hidden="true">→</span>
          </a>
        ) : null}
      </div>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>基本</legend>
        <div className="ed-2">
          <div>
            <label className="ed-l" htmlFor="te-name">チーム名</label>
            <input id="te-name" className="field" value={f.name} maxLength={100} onChange={(e) => set('name', e.target.value)} />
          </div>
          <div>
            <label className="ed-l" htmlFor="te-kana">読み方 <small>(例：ゼータ ディビジョン)</small></label>
            <input id="te-kana" className="field" value={f.name_kana} onChange={(e) => set('name_kana', e.target.value)} />
          </div>
        </div>
        <div className="ed-2">
          <div>
            <label className="ed-l" htmlFor="te-short">略称 <small>(12文字まで。ロゴがないときに表示)</small></label>
            <input id="te-short" className="field" value={f.short} maxLength={12} onChange={(e) => set('short', e.target.value)} />
          </div>
          <div>
            <label className="ed-l" htmlFor="te-country">国・拠点の国</label>
            <input id="te-country" className="field" value={f.country} onChange={(e) => set('country', e.target.value)} />
          </div>
        </div>
        <div className="ed-2">
          <div>
            <label className="ed-l" htmlFor="te-region">地域 <small>(Japan = 日本チームの一覧に出ます)</small></label>
            <select id="te-region" className="field" value={f.region} onChange={(e) => set('region', e.target.value)}>
              {REGION_OPTIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="ed-l" htmlFor="te-color">チームカラー <small>(カードの光の色)</small></label>
            <div className="te-color">
              <input type="color" aria-label="色を選ぶ" value={/^#[0-9A-Fa-f]{6}$/.test(f.team_color) ? f.team_color : '#394656'} onChange={(e) => set('team_color', e.target.value.toUpperCase())} />
              <input id="te-color" className="field field--sm" value={f.team_color} maxLength={7} onChange={(e) => set('team_color', e.target.value)} />
            </div>
          </div>
        </div>
        <label className="ed-check te-inactive">
          <input type="checkbox" checked={f.inactive} onChange={(e) => set('inactive', e.target.checked)} />
          活動休止中(チームのページを作らず、一覧では押せないカードにする)
        </label>
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>ロゴ・チームの画像</legend>
        {imageBox('logo', 'ロゴ', '背景が透明な PNG がおすすめ。5MBまで')}
        {imageBox('hero', 'チームの画像', '横長(16:9)。チームのページの上と、試合のカードの背景に使います')}
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>紹介文</legend>
        <p className="mod-meta">空欄にすると、その項目はページに出ません。「報道」「未定」にすると小さな印が付きます。</p>
        {TEXT_FIELDS.map(([k, label, rows]) => (
          <div key={k} className="te-text">
            <div className="te-text-h">
              <label className="ed-l" htmlFor={`te-t-${k}`}>{label}</label>
              <select className="field field--sm te-st" aria-label={`${label}の確認状況`} value={f.texts[k].status} onChange={(e) => set('texts', { ...f.texts, [k]: { ...f.texts[k], status: e.target.value as FactStatus } })}>
                {FACT_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <textarea id={`te-t-${k}`} className="field" rows={rows} value={f.texts[k].text} onChange={(e) => set('texts', { ...f.texts, [k]: { ...f.texts[k], text: e.target.value } })} />
          </div>
        ))}
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>実績 <small>{f.achievements.length}件</small></legend>
        <ol className="te-rows">
          {f.achievements.map((a, i) => (
            <li key={i} className="te-row">
              <input className="field field--sm" aria-label={`実績${i + 1}`} value={a.text} onChange={(e) => set('achievements', f.achievements.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
              <select className="field field--sm te-st" aria-label={`実績${i + 1}の確認状況`} value={a.status} onChange={(e) => set('achievements', f.achievements.map((x, j) => (j === i ? { ...x, status: e.target.value as FactStatus } : x)))}>
                {FACT_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <span className="ed-para-btns">
                <button type="button" className="ed-mini" onClick={() => set('achievements', move(f.achievements, i, -1))} disabled={i === 0} aria-label={`実績${i + 1}を上へ`}>↑</button>
                <button type="button" className="ed-mini" onClick={() => set('achievements', move(f.achievements, i, 1))} disabled={i === f.achievements.length - 1} aria-label={`実績${i + 1}を下へ`}>↓</button>
                <button type="button" className="ed-mini ed-mini--x" onClick={() => set('achievements', f.achievements.filter((_, j) => j !== i))} aria-label={`実績${i + 1}を削除`}>×</button>
              </span>
            </li>
          ))}
        </ol>
        <button type="button" className="cmt-act" onClick={() => set('achievements', [...f.achievements, { text: '', status: 'confirmed', sources: [] } as AchievementForm])}>＋ 実績を追加</button>
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>選手 <small>{f.players.length}人</small></legend>
        <ol className="te-players">
          {f.players.map((p, i) => {
            const src = imgSrc(p.photo);
            const id = `te-p${i}`;
            return (
              <li key={i} className="te-player">
                <div className="te-ph">
                  <div className="te-prev te-prev--photo">{src ? <img src={src} alt="" /> : <span className="ed-img-none">写真なし</span>}</div>
                  <label className="cmt-act te-up" htmlFor={`${id}-f`}>{busy === `p${i}` ? 'アップロード中…' : p.photo ? '写真を変える' : '写真を入れる'}</label>
                  <input
                    id={`${id}-f`}
                    className="sr-only"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    disabled={!!busy || readOnly}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const path = await upload(file, `player-${(p.ign || String(i + 1)).toLowerCase()}`, 'photo');
                      if (path) setPlayer(i, { photo: path });
                    }}
                  />
                  {p.photo ? <button type="button" className="cmt-act" onClick={() => setPlayer(i, { photo: '' })}>写真を外す</button> : null}
                </div>
                <div className="te-pf">
                  <div className="ed-2">
                    <div>
                      <label className="ed-l" htmlFor={`${id}-ign`}>選手名(IGN)</label>
                      <input id={`${id}-ign`} className="field field--sm" value={p.ign} onChange={(e) => setPlayer(i, { ign: e.target.value })} />
                    </div>
                    <div>
                      <label className="ed-l" htmlFor={`${id}-name`}>本名</label>
                      <input id={`${id}-name`} className="field field--sm" value={p.name} onChange={(e) => setPlayer(i, { name: e.target.value })} />
                    </div>
                  </div>
                  <div className="ed-2">
                    <div>
                      <label className="ed-l" htmlFor={`${id}-role`}>ロール</label>
                      <input id={`${id}-role`} className="field field--sm" value={p.role} placeholder="デュエリスト" onChange={(e) => setPlayer(i, { role: e.target.value })} />
                    </div>
                    <div>
                      <label className="ed-l" htmlFor={`${id}-c`}>国</label>
                      <input id={`${id}-c`} className="field field--sm" value={p.country} onChange={(e) => setPlayer(i, { country: e.target.value })} />
                    </div>
                  </div>
                  <label className="ed-l" htmlFor={`${id}-note`}>メモ <small>(加入時期など)</small></label>
                  <input id={`${id}-note`} className="field field--sm" value={p.note} onChange={(e) => setPlayer(i, { note: e.target.value })} />
                  {credit(p.photo, '写真', id)}
                </div>
                <span className="ed-para-btns te-pbtns">
                  <button type="button" className="ed-mini" onClick={() => set('players', move(f.players, i, -1))} disabled={i === 0} aria-label={`${p.ign || `選手${i + 1}`}を上へ`}>↑</button>
                  <button type="button" className="ed-mini" onClick={() => set('players', move(f.players, i, 1))} disabled={i === f.players.length - 1} aria-label={`${p.ign || `選手${i + 1}`}を下へ`}>↓</button>
                  <button
                    type="button"
                    className="ed-mini ed-mini--x"
                    onClick={() => window.confirm(`${p.ign || `選手${i + 1}`} を外しますか？`) && set('players', f.players.filter((_, j) => j !== i))}
                    aria-label={`${p.ign || `選手${i + 1}`}を削除`}
                  >
                    ×
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
        <button type="button" className="cmt-act" onClick={() => set('players', [...f.players, emptyPlayer()])}>＋ 選手を追加</button>

        <p className="ed-l te-staff-h">スタッフ <small>{f.staff.length}人</small></p>
        <ol className="te-rows">
          {f.staff.map((m, i) => (
            <li key={i} className="te-row te-row--staff">
              <input className="field field--sm" aria-label={`スタッフ${i + 1}の名前`} placeholder="名前" value={m.ign} onChange={(e) => set('staff', f.staff.map((x, j) => (j === i ? { ...x, ign: e.target.value } : x)))} />
              <input className="field field--sm" aria-label={`スタッフ${i + 1}の役職`} placeholder="ヘッドコーチ" value={m.role} onChange={(e) => set('staff', f.staff.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))} />
              <span className="ed-para-btns">
                <button type="button" className="ed-mini ed-mini--x" onClick={() => set('staff', f.staff.filter((_, j) => j !== i))} aria-label={`スタッフ${i + 1}を削除`}>×</button>
              </span>
            </li>
          ))}
        </ol>
        <button type="button" className="cmt-act" onClick={() => set('staff', [...f.staff, { ign: '', role: '' }])}>＋ スタッフを追加</button>
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>リンク</legend>
        <div className="te-links">
          {LINK_FIELDS.map(([k, label]) => (
            <div key={k}>
              <label className="ed-l" htmlFor={`te-l-${k}`}>{label}</label>
              <input id={`te-l-${k}`} className="field field--sm" inputMode="url" placeholder="https://…" value={f.links[k]} onChange={(e) => set('links', { ...f.links, [k]: e.target.value })} />
            </div>
          ))}
        </div>
      </fieldset>

      <div className="ed-actions">
        {msg ? <p className={msg.ok ? 'form-ok' : 'cmt-err'} role="status">{msg.t}</p> : null}
        <div className="ed-actions-row">
          {edited && !readOnly ? (
            <button type="button" className="cmt-act cmt-act--danger" disabled={pending} onClick={reset}>元のデータに戻す</button>
          ) : null}
          <span className="ed-spacer" />
          <button type="button" className="btn btn--sm btn--solid" disabled={pending || readOnly || !!busy} onClick={save}>
            {pending ? '保存中…' : '保存'}
          </button>
        </div>
      </div>
    </div>
  );
}
