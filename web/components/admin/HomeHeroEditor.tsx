'use client';
// Top image editor (/admin/site): upload → preview (PC 16:9 and phone 3:4 crops) → focus point → save.
// The file goes straight from the browser to Storage (news-images/site/…) with a signed upload URL.
/* eslint-disable @next/next/no-img-element */
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { createHomeHeroUpload, resetHomeHero, saveHomeHero } from '@/app/admin/site/actions';
import type { HomeHero } from '@/lib/site-settings';
import { getBrowserSupabase } from '@/lib/supabase/client';
import { storagePublicUrl } from '@/lib/supabase/env';

type Form = Omit<HomeHero, 'updated_at'>;
const EMPTY: Form = { path: '', alt: '', credit: '', focus_x: 50, focus_y: 50 };

export function HomeHeroEditor({ current, fallback, readOnly }: {
  current: HomeHero | null;
  /** the built-in image shown while nothing is set */
  fallback: { src: string; portrait: string; alt: string; credit: string };
  readOnly: boolean;
}) {
  const router = useRouter();
  const [f, setF] = useState<Form>(current ? { ...EMPTY, ...current } : EMPTY);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const src = f.path ? storagePublicUrl(f.path) : fallback.src;
  const pos = f.path ? `${f.focus_x}% ${f.focus_y}%` : '0% 35%';

  async function upload(file: File) {
    setMsg(null);
    const sb = getBrowserSupabase();
    if (!sb) return setMsg({ ok: false, t: 'Supabase が未設定です。' });
    setBusy(true);
    try {
      const r = await createHomeHeroUpload(file.type, file.size);
      if (!r.ok) return setMsg({ ok: false, t: r.error });
      const { error } = await sb.storage.from('news-images').uploadToSignedUrl(r.path!, r.token!, file, { contentType: file.type });
      if (error) return setMsg({ ok: false, t: `アップロードできませんでした：${error.message}` });
      setF((x) => ({ ...x, path: r.path!, focus_x: 50, focus_y: 50 }));
      setMsg({ ok: true, t: '画像をアップロードしました。見え方を確かめて「保存」を押すと反映されます。' });
    } finally {
      setBusy(false);
    }
  }
  function save() {
    setMsg(null);
    start(async () => {
      const r = await saveHomeHero(f);
      setMsg(r.ok ? { ok: true, t: r.msg || '保存しました。' } : { ok: false, t: r.error });
      if (r.ok) router.refresh();
    });
  }
  function reset() {
    if (!window.confirm('トップの画像を、はじめの画像(トロフィー)に戻しますか？')) return;
    setMsg(null);
    start(async () => {
      const r = await resetHomeHero();
      if (!r.ok) return setMsg({ ok: false, t: r.error });
      setF(EMPTY);
      setMsg({ ok: true, t: r.msg || '戻しました。' });
      router.refresh();
    });
  }

  return (
    <div className="ed">
      <div className="ed-head">
        <p className="ed-id">
          <span className={`adm-st adm-st--${current ? 'published' : 'draft'}`}>{current ? '変更済み' : 'はじめの画像'}</span>
          トップページのいちばん上の画像
        </p>
        <a className="link-arrow" href="/" target="_blank" rel="noopener">
          トップページを開く <span className="arrow" aria-hidden="true">→</span>
        </a>
      </div>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>見え方</legend>
        <div className="hh-prev">
          <figure className="hh-frame hh-frame--pc">
            <div className="hh-img"><img src={src || ''} alt="" style={{ objectPosition: pos }} /><span className="hh-shade" aria-hidden="true" /></div>
            <figcaption>PC</figcaption>
          </figure>
          <figure className="hh-frame hh-frame--sp">
            <div className="hh-img"><img src={(f.path ? src : fallback.portrait) || ''} alt="" style={{ objectPosition: f.path ? pos : '50% 50%' }} /><span className="hh-shade" aria-hidden="true" /></div>
            <figcaption>スマホ</figcaption>
          </figure>
        </div>
        <p className="mod-meta">左側には見出しの文字が重なります。写真の主役は右寄りにあると見やすくなります。</p>
        {f.path ? (
          <div className="ed-2">
            <div>
              <label className="ed-l" htmlFor="hh-fx">残す位置(横) <small>{f.focus_x}%　左 ← → 右</small></label>
              <input id="hh-fx" type="range" min={0} max={100} value={f.focus_x} onChange={(e) => set('focus_x', Number(e.target.value))} />
            </div>
            <div>
              <label className="ed-l" htmlFor="hh-fy">残す位置(縦) <small>{f.focus_y}%　上 ← → 下</small></label>
              <input id="hh-fy" type="range" min={0} max={100} value={f.focus_y} onChange={(e) => set('focus_y', Number(e.target.value))} />
            </div>
          </div>
        ) : null}
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>画像</legend>
        <label className="ed-l" htmlFor="hh-file">画像を選ぶ <small>(横長の写真がおすすめ。1600×900 以上、5MBまで)</small></label>
        <input
          id="hh-file"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          disabled={busy || readOnly}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) upload(file);
          }}
        />
        {busy ? <p className="mod-meta">アップロード中…</p> : null}
        {f.path ? (
          <>
            <div className="ed-2">
              <div>
                <label className="ed-l" htmlFor="hh-alt">画像の説明 <small>(読み上げ用。例：Champions のトロフィー)</small></label>
                <input id="hh-alt" className="field" maxLength={120} value={f.alt} onChange={(e) => set('alt', e.target.value)} />
              </div>
              <div>
                <label className="ed-l" htmlFor="hh-credit">クレジット <small>(例：写真：Riot Games)</small></label>
                <input id="hh-credit" className="field" maxLength={160} value={f.credit} onChange={(e) => set('credit', e.target.value)} />
              </div>
            </div>
          </>
        ) : (
          <p className="mod-meta">いまは、はじめの画像を表示しています(「{fallback.alt}」/ {fallback.credit})。</p>
        )}
      </fieldset>

      <div className="ed-actions">
        {msg ? <p className={msg.ok ? 'form-ok' : 'cmt-err'} role="status">{msg.t}</p> : null}
        <div className="ed-actions-row">
          {current && !readOnly ? (
            <button type="button" className="cmt-act cmt-act--danger" disabled={pending} onClick={reset}>はじめの画像に戻す</button>
          ) : null}
          <span className="ed-spacer" />
          <button type="button" className="btn btn--sm btn--solid" disabled={pending || readOnly || busy || !f.path} onClick={save}>
            {pending ? '保存中…' : '保存'}
          </button>
        </div>
      </div>
    </div>
  );
}
