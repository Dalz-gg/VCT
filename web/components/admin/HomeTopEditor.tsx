'use client';
// Home first-screen editor (/admin/site): texts, two buttons and the top image → live preview (PC / phone) → save.
// An uploaded image goes straight from the browser to Storage (news-images/site/…) with a signed upload URL.
// The preview renders the same <HeroCopy> as the home page.
/* eslint-disable @next/next/no-img-element */
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { createHomeHeroUpload, resetHomeTop, saveHomeTop } from '@/app/admin/site/actions';
import { HeroCopy } from '@/components/home/HeroCopy';
import {
  charLen, checkHomeTop, HERO_ASSETS, HOME_TOP_LIMITS as L, sameHomeTop,
  type HeroAssetId, type HeroImage, type HomeTop,
} from '@/lib/site-settings';
import { getBrowserSupabase } from '@/lib/supabase/client';
import { storagePublicUrl } from '@/lib/supabase/env';

type Upload = Extract<HeroImage, { kind: 'upload' }>;
interface Form {
  kicker: string;
  season: string;
  title: string;
  lead: string;
  pLabel: string;
  pHref: string;
  sLabel: string;
  sHref: string;
  image: HeroImage;
  /** the last uploaded image, kept while another image is picked */
  upload: Upload | null;
}

const toForm = (t: HomeTop): Form => ({
  kicker: t.kicker,
  season: t.season,
  title: t.title.join('\n'),
  lead: t.lead.join('\n'),
  pLabel: t.primary.label,
  pHref: t.primary.href,
  sLabel: t.secondary?.label || '',
  sHref: t.secondary?.href || '',
  image: t.image,
  upload: t.image.kind === 'upload' ? t.image : null,
});
const toValue = (f: Form) => ({
  kicker: f.kicker,
  season: f.season,
  title: f.title,
  lead: f.lead,
  primary: { label: f.pLabel, href: f.pHref },
  secondary: { label: f.sLabel, href: f.sHref },
  image: f.image,
});
/** For the preview: what the form would show, even before it is valid. */
const roughTop = (f: Form): HomeTop => {
  const ls = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  const title = ls(f.title).slice(0, L.titleLines);
  return {
    kicker: f.kicker.trim(),
    season: f.season.trim(),
    title: title.length ? title : ['(見出し)'],
    lead: ls(f.lead).slice(0, L.leadParts),
    primary: { label: f.pLabel.trim() || '(ボタン)', href: '#' },
    secondary: f.sLabel.trim() ? { label: f.sLabel.trim(), href: f.sHref.trim() || '#' } : null,
    image: f.image,
  };
};

function imgOf(im: HeroImage, phone: boolean) {
  if (im.kind === 'upload') return { src: storagePublicUrl(im.path) || '', pos: `${im.focus_x}% ${im.focus_y}%` };
  const a = HERO_ASSETS[im.id].img;
  if (im.id === 'trophy') return phone ? { src: HERO_ASSETS.trophy.img.portrait.src, pos: '50% 50%' } : { src: a.src, pos: '0% 35%' };
  return { src: a.src, pos: `${im.focus_x}% ${im.focus_y}%` };
}

function Count({ n, max }: { n: number; max: number }) {
  return <small className={n > max ? 'htp-over' : undefined}>{n}/{max}</small>;
}

export function HomeTopEditor({ current, fallback, source, tableMissing, readOnly, canUpload }: {
  current: HomeTop;
  /** the built-in screen (「はじめに戻す」) */
  fallback: HomeTop;
  source: 'saved' | 'legacy' | 'default';
  tableMissing: boolean;
  readOnly: boolean;
  canUpload: boolean;
}) {
  const router = useRouter();
  const [f, setF] = useState<Form>(() => toForm(current));
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const setFocus = (k: 'focus_x' | 'focus_y', v: number) =>
    setF((x) => {
      const image = { ...x.image, [k]: v } as HeroImage;
      return { ...x, image, upload: image.kind === 'upload' ? image : x.upload };
    });
  const setUploadText = (k: 'alt' | 'credit', v: string) =>
    setF((x) => {
      if (x.image.kind !== 'upload') return x;
      const image = { ...x.image, [k]: v };
      return { ...x, image, upload: image };
    });

  const check = useMemo(() => checkHomeTop(toValue(f)), [f]);
  const preview = check.ok ? check.value : roughTop(f);
  const dirty = !check.ok || !sameHomeTop(check.value, current);
  const isDefault = check.ok && sameHomeTop(check.value, fallback);
  const titleLines = f.title.split('\n').map((x) => x.trim()).filter(Boolean);
  const leadLen = charLen(f.lead.split('\n').map((x) => x.trim()).join(''));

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
      const prev = f.upload;
      const image: Upload = { kind: 'upload', path: r.path!, alt: prev?.alt || '', credit: prev?.credit || '', focus_x: 50, focus_y: 50 };
      setF((x) => ({ ...x, image, upload: image }));
      setMsg({ ok: true, t: '画像をアップロードしました。説明とクレジットを入れ、見え方を確かめて「保存」を押すと反映されます。' });
    } finally {
      setBusy(false);
    }
  }
  function save() {
    setMsg(null);
    if (!check.ok) return setMsg({ ok: false, t: check.error });
    start(async () => {
      const r = await saveHomeTop(check.value);
      setMsg(r.ok ? { ok: true, t: r.msg || '保存しました。' } : { ok: false, t: r.error });
      if (r.ok) router.refresh();
    });
  }
  function reset() {
    if (!window.confirm('トップ画面を、はじめの内容(見出し・ボタン・トロフィーの画像)に戻しますか？')) return;
    setMsg(null);
    start(async () => {
      const r = await resetHomeTop();
      if (!r.ok) return setMsg({ ok: false, t: r.error });
      setF(toForm(fallback));
      setMsg({ ok: true, t: r.msg || '戻しました。' });
      router.refresh();
    });
  }

  const pc = imgOf(preview.image, false);
  const sp = imgOf(preview.image, true);
  const frame = (kind: 'pc' | 'sp', im: { src: string; pos: string }) => (
    <figure className={`htp-frame htp-frame--${kind}`}>
      <div className="htp" inert aria-hidden="true">
        <div className="htp-media">{im.src ? <img src={im.src} alt="" style={{ objectPosition: im.pos }} /> : null}</div>
        <div className="htp-slash" />
        <div className="htp-inner">
          <HeroCopy top={preview} titleId={`htp-t-${kind}`} />
        </div>
      </div>
      <figcaption>{kind === 'pc' ? 'PC' : 'スマホ'}</figcaption>
    </figure>
  );
  const stLabel = source === 'saved' ? '変更済み' : source === 'legacy' ? '画像だけ変更済み' : 'はじめの内容';
  const im = f.image;

  return (
    <div className="ed htp-ed">
      <div className="ed-head">
        <p className="ed-id">
          <span className={`adm-st adm-st--${source === 'default' ? 'draft' : 'published'}`}>{stLabel}</span>
          トップページの最初の画面
        </p>
        <a className="link-arrow" href="/" target="_blank" rel="noopener">
          トップページを開く <span className="arrow" aria-hidden="true">→</span>
        </a>
      </div>

      {tableMissing ? (
        <p className="adm-banner" role="note">
          保存先のテーブル(site_settings)がまだありません。Supabase の SQL Editor で <code>supabase/setup-0010.sql</code> を実行すると保存できるようになります。
        </p>
      ) : null}

      <section className="ed-box htp-box" aria-label="プレビュー">
        <p className="ed-l htp-cap">プレビュー <small>(右側の「次の試合」などのカードは、トップページでは自動で表示されます)</small></p>
        <div className="htp-prev">
          {frame('pc', pc)}
          {frame('sp', sp)}
        </div>
      </section>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>文字</legend>
        <div className="ed-2">
          <div>
            <label className="ed-l" htmlFor="ht-kicker">小見出し <small>(英字がおすすめ・空欄で非表示) <Count n={charLen(f.kicker.trim())} max={L.kicker} /></small></label>
            <input id="ht-kicker" className="field" maxLength={L.kicker + 8} value={f.kicker} onChange={(e) => set('kicker', e.target.value)} />
          </div>
          <div>
            <label className="ed-l" htmlFor="ht-season">シーズン表示 <small>(赤い文字・空欄で非表示) <Count n={charLen(f.season.trim())} max={L.season} /></small></label>
            <input id="ht-season" className="field" maxLength={L.season + 8} value={f.season} onChange={(e) => set('season', e.target.value)} />
          </div>
        </div>
        <label className="ed-l" htmlFor="ht-title">
          見出し <small>(1行ずつ改行・{L.titleLines}行まで・1行{L.titleLine}文字まで。2行以上のときは最後の行が赤になります) {titleLines.length}/{L.titleLines}行</small>
        </label>
        <textarea id="ht-title" className="field htp-ta" rows={3} value={f.title} onChange={(e) => set('title', e.target.value)} aria-describedby="ht-title-n" />
        <p id="ht-title-n" className="mod-meta">
          {titleLines.map((t, i) => <span key={i} className={charLen(t) > L.titleLine ? 'htp-over' : undefined}>{i + 1}行目 {charLen(t)}文字{i < titleLines.length - 1 ? '　' : ''}</span>)}
        </p>
        <label className="ed-l" htmlFor="ht-lead">説明文 <small>(改行した所だけで折り返します・{L.leadParts}行まで) <Count n={leadLen} max={L.lead} /></small></label>
        <textarea id="ht-lead" className="field htp-ta" rows={2} value={f.lead} onChange={(e) => set('lead', e.target.value)} />
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>ボタン <small>(リンク先は「/format」のようなサイト内のページか、https:// で始まるURL)</small></legend>
        <div className="ed-2">
          <div>
            <label className="ed-l" htmlFor="ht-pl">1つ目(赤いボタン)の文字 <small><Count n={charLen(f.pLabel.trim())} max={L.label} /></small></label>
            <input id="ht-pl" className="field" maxLength={L.label + 8} value={f.pLabel} onChange={(e) => set('pLabel', e.target.value)} />
          </div>
          <div>
            <label className="ed-l" htmlFor="ht-ph">1つ目のリンク先</label>
            <input id="ht-ph" className="field" inputMode="url" maxLength={L.href} value={f.pHref} onChange={(e) => set('pHref', e.target.value)} placeholder="/format" />
          </div>
          <div>
            <label className="ed-l" htmlFor="ht-sl">2つ目の文字 <small>(空欄で非表示) <Count n={charLen(f.sLabel.trim())} max={L.label} /></small></label>
            <input id="ht-sl" className="field" maxLength={L.label + 8} value={f.sLabel} onChange={(e) => set('sLabel', e.target.value)} />
          </div>
          <div>
            <label className="ed-l" htmlFor="ht-sh">2つ目のリンク先 <small>(Discord の招待URLなら Discord のボタンになります)</small></label>
            <input id="ht-sh" className="field" inputMode="url" maxLength={L.href} value={f.sHref} onChange={(e) => set('sHref', e.target.value)} placeholder="https://discord.gg/…" />
          </div>
        </div>
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>画像</legend>
        <div className="htp-pick" role="radiogroup" aria-label="画像を選ぶ">
          {(Object.keys(HERO_ASSETS) as HeroAssetId[]).map((id) => {
            const on = im.kind === 'asset' && im.id === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                className={`htp-opt${on ? ' is-on' : ''}`}
                onClick={() => set('image', { kind: 'asset', id, focus_x: im.focus_x, focus_y: im.focus_y })}
              >
                <img src={HERO_ASSETS[id].img.src} alt="" loading="lazy" />
                <span>{HERO_ASSETS[id].label}</span>
              </button>
            );
          })}
          {f.upload ? (
            <button
              type="button"
              role="radio"
              aria-checked={im.kind === 'upload'}
              className={`htp-opt${im.kind === 'upload' ? ' is-on' : ''}`}
              onClick={() => set('image', f.upload!)}
            >
              <img src={storagePublicUrl(f.upload.path) || ''} alt="" loading="lazy" />
              <span>アップロードした画像</span>
            </button>
          ) : null}
        </div>

        <label className="ed-l" htmlFor="ht-file">画像をアップロード <small>(横長の写真がおすすめ。1600×900 以上、5MBまで)</small></label>
        <input
          id="ht-file"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          disabled={busy || readOnly || !canUpload}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) upload(file);
          }}
        />
        {!canUpload ? <p className="mod-meta">アップロードには Supabase の設定が必要です。上の画像から選べます。</p> : null}
        {busy ? <p className="mod-meta">アップロード中…</p> : null}

        {im.kind === 'upload' ? (
          <div className="ed-2">
            <div>
              <label className="ed-l" htmlFor="ht-alt">画像の説明 <small>(読み上げ用。例：Champions のトロフィー)</small></label>
              <input id="ht-alt" className="field" maxLength={L.alt} value={im.alt} onChange={(e) => setUploadText('alt', e.target.value)} />
            </div>
            <div>
              <label className="ed-l" htmlFor="ht-credit">クレジット <small>(例：写真：Riot Games)</small></label>
              <input id="ht-credit" className="field" maxLength={L.credit} value={im.credit} onChange={(e) => setUploadText('credit', e.target.value)} />
            </div>
          </div>
        ) : null}
        {im.kind === 'upload' || im.id !== 'trophy' ? (
          <div className="ed-2">
            <div>
              <label className="ed-l" htmlFor="ht-fx">残す位置(横) <small>{im.focus_x}%　左 ← → 右</small></label>
              <input id="ht-fx" type="range" min={0} max={100} value={im.focus_x} onChange={(e) => setFocus('focus_x', Number(e.target.value))} />
            </div>
            <div>
              <label className="ed-l" htmlFor="ht-fy">残す位置(縦) <small>{im.focus_y}%　上 ← → 下</small></label>
              <input id="ht-fy" type="range" min={0} max={100} value={im.focus_y} onChange={(e) => setFocus('focus_y', Number(e.target.value))} />
            </div>
          </div>
        ) : (
          <p className="mod-meta">トロフィーの画像は、PC とスマホでそれぞれ見やすい切り抜きになっています。</p>
        )}
        <p className="mod-meta">左側には見出しの文字が重なります。写真の主役は右寄りにあると見やすくなります。</p>
      </fieldset>

      <div className="ed-actions">
        {msg ? <p className={msg.ok ? 'form-ok' : 'cmt-err'} role="status">{msg.t}</p> : !check.ok && dirty ? <p className="cmt-err" role="status">{check.error}</p> : null}
        <div className="ed-actions-row">
          {!readOnly && (source !== 'default' || !isDefault) ? (
            <button type="button" className="cmt-act cmt-act--danger" disabled={pending || busy} onClick={reset}>はじめの内容に戻す</button>
          ) : null}
          <span className="ed-spacer" />
          {dirty && check.ok ? <span className="mod-meta">未保存の変更があります</span> : null}
          <button type="button" className="btn btn--sm btn--solid" disabled={pending || readOnly || busy || !check.ok || !dirty} onClick={save}>
            {pending ? '保存中…' : '保存'}
          </button>
        </div>
      </div>
    </div>
  );
}
