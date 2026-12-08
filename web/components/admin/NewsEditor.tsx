'use client';
// News editor (admin). Plain form controls; saving goes through Server Actions (app/admin/actions.ts),
// images go straight from the browser to Storage (news-images) with a signed upload URL.
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { createImageUpload, deleteNews, saveNews, xImageFromPost } from '@/app/admin/actions';
import { CATEGORIES, FACT_JP, FACT_STATUSES, REGIONS, STATUS_JP, jstLocalToIso, type NewsDraft } from '@/lib/admin/news-form';
import { getBrowserSupabase } from '@/lib/supabase/client';
import { imageBlock, isXImage, parseBlock, type BodyImage } from '@/lib/news-body';
import { storagePublicUrl } from '@/lib/supabase/env';

type Team = { slug: string; name: string };

function move<T>(a: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= a.length) return a;
  const b = [...a];
  [b[i], b[j]] = [b[j], b[i]];
  return b;
}

const imgUrl = (p: string) => (!p ? null : isXImage(p) ? p : /^\/?assets\//.test(p) ? `/${p.replace(/^\//, '')}` : /^https?:/.test(p) ? null : storagePublicUrl(p));

export function NewsEditor({ initial, teams, readOnly }: { initial: NewsDraft; teams: Team[]; readOnly: boolean }) {
  const router = useRouter();
  const [d, setD] = useState<NewsDraft>(initial);
  const [preview, setPreview] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [fetchingX, setFetchingX] = useState(false);
  const [xPostForHero, setXPostForHero] = useState('');
  const [teamQ, setTeamQ] = useState('');
  const set = <K extends keyof NewsDraft>(k: K, v: NewsDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const isNew = !d.id;
  const live = d.status === 'published' || d.status === 'scheduled';
  const future = !!d.published_at && (jstLocalToIso(d.published_at) || '') > new Date().toISOString();
  const idPreview = isNew ? `${(d.published_at || new Date(Date.now() + 9 * 3600e3).toISOString()).slice(0, 10)}-${d.slug || '…'}` : d.id;
  const shownTeams = useMemo(() => {
    const q = teamQ.trim().toLowerCase();
    return teams.filter((t) => !q || t.slug.includes(q) || t.name.toLowerCase().includes(q) || d.teams.includes(t.slug));
  }, [teams, teamQ, d.teams]);

  function run(intent: 'save' | 'publish' | 'unpublish') {
    setMsg(null);
    start(async () => {
      const r = await saveNews(d, intent);
      if (!r.ok) return setMsg({ ok: false, t: r.error });
      setMsg({ ok: true, t: r.msg || '保存しました。' });
      if (isNew && r.id) router.replace(`/admin/news/${r.id}`);
      else router.refresh();
    });
  }
  /** Uploads to Storage (news-images/<id>/…) and returns the object path, or null. */
  async function uploadFile(file: File): Promise<string | null> {
    setMsg(null);
    const sb = getBrowserSupabase();
    if (!sb) {
      setMsg({ ok: false, t: 'Supabase が未設定です。' });
      return null;
    }
    setUploading(true);
    try {
      const folder = d.id || d.slug || 'new';
      const r = await createImageUpload(folder, file.name, file.type, file.size);
      if (!r.ok) {
        setMsg({ ok: false, t: r.error });
        return null;
      }
      const { error } = await sb.storage.from('news-images').uploadToSignedUrl(r.path!, r.token!, file, { contentType: file.type });
      if (error) {
        setMsg({ ok: false, t: `アップロードできませんでした：${error.message}` });
        return null;
      }
      setMsg({ ok: true, t: '画像をアップロードしました。保存すると記事に反映されます。' });
      return r.path!;
    } finally {
      setUploading(false);
    }
  }
  async function upload(file: File) {
    const path = await uploadFile(file);
    if (path) set('image_path', path);
  }
  /** Reads an X post and returns its first photo (+ account / post URL). */
  async function fromX(postUrl: string) {
    setMsg(null);
    setFetchingX(true);
    try {
      const r = await xImageFromPost(postUrl);
      if (!r.ok) {
        setMsg({ ok: false, t: r.error });
        return null;
      }
      setMsg({ ok: true, t: `${r.account} の投稿から画像を取り込みました${r.images.length > 1 ? `(${r.images.length}枚のうち1枚目)` : ''}。保存すると反映されます。` });
      return r;
    } finally {
      setFetchingX(false);
    }
  }
  const setBlock = (i: number, img: Partial<BodyImage>) =>
    setD((x) => ({ ...x, body: x.body.map((p, j) => (j === i ? imageBlock({ ...(parseBlock(p) as BodyImage), ...img }) : p)) }));
  const addBlock = (p: string) => setD((x) => ({ ...x, body: [...x.body.filter((q, j) => !(j === x.body.length - 1 && !q.trim())), p] }));

  const img = imgUrl(d.image_path);
  return (
    <div className="ed">
      <div className="ed-head">
        <p className="ed-id">
          <span className={`adm-st adm-st--${d.status}`}>{STATUS_JP[d.status]}</span>
          <code>{idPreview}</code>
          {d.created_by === 'claude' ? <span className="mod-kind">Claude 下書き</span> : null}
        </p>
        {!isNew && live ? (
          <a className="link-arrow" href={`/news/${d.id}`} target="_blank" rel="noopener">
            公開ページを開く <span className="arrow" aria-hidden="true">→</span>
          </a>
        ) : null}
      </div>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>基本</legend>
        <label className="ed-l" htmlFor="ed-title">タイトル <small>(200文字まで)</small></label>
        <input id="ed-title" className="field" value={d.title} maxLength={200} onChange={(e) => set('title', e.target.value)} />
        {isNew ? (
          <>
            <label className="ed-l" htmlFor="ed-slug">URL 用の名前(スラッグ) <small>半角英小文字・数字・ハイフン。ID は「公開日-スラッグ」になり、あとから変えられません</small></label>
            <input id="ed-slug" className="field" value={d.slug} maxLength={80} placeholder="open-qualifiers-japan" onChange={(e) => set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))} />
          </>
        ) : null}
        <label className="ed-l" htmlFor="ed-summary">要約 <small>(一覧と記事の最初に出る1〜2文)</small></label>
        <textarea id="ed-summary" className="field" rows={3} value={d.summary} onChange={(e) => set('summary', e.target.value)} />
        <div className="ed-2">
          <div>
            <label className="ed-l" htmlFor="ed-cat">カテゴリ</label>
            <select id="ed-cat" className="field" value={d.category} onChange={(e) => set('category', e.target.value)}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="ed-l" htmlFor="ed-fact">確認状況</label>
            <select id="ed-fact" className="field" value={d.fact_status} onChange={(e) => set('fact_status', e.target.value as NewsDraft['fact_status'])}>
              {FACT_STATUSES.map((f) => <option key={f} value={f}>{FACT_JP[f]}</option>)}
            </select>
          </div>
        </div>
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>本文 <small>{d.body.filter((p) => parseBlock(p).type === 'text').length}段落{d.body.some((p) => parseBlock(p).type === 'image') ? `・写真${d.body.filter((p) => parseBlock(p).type === 'image').length}枚` : ''}</small></legend>
        <ol className="ed-paras">
          {d.body.map((p, i) => {
            const b = parseBlock(p);
            const btns = (
              <span className="ed-para-btns">
                <button type="button" className="ed-mini" onClick={() => set('body', move(d.body, i, -1))} disabled={i === 0} aria-label={`${i + 1}番目を上へ`}>↑</button>
                <button type="button" className="ed-mini" onClick={() => set('body', move(d.body, i, 1))} disabled={i === d.body.length - 1} aria-label={`${i + 1}番目を下へ`}>↓</button>
                <button type="button" className="ed-mini ed-mini--x" onClick={() => set('body', d.body.length > 1 ? d.body.filter((_, j) => j !== i) : [''])} aria-label={`${i + 1}番目を削除`}>×</button>
              </span>
            );
            if (b.type === 'text')
              return (
                <li key={i} className="ed-para">
                  <label className="sr-only" htmlFor={`ed-p${i}`}>段落 {i + 1}</label>
                  <span className="ed-n" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  <textarea id={`ed-p${i}`} className="field" rows={4} value={p} onChange={(e) => set('body', d.body.map((x, j) => (j === i ? e.target.value : x)))} />
                  {btns}
                </li>
              );
            const src = imgUrl(b.src);
            return (
              <li key={i} className="ed-para ed-para--img">
                <span className="ed-n" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <div className="ed-bimg">
                  <div className="ed-bimg-prev">{src ? <img src={src} alt="" referrerPolicy="no-referrer" /> : <span className="ed-img-none">写真</span>}</div>
                  <div className="ed-bimg-f">
                    <label className="ed-l" htmlFor={`ed-bx${i}`}>X の投稿から取り込む <small>投稿 URL を入れて「取り込む」</small></label>
                    <div className="ed-xrow">
                      <input id={`ed-bx${i}`} className="field field--sm" placeholder="https://x.com/…/status/…" defaultValue={/^https:\/\/(x|twitter)\.com\//.test(b.link) ? b.link : ''} />
                      <button
                        type="button"
                        className="btn btn--sm"
                        disabled={fetchingX || readOnly}
                        onClick={async () => {
                          const v = (document.getElementById(`ed-bx${i}`) as HTMLInputElement | null)?.value || '';
                          const r = await fromX(v);
                          if (r) setBlock(i, { src: r.src, link: r.post, credit: `画像：${r.account}`, alt: b.alt || r.alt });
                        }}
                      >
                        {fetchingX ? '読み込み中…' : '取り込む'}
                      </button>
                    </div>
                    <label className="ed-l" htmlFor={`ed-bf${i}`}>または写真をアップロード</label>
                    <input id={`ed-bf${i}`} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" disabled={uploading || readOnly} onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const path = await uploadFile(file);
                      if (path) setBlock(i, { src: path });
                    }} />
                    <label className="ed-l" htmlFor={`ed-bs${i}`}>画像のリンク <small>X の画像は https://pbs.twimg.com/… (アップロードした写真はフォルダ名/ファイル名)</small></label>
                    <input id={`ed-bs${i}`} className="field field--sm" value={b.src} onChange={(e) => setBlock(i, { src: e.target.value.trim() })} />
                    <div className="ed-2">
                      <div>
                        <label className="ed-l" htmlFor={`ed-bc${i}`}>クレジット <small>(例：画像：@valesports_jp)</small></label>
                        <input id={`ed-bc${i}`} className="field field--sm" value={b.credit} onChange={(e) => setBlock(i, { credit: e.target.value })} />
                      </div>
                      <div>
                        <label className="ed-l" htmlFor={`ed-bl${i}`}>写真の下のリンク <small>(X の投稿など)</small></label>
                        <input id={`ed-bl${i}`} className="field field--sm" inputMode="url" value={b.link} onChange={(e) => setBlock(i, { link: e.target.value.trim() })} />
                      </div>
                    </div>
                    <label className="ed-l" htmlFor={`ed-ba${i}`}>説明(画像が見えない人向け)</label>
                    <input id={`ed-ba${i}`} className="field field--sm" value={b.alt} onChange={(e) => setBlock(i, { alt: e.target.value })} />
                  </div>
                </div>
                {btns}
              </li>
            );
          })}
        </ol>
        <div className="ed-addrow">
          <button type="button" className="cmt-act" onClick={() => set('body', [...d.body, ''])}>＋ 段落を追加</button>
          <button type="button" className="cmt-act" onClick={() => addBlock(imageBlock({ src: '' }))}>＋ 写真を追加</button>
        </div>
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>地域・チーム</legend>
        <p className="ed-l">地域</p>
        <div className="ed-checks">
          {REGIONS.map((r) => (
            <label key={r} className="ed-check">
              <input type="checkbox" checked={d.regions.includes(r)} onChange={(e) => set('regions', e.target.checked ? [...d.regions, r] : d.regions.filter((x) => x !== r))} />
              {r}
            </label>
          ))}
        </div>
        <label className="ed-l" htmlFor="ed-teamq">チーム <small>{d.teams.length ? `${d.teams.length}チーム選択中` : '(関係するチームを選ぶ)'}</small></label>
        <input id="ed-teamq" className="field field--sm" placeholder="チーム名で絞り込み" value={teamQ} onChange={(e) => setTeamQ(e.target.value)} />
        <div className="ed-checks ed-checks--teams">
          {shownTeams.map((t) => (
            <label key={t.slug} className="ed-check">
              <input type="checkbox" checked={d.teams.includes(t.slug)} onChange={(e) => set('teams', e.target.checked ? [...d.teams, t.slug] : d.teams.filter((x) => x !== t.slug))} />
              {t.name}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>出典</legend>
        {d.sources.map((s, i) => (
          <div key={i} className="ed-src">
            <input className="field" placeholder="タイトル(例：VALORANT Esports)" value={s.title} aria-label={`出典${i + 1}のタイトル`} onChange={(e) => set('sources', d.sources.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
            <input className="field" placeholder="https://…" value={s.url} inputMode="url" aria-label={`出典${i + 1}の URL`} onChange={(e) => set('sources', d.sources.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
            <button type="button" className="ed-mini ed-mini--x" onClick={() => set('sources', d.sources.filter((_, j) => j !== i))} aria-label={`出典${i + 1}を削除`}>×</button>
          </div>
        ))}
        <button type="button" className="cmt-act" onClick={() => set('sources', [...d.sources, { title: '', url: '' }])}>＋ 出典を追加</button>

        <label className="ed-l" htmlFor="ed-x">公式の X 投稿 <small>1行に1つ。記事の下に2つまで埋め込みます</small></label>
        <textarea id="ed-x" className="field" rows={2} placeholder="https://x.com/VCTPacific/status/…" value={d.x_posts.join('\n')} onChange={(e) => set('x_posts', e.target.value.split('\n'))} />
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>画像</legend>
        <div className="ed-img">
          <div className="ed-img-prev slot slot--16x9">{img ? <img src={img} alt="" /> : <span className="ed-img-none">画像なし(カテゴリのデザインを表示)</span>}</div>
          <div>
            <label className="ed-l" htmlFor="ed-file">アップロード <small>JPEG / PNG / WebP、5MBまで</small></label>
            <input id="ed-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" disabled={uploading || readOnly} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            {uploading ? <p className="mod-meta">アップロード中…</p> : null}
            <label className="ed-l" htmlFor="ed-path">画像のパス <small>news-images バケット内</small></label>
            <input id="ed-path" className="field field--sm" value={d.image_path} onChange={(e) => set('image_path', e.target.value)} />
            <label className="ed-l" htmlFor="ed-credit">画像のクレジット <small>(例：写真：Riot Games)</small></label>
            <input id="ed-credit" className="field field--sm" value={d.image_credit} onChange={(e) => set('image_credit', e.target.value)} />
            {d.image_path ? <button type="button" className="cmt-act" onClick={() => set('image_path', '')}>画像を外す</button> : null}
          </div>
        </div>
        <details className="ed-xi" open={!d.image_path}>
          <summary>X の投稿の画像を使う(写真がないとき)</summary>
          <label className="ed-l" htmlFor="ed-xi-from">X の投稿から取り込む <small>投稿 URL を入れて「取り込む」を押すと、下の欄が自動で入ります</small></label>
          <div className="ed-xrow">
            <input id="ed-xi-from" className="field field--sm" placeholder="https://x.com/…/status/…" value={xPostForHero} onChange={(e) => setXPostForHero(e.target.value)} />
            <button
              type="button"
              className="btn btn--sm"
              disabled={fetchingX || readOnly || !xPostForHero.trim()}
              onClick={async () => {
                const r = await fromX(xPostForHero);
                if (r) set('x_image', { src: r.src, post: r.post, account: r.account, alt: d.x_image?.alt || r.alt });
              }}
            >
              {fetchingX ? '読み込み中…' : '取り込む'}
            </button>
          </div>
          {d.x_image?.src ? <div className="ed-bimg-prev ed-xi-prev"><img src={d.x_image.src} alt="" referrerPolicy="no-referrer" /></div> : null}
          {(['src', 'post', 'account', 'alt'] as const).map((k) => (
            <div key={k}>
              <label className="ed-l" htmlFor={`ed-xi-${k}`}>{{ src: '画像 URL(pbs.twimg.com)', post: '投稿 URL', account: 'アカウント(@…)', alt: '代替テキスト' }[k]}</label>
              <input
                id={`ed-xi-${k}`}
                className="field field--sm"
                value={d.x_image?.[k] || ''}
                onChange={(e) => set('x_image', { src: '', post: '', account: '', alt: '', ...(d.x_image || {}), [k]: e.target.value })}
              />
            </div>
          ))}
        </details>
      </fieldset>

      <fieldset className="ed-box" disabled={readOnly}>
        <legend>公開</legend>
        <label className="ed-l" htmlFor="ed-when">公開日時(日本時間) <small>空欄で「公開する」を押すと今すぐ公開。未来の日時なら予約になります</small></label>
        <input id="ed-when" type="datetime-local" className="field field--sm" value={d.published_at} onChange={(e) => set('published_at', e.target.value)} />
      </fieldset>

      {preview ? (
        <article className="ed-preview" aria-label="プレビュー">
          <p className="kicker">Preview</p>
          <div className="news-meta">
            <span className="news-date">{(d.published_at || '').slice(0, 10).replace(/-/g, '.') || '未定'}</span>
            <span className="news-cat">{d.category}</span>
          </div>
          <h2 className="ed-preview-t">{d.title || '(タイトル未入力)'}</h2>
          {img ? <div className="slot slot--16x9 news-media"><img src={img} alt="" /></div> : null}
          {d.summary ? <p className="lead">{d.summary}</p> : null}
          <div className="prose" style={{ marginTop: 24 }}>
            {d.body.filter((p) => p.trim()).map((p, i) => {
              const b = parseBlock(p);
              if (b.type === 'text') return <p key={i}>{p}</p>;
              const src = imgUrl(b.src);
              return src ? (
                <figure key={i} className="news-fig">
                  <img src={src} alt={b.alt} referrerPolicy="no-referrer" />
                  {b.credit ? <figcaption><span>{b.credit}</span></figcaption> : null}
                </figure>
              ) : null;
            })}
          </div>
          {d.sources.some((s) => s.url) ? (
            <ol className="ed-preview-src">
              {d.sources.filter((s) => s.url).map((s, i) => <li key={i}>{s.title || s.url}</li>)}
            </ol>
          ) : null}
        </article>
      ) : null}

      <div className="ed-actions">
        {msg ? <p className={msg.ok ? 'form-ok' : 'cmt-err'} role="status">{msg.t}</p> : null}
        <div className="ed-actions-row">
          <button type="button" className="cmt-act" aria-pressed={preview} onClick={() => setPreview((p) => !p)}>
            {preview ? 'プレビューを閉じる' : 'プレビュー'}
          </button>
          <span className="ed-spacer" />
          {!isNew && !readOnly ? (
            <button
              type="button"
              className="cmt-act cmt-act--danger"
              disabled={pending}
              onClick={() => {
                if (!window.confirm(`「${d.title}」を削除しますか？(元に戻せません。コメントやいいねも消えます)`)) return;
                start(async () => {
                  const r = await deleteNews(d.id);
                  if (!r.ok) return setMsg({ ok: false, t: r.error });
                  router.push('/admin');
                });
              }}
            >
              削除
            </button>
          ) : null}
          {live && !isNew ? (
            <button type="button" className="btn btn--sm" disabled={pending || readOnly} onClick={() => run('unpublish')}>非公開に戻す</button>
          ) : null}
          <button type="button" className="btn btn--sm" disabled={pending || readOnly} onClick={() => run('save')}>
            {live ? '保存' : '下書き保存'}
          </button>
          <button type="button" className="btn btn--sm btn--solid" disabled={pending || readOnly} onClick={() => run('publish')}>
            {pending ? '処理中…' : future ? '予約する' : live ? '保存して公開' : '公開する'}
          </button>
        </div>
      </div>
    </div>
  );
}
