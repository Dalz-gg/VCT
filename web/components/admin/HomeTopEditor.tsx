'use client';
// Home first-screen editor (/admin/site): texts, two buttons and the top image → live preview (PC / phone) → save.
// An uploaded image goes straight from the browser to Storage (news-images/site/…) with a signed upload URL.
// The preview renders the same <HeroCopy> / side cards / theme classes as the home page.
// Right-side cards: order, show / hide, texts and an optional custom link card. Color theme: card color + title accent.
/* eslint-disable @next/next/no-img-element */
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { createHomeHeroUpload, resetHomeTop, saveHomeTop } from '@/app/admin/site/actions';
import { CustomCard, MeCardView } from '@/components/home/HeroCards';
import { HeroCopy } from '@/components/home/HeroCopy';
import { Arrow, Go } from '@/components/ui/primitives';
import {
  ACCENT_THEMES, CARD_THEMES, charLen, checkHomeTop, HERO_ASSETS, HOME_TOP_LIMITS as L, sameHomeTop, SIDE_CARDS, themeClass, visibleSide,
  type AccentTheme, type CardTheme, type HeroAssetId, type HeroImage, type HomeTop, type SideCardId,
} from '@/lib/site-settings';
import { sv } from '@/lib/site';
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
  order: SideCardId[];
  hidden: SideCardId[];
  bkLabel: string;
  meTitle: string;
  meSub: string;
  /** custom card switched on (its texts are kept while it is off) */
  cOn: boolean;
  cKicker: string;
  cTitle: string;
  cSub: string;
  cHref: string;
  card: CardTheme;
  accent: AccentTheme;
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
  order: [...t.side.order],
  hidden: [...t.side.hidden],
  bkLabel: t.side.bracket_label,
  meTitle: t.side.me_title,
  meSub: t.side.me_sub,
  cOn: !!t.side.custom,
  cKicker: t.side.custom?.kicker || '',
  cTitle: t.side.custom?.title || '',
  cSub: t.side.custom?.sub || '',
  cHref: t.side.custom?.href || '',
  card: t.theme.card,
  accent: t.theme.accent,
});
const toSide = (f: Form) => ({
  order: f.order,
  hidden: f.hidden,
  bracket_label: f.bkLabel,
  me_title: f.meTitle,
  me_sub: f.meSub,
  custom: f.cOn ? { kicker: f.cKicker, title: f.cTitle, sub: f.cSub, href: f.cHref } : null,
});
const toValue = (f: Form) => ({
  kicker: f.kicker,
  season: f.season,
  title: f.title,
  lead: f.lead,
  primary: { label: f.pLabel, href: f.pHref },
  secondary: { label: f.sLabel, href: f.sHref },
  image: f.image,
  side: toSide(f),
  theme: { card: f.card, accent: f.accent },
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
    side: {
      order: f.order,
      hidden: f.hidden,
      bracket_label: f.bkLabel.trim() || 'トーナメント表',
      me_title: f.meTitle.trim() || '(見出し)',
      me_sub: f.meSub.trim(),
      custom: f.cOn ? { kicker: f.cKicker.trim(), title: f.cTitle.trim() || '(見出し)', sub: f.cSub.trim(), href: '#' } : null,
    },
    theme: { card: f.card, accent: f.accent },
  };
};

/** The right-side cards as the home page draws them; the automatic ones get sample text. */
function SidePreview({ top }: { top: HomeTop }) {
  const ids = visibleSide(top.side);
  if (!ids.length) return null;
  const st = (id: SideCardId) => sv({ '--i': 6 + ids.indexOf(id) });
  const cards: Record<SideCardId, React.ReactNode> = {
    next: (
      <span className="h-next ld" style={st('next')}>
        <span className="h-next-k"><b className="en">Next</b><span className="htp-auto">自動</span></span>
        <span className="h-next-t">次の大会・試合</span>
        <span className="h-next-m">日程に合わせて自動で表示 · <span className="cd">あと3日</span></span>
        <Go />
      </span>
    ),
    bracket: (
      <span className="h-bk ld" style={st('bracket')}>
        <span className="h-bk-k en">Bracket</span>
        <span className="h-bk-t">(大会名) {top.side.bracket_label}</span>
        <Arrow />
      </span>
    ),
    me: <MeCardView style={st('me')} title={top.side.me_title} sub={top.side.me_sub} href="#" />,
    custom: top.side.custom ? <CustomCard c={{ ...top.side.custom, href: '#' }} style={st('custom')} /> : null,
  };
  return <div className="h-side">{ids.map((id) => <span key={id} style={{ display: 'contents' }}>{cards[id]}</span>)}</div>;
}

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
  const move = (i: number, d: -1 | 1) =>
    setF((x) => {
      const order = [...x.order];
      const j = i + d;
      if (j < 0 || j >= order.length) return x;
      [order[i], order[j]] = [order[j], order[i]];
      return { ...x, order };
    });
  const toggle = (id: SideCardId, on: boolean) =>
    setF((x) => (id === 'custom' ? { ...x, cOn: on, hidden: x.hidden.filter((h) => h !== id) } : { ...x, hidden: on ? x.hidden.filter((h) => h !== id) : [...x.hidden, id] }));
  const isOn = (id: SideCardId) => (id === 'custom' ? f.cOn && !f.hidden.includes(id) : !f.hidden.includes(id));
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
    if (!window.confirm('トップ画面を、はじめの内容(見出し・ボタン・トロフィーの画像・右側のカード・カラー)に戻しますか？')) return;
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
      <div className={`htp ${themeClass(preview.theme)}`} inert aria-hidden="true">
        <div className="htp-media">{im.src ? <img src={im.src} alt="" style={{ objectPosition: im.pos }} /> : null}</div>
        <div className="htp-slash" />
        <div className="htp-inner">
          <HeroCopy top={preview} titleId={`htp-t-${kind}`} />
          <SidePreview top={preview} />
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
        <p className="ed-l htp-cap">プレビュー <small>(「次の大会・試合」とトーナメント表のカードの中身は、トップページでは日程に合わせて自動で入ります)</small></p>
        <div className="htp-prev">
          {frame('pc', pc)}
          {frame('sp', sp)}
        </div>
      </section>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>カラーテーマ</legend>
        <p className="ed-l">カードの色</p>
        <div className="htp-sw-row" role="radiogroup" aria-label="カードの色">
          {(Object.keys(CARD_THEMES) as CardTheme[]).map((id) => (
            <button key={id} type="button" role="radio" aria-checked={f.card === id} className={`htp-sw${f.card === id ? ' is-on' : ''}`} onClick={() => set('card', id)}>
              <span className={`htp-chip htp-chip--${id}`} aria-hidden="true"><i /><i /></span>
              <b>{CARD_THEMES[id].label}</b>
              <small>{CARD_THEMES[id].note}</small>
            </button>
          ))}
        </div>
        <p className="ed-l">見出しの強調色</p>
        <div className="htp-sw-row" role="radiogroup" aria-label="見出しの強調色">
          {(Object.keys(ACCENT_THEMES) as AccentTheme[]).map((id) => (
            <button key={id} type="button" role="radio" aria-checked={f.accent === id} className={`htp-sw${f.accent === id ? ' is-on' : ''}`} onClick={() => set('accent', id)}>
              <span className={`htp-chip htp-chip--a-${id}`} aria-hidden="true"><span>VCTを</span><span className="r">楽しく。</span></span>
              <b>{ACCENT_THEMES[id].label}</b>
              <small>{ACCENT_THEMES[id].note}</small>
            </button>
          ))}
        </div>
        <p className="mod-meta">どの組み合わせでも、赤いボタンとサイトの色(紺・赤・クリーム)はそのままです。</p>
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>右側のカード <small>(スマホでは見出しの下に並びます)</small></legend>
        <ol className="htp-cards">
          {f.order.map((id, i) => {
            const on = isOn(id);
            return (
              <li key={id} className={`htp-card${on ? '' : ' is-off'}`}>
                <span className="htp-card-n">{i + 1}</span>
                <span className="htp-card-b">
                  <b>{SIDE_CARDS[id].label}</b>
                  <small>{SIDE_CARDS[id].note}</small>
                </span>
                <span className="htp-card-a">
                  <button type="button" className="htp-mv" aria-label={`${SIDE_CARDS[id].label}を上へ`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                  <button type="button" className="htp-mv" aria-label={`${SIDE_CARDS[id].label}を下へ`} disabled={i === f.order.length - 1} onClick={() => move(i, 1)}>↓</button>
                  <label className="ed-check">
                    <input type="checkbox" checked={on} onChange={(e) => toggle(id, e.target.checked)} /> 表示
                  </label>
                </span>
              </li>
            );
          })}
        </ol>
        <div className="ed-2">
          <div>
            <label className="ed-l" htmlFor="ht-bk">トーナメント表のカードの文字 <small>(大会名のあとに続きます) <Count n={charLen(f.bkLabel.trim())} max={L.bracketLabel} /></small></label>
            <input id="ht-bk" className="field" maxLength={L.bracketLabel + 8} value={f.bkLabel} onChange={(e) => set('bkLabel', e.target.value)} />
          </div>
          <div />
          <div>
            <label className="ed-l" htmlFor="ht-mt">マイページのカードの見出し <small>(ログインしていない人に表示) <Count n={charLen(f.meTitle.trim())} max={L.meTitle} /></small></label>
            <input id="ht-mt" className="field" maxLength={L.meTitle + 8} value={f.meTitle} onChange={(e) => set('meTitle', e.target.value)} />
          </div>
          <div>
            <label className="ed-l" htmlFor="ht-ms">マイページのカードの説明 <small>(空欄で非表示) <Count n={charLen(f.meSub.trim())} max={L.meSub} /></small></label>
            <input id="ht-ms" className="field" maxLength={L.meSub + 8} value={f.meSub} onChange={(e) => set('meSub', e.target.value)} />
          </div>
        </div>
        <p className="mod-meta">ログイン中の人には「マイページ」と名前が表示されます。</p>
        {f.cOn ? (
          <div className="ed-2">
            <div>
              <label className="ed-l" htmlFor="ht-ck">おすすめリンク：小見出し <small>(英字がおすすめ・空欄で非表示) <Count n={charLen(f.cKicker.trim())} max={L.sideKicker} /></small></label>
              <input id="ht-ck" className="field" maxLength={L.sideKicker + 8} value={f.cKicker} onChange={(e) => set('cKicker', e.target.value)} placeholder="Event" />
            </div>
            <div>
              <label className="ed-l" htmlFor="ht-ct">おすすめリンク：見出し <small><Count n={charLen(f.cTitle.trim())} max={L.sideTitle} /></small></label>
              <input id="ht-ct" className="field" maxLength={L.sideTitle + 8} value={f.cTitle} onChange={(e) => set('cTitle', e.target.value)} />
            </div>
            <div>
              <label className="ed-l" htmlFor="ht-cs">おすすめリンク：説明 <small>(空欄で非表示) <Count n={charLen(f.cSub.trim())} max={L.sideSub} /></small></label>
              <input id="ht-cs" className="field" maxLength={L.sideSub + 8} value={f.cSub} onChange={(e) => set('cSub', e.target.value)} />
            </div>
            <div>
              <label className="ed-l" htmlFor="ht-ch">おすすめリンク：リンク先</label>
              <input id="ht-ch" className="field" inputMode="url" maxLength={L.href} value={f.cHref} onChange={(e) => set('cHref', e.target.value)} placeholder="/live または https://…" />
            </div>
          </div>
        ) : (
          <p className="mod-meta">「おすすめリンク」の「表示」をオンにすると、告知やイベントなど自由なカードを作れます。</p>
        )}
      </fieldset>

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
