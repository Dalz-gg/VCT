// Shared page frame = layout() in scripts/build.mjs: skip link, header (logo slot, location, sub-nav,
// site-map menu), main, sources / credits drawers, mobile tab bar, footer with the disclaimer.
// Each page builds its body first (registering sources/credits on ctx) and then renders <SiteShell>.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { HEAD_LINKS, MENU, navState, TAB_OF, TABS, type NavState, type SectionKey } from '@/lib/nav';
import type { CreditEntry, PageCtx } from '@/lib/page';
import { assetPath, COMMUNITY, DISCLAIMER, pad2, safeUrl, SITE, SITE_JP, STATUS_LONG, TAGLINE, teamColors } from '@/lib/site';
import { LiveDot } from '../live/LiveDot';
import { AccountSlot } from '../slots/AccountSlot';
import { IconDiscord, IconYouTube } from '../ui/icons';
import { Chevron } from '../ui/primitives';
import { Enhancer } from './Enhancer';

/** Site logo: public/assets/img/site/logo.(svg|png|webp) if present, otherwise the text logo. */
function LogoSlot() {
  const logo = ['svg', 'png', 'webp'].map((x) => `assets/img/site/logo.${x}`).find((f) => assetPath(f));
  return (
    <Link className="slot-logo" href="/" aria-label={`${SITE} ホームへ`}>
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/${logo}`} alt={SITE} />
      ) : (
        <>
          <span className="logo-mark" aria-hidden="true" />
          <span className="logo-text">
            VCT <b>FAN</b>
          </span>
        </>
      )}
    </Link>
  );
}

/** Header location「大会システム › 1年の流れ」(mobile: page name only) */
function HeadLoc({ nav }: { nav: NavState }) {
  if (!nav.g || nav.g.key === 'home') return null;
  const page = nav.leaf || (nav.chapters ? nav.chapters[0][1] : nav.item ? nav.item[1] : '');
  if (!page) return null;
  return (
    <p className="head-loc" aria-label="現在地">
      <span className="head-loc-sec">{nav.g.jp}</span>
      <span className="head-loc-sep" aria-hidden="true">›</span>
      <span className="head-loc-page" {...(nav.chapters ? { 'data-chapter-label': '' } : {})}>{page}</span>
    </p>
  );
}

/** 「02 / 05」 + thin progress bar */
function Progress({ nav }: { nav: NavState }) {
  if (nav.chapters) {
    const n = nav.chapters.length;
    return (
      <div className="prog prog--chapters" data-chapter-prog="" aria-live="off">
        <span className="prog-num">
          <span className="sr-only">{n}章中</span>
          <b data-chapter-num="">01</b>
          <span className="prog-of"> / {pad2(n)}</span>
          <span className="sr-only">章目</span>
        </span>
        <span className="prog-bar" aria-hidden="true">
          {nav.chapters.map((c, i) => (
            <i key={c[0]} className={i === 0 ? 'on' : undefined} />
          ))}
        </span>
      </div>
    );
  }
  if (!nav.g?.series || nav.idx < 0) return null;
  const n = nav.g.items.length;
  return (
    <div className="prog" role="img" aria-label={`${nav.g.jp} ${n}ページ中${nav.idx + 1}ページ目`}>
      <span className="prog-num">
        <b>{pad2(nav.idx + 1)}</b>
        <span className="prog-of"> / {pad2(n)}</span>
      </span>
      <span className="prog-bar" aria-hidden="true">
        {nav.g.items.map((it, i) => (
          <i key={it[0]} className={i <= nav.idx ? 'on' : undefined} />
        ))}
      </span>
    </div>
  );
}

/** Section sub-nav under the header (fixed together with it). */
function Subnav({ nav }: { nav: NavState }) {
  if (!nav.g || nav.g.key === 'home') return null;
  if (nav.chapters) {
    return (
      <nav className="subnav subnav--chapters" aria-label={`${nav.g.jp}の章(このページ内)`}>
        <div className="wrap subnav-bar">
          <span className="subnav-sec en" aria-hidden="true">{nav.g.en}</span>
          <ul className="subnav-list">
            {nav.chapters.map(([id, label], i) => (
              <li key={id}>
                <a href={`#${id}`} data-chapter-link="" className={i === 0 ? 'is-cur' : undefined} aria-current={i === 0 ? 'true' : undefined}>
                  <span className="subnav-n" aria-hidden="true">{pad2(i + 1)}</span>
                  <span className="subnav-l">{label}</span>
                </a>
              </li>
            ))}
          </ul>
          <Progress nav={nav} />
        </div>
      </nav>
    );
  }
  const g = nav.g;
  return (
    <nav className="subnav" aria-label={`${g.jp}のページ`}>
      <div className="wrap subnav-bar">
        <span className="subnav-sec en" aria-hidden="true">{g.en}</span>
        <ul className="subnav-list">
          {g.items.map(([h, , short], i) => {
            const on = h === nav.here;
            return (
              <li key={h}>
                <Link href={h} className={on ? 'is-cur' : undefined} aria-current={on && !nav.leaf ? 'page' : undefined}>
                  {g.series ? <span className="subnav-n" aria-hidden="true">{pad2(i + 1)}</span> : null}
                  {short}
                </Link>
              </li>
            );
          })}
          {nav.leaf ? (
            <li className="subnav-leaf">
              <span className="subnav-sep" aria-hidden="true">›</span>
              <span aria-current="page">{nav.leaf}</span>
            </li>
          ) : null}
        </ul>
        <Progress nav={nav} />
      </div>
    </nav>
  );
}

const TAB_ICONS: Record<SectionKey, ReactNode> = {
  home: <path d="M3.5 10.5 12 4l8.5 6.5V20h-5.5v-6h-6v6H3.5z" />,
  format: (
    <>
      <path d="M8 4h8v5.5a4 4 0 0 1-8 0z" />
      <path d="M8 6H4.5c0 2.6 1.6 4.3 3.8 4.5M16 6h3.5c0 2.6-1.6 4.3-3.8 4.5" />
      <path d="M12 13.5V17M8 20.5h8M9.5 17h5v3.5h-5z" />
    </>
  ),
  live: (
    <>
      <rect x="3" y="6" width="18" height="12.5" rx="1.5" />
      <path d="M10.2 9.6v5.3l4.6-2.65z" />
      <path d="M8.5 21h7" />
    </>
  ),
  teams: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3 20c.4-3.4 2.9-5.6 6-5.6s5.6 2.2 6 5.6" />
      <path d="M15.2 5.6a3 3 0 0 1 0 5.8M17.4 14.6c1.9.8 3.2 2.8 3.5 5.4" />
    </>
  ),
  japan: (
    <>
      <rect x="3" y="5" width="18" height="14" />
      <circle cx="12" cy="12" r="3.3" />
    </>
  ),
  community: (
    <>
      <path d="M3.5 20.5h17" />
      <path d="M9 20.5V9h6v11.5M4.5 20.5V13.5H9M15 20.5v-9h4.5v9" />
    </>
  ),
  news: (
    <>
      <path d="M4 5h12.5v15H6.5A2.5 2.5 0 0 1 4 17.5z" />
      <path d="M16.5 9H20v8.5a2.5 2.5 0 0 1-2.5 2.5" />
      <path d="M7.5 9h5.5M7.5 12.5h5.5M7.5 16h3.5" />
    </>
  ),
};

/** Mobile bottom tab bar (floating frosted pill, < 768px; hides while scrolling down). */
function Tabbar({ current }: { current: SectionKey }) {
  const on = TAB_OF[current] || current;
  return (
    <nav className="tabbar" aria-label="セクション">
      {TABS.map(([k, h, l]) => (
        <Link key={k} className="tabbar-item" href={h} aria-current={k === on ? 'true' : undefined}>
          {k === 'live' ? <LiveDot /> : null}
          <svg viewBox="0 0 24 24" width={24} height={24} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {TAB_ICONS[k]}
          </svg>
          <span>{l}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Menu = site map (all pages + one line each, YOU ARE HERE on the current one). */
function Menu({ nav }: { nav: NavState }) {
  const HERE = <span className="here-tag">You are here</span>;
  return (
    <details className="menu">
      <summary className="menu-btn" aria-label="メニュー(サイトマップ)">
        <span className="menu-open">MENU</span>
        <span className="menu-close">CLOSE</span>
        <span className="menu-ic" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </summary>
      <nav className="menu-panel" aria-label="サイトマップ">
        <div className="wrap">
          <p className="menu-title">
            <span className="en">Site Map</span>
            <span className="jp">サイトのページ一覧</span>
          </p>
          <div className="menu-groups">
            {MENU.map((g, i) => {
              const curSec = nav.g && nav.g.key === g.key;
              return (
                <div key={g.key} className={`menu-group menu-group--${g.key}${curSec ? ' is-cur-sec' : ''}`} style={{ ['--i' as string]: i }}>
                  <p className="menu-head">
                    <span className="en">{g.en}</span>
                    <span className="jp">{g.jp}</span>
                    {g.chapters && g.items.length === 1 ? (
                      <span className="menu-count">1 page · {g.chapters.length} chapters</span>
                    ) : g.items.length > 1 ? (
                      <span className="menu-count">{g.items.length} pages</span>
                    ) : null}
                  </p>
                  <ul className="map-items">
                    {g.items.map(([h, label, , d], j) => {
                      const isHere = h === nav.here;
                      const exact = isHere && !nav.leaf;
                      return [
                        <li key={h} className={`map-item${exact ? ' is-here' : ''}${isHere && nav.leaf ? ' is-parent' : ''}`}>
                          <Link className="map-link" href={h} aria-current={exact ? 'page' : undefined}>
                            {g.series ? (
                              <span className="map-n" aria-hidden="true">{pad2(j + 1)}</span>
                            ) : (
                              <span className="map-n map-n--dot" aria-hidden="true" />
                            )}
                            <span className="map-t">
                              <span className="map-name">{label}</span>
                              {exact ? HERE : null}
                            </span>
                            <span className="map-d">{d}</span>
                          </Link>
                        </li>,
                        isHere && nav.leaf ? (
                          <li key={`${h}-leaf`} className="map-item map-item--leaf is-here">
                            <span className="map-link">
                              <span className="map-n" aria-hidden="true">›</span>
                              <span className="map-t">
                                <span className="map-name" aria-current="page">{nav.leaf}</span>
                                {HERE}
                              </span>
                            </span>
                          </li>
                        ) : null,
                        g.chapters && h === g.href ? (
                          <li key={`${h}-ch`} className="map-item map-item--chapters">
                            <ol className="map-chapters" aria-label={`${g.jp}の章`}>
                              {g.chapters.map(([id, l], k) => (
                                <li key={id}>
                                  <Link className="map-ch" href={`${h}#${id}`}>
                                    <span className="map-n" aria-hidden="true">{pad2(k + 1)}</span>
                                    {l}
                                  </Link>
                                </li>
                              ))}
                            </ol>
                          </li>
                        ) : null,
                      ];
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
          <p className="menu-foot">{SITE_JP} — {TAGLINE}</p>
        </div>
      </nav>
    </details>
  );
}

function creditLine(c: CreditEntry): ReactNode {
  if (typeof c === 'string') return c;
  if ('x' in c && c.x) {
    const u = safeUrl(c.source_url);
    return (
      <>
        {c.title || 'X の投稿の画像'} — {u ? <a href={u} rel="noopener">画像：{c.author} / X</a> : `画像：${c.author} / X`}(投稿の画像を X から直接表示しています)
      </>
    );
  }
  const title = c.title || (c.file ? c.file.split('/').pop() : '画像');
  const src = safeUrl(c.source_url);
  const t = src ? <a href={src} rel="noopener">{title}</a> : title;
  const owner = c.provided_by_owner === true || (c.license || '').trim() === '運営提供';
  const kind = c.kind === 'graphic' ? '画像' : '写真';
  if (owner) return <>{t} — {(c.author || '').trim() ? `${kind}：${(c.author || '').trim()}(運営提供)` : `${kind}：運営提供`}</>;
  const lic = safeUrl(c.license_url);
  const l = lic ? <a href={lic} rel="noopener license">{c.license || 'ライセンス'}</a> : c.license || '';
  return (
    <>
      {t} — {c.author || '作者不明'} / {l}
      {c.modified ? `(${c.modified})` : ''}
    </>
  );
}

function SourcesDrawer({ ctx }: { ctx: PageCtx }) {
  const checks = ctx.checks.filter((c) => c.status && c.status !== 'confirmed');
  const grouped = new Map<string, { label: string; status: string; n: number }>();
  for (const c of checks) {
    const k = `${c.label}\u0000${c.status}`;
    const g = grouped.get(k);
    if (g) g.n++;
    else grouped.set(k, { label: c.label, status: String(c.status), n: 1 });
  }
  return (
    <>
      <p>
        本文で何も印がない情報は、公式またはチームの発表で確認したものです。<span className="status status--rep">報道</span> はメディアの報道ベース、
        <span className="status status--tbd">未定</span> は未確定・未確認の情報です。{ctx.asOf ? `情報は ${ctx.asOf} 時点のものです。` : ''}
      </p>
      {grouped.size ? (
        <>
          <h3>確認状況</h3>
          <ul>
            {[...grouped.values()].map((g, i) => (
              <li key={i}>
                {g.label}
                {g.n > 1 ? `(${g.n}件)` : ''}：{STATUS_LONG[g.status] || g.status}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {ctx.openQ.length ? (
        <>
          <h3>確認できていない点</h3>
          <ul>
            {ctx.openQ.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </>
      ) : null}
      <h3>出典</h3>
      {ctx.sources.length ? (
        <ol>
          {ctx.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} rel="noopener">
                {s.title || s.url}
              </a>
            </li>
          ))}
        </ol>
      ) : (
        <p>このページに個別の出典はありません。</p>
      )}
    </>
  );
}

function CreditsDrawer({ ctx }: { ctx: PageCtx }) {
  return ctx.credits.length ? (
    <ul>
      {ctx.credits.map((c, i) => (
        <li key={i}>{creditLine(c)}</li>
      ))}
    </ul>
  ) : (
    <p>このページでは写真を使用していません。ロゴ・選手写真の枠は、運営者が用意した画像に順次差し替えます。</p>
  );
}

export function SiteShell({ ctx, current, parent = null, leaf = '', solidHead = false, teamColor, drawers = true, children }: {
  ctx: PageCtx;
  current: SectionKey;
  /** list page of a detail page (e.g. "/news" for an article) */
  parent?: string | null;
  /** detail page name shown after the sub-nav (team / article) */
  leaf?: string;
  solidHead?: boolean;
  /** team pages: sets --tc / --tca on <body> */
  teamColor?: string;
  /** false: no 出典 / クレジット drawers (account, admin and legal pages) */
  drawers?: boolean;
  children: ReactNode;
}) {
  const nav = navState(ctx.path, current, parent, leaf);
  const tc = teamColor !== undefined ? teamColors(teamColor) : null;
  // One root element: Next.js scrolls the new page into view by calling scrollIntoView on each
  // top-level node of the page; with several siblings (footer, tab bar, …) it ended at the bottom.
  return (
    <div className="shell">
      {tc ? <style>{`body{--tc:${tc.tc};--tca:${tc.tca}}`}</style> : null}
      <a className="skip" href="#main">本文へスキップ</a>
      <header className={`site-head${solidHead ? ' site-head--solid' : ''}`}>
        <div className="wrap head-bar">
          <LogoSlot />
          <HeadLoc nav={nav} />
          <nav className="head-links" aria-label="主なページ">
            {HEAD_LINKS.map(([h, l, k]) => (
              <Link key={h} href={h} aria-current={current === k ? 'true' : undefined}>
                {l}
                {k === 'live' ? <LiveDot /> : null}
              </Link>
            ))}
          </nav>
          <AccountSlot />
          <Menu nav={nav} />
        </div>
        <Subnav nav={nav} />
      </header>

      <main id="main">{children}</main>

      {drawers ? (
      <aside className="drawers" aria-label="出典と画像クレジット">
        <div className="wrap">
          <details className="drawer">
            <summary>
              <span>
                <span className="en">SOURCES</span>出典・確認状況
              </span>
              <Chevron />
            </summary>
            <div className="drawer-body">
              <SourcesDrawer ctx={ctx} />
            </div>
          </details>
          <details className="drawer">
            <summary>
              <span>
                <span className="en">CREDITS</span>画像クレジット
              </span>
              <Chevron />
            </summary>
            <div className="drawer-body">
              <CreditsDrawer ctx={ctx} />
            </div>
          </details>
        </div>
      </aside>
      ) : null}

      <Tabbar current={current} />

      <footer className="site-foot">
        <div className="wrap">
          <div className="foot-top">
            <div>
              <LogoSlot />
              <p className="foot-tag">{TAGLINE}</p>
              <div className="foot-soc">
                <a href={COMMUNITY.discord} target="_blank" rel="noopener" aria-label="Discord サーバーに参加" title="Discord">
                  <IconDiscord size={20} />
                </a>
                <a href={COMMUNITY.youtube} target="_blank" rel="noopener" aria-label="YouTube チャンネル" title="YouTube">
                  <IconYouTube size={20} />
                </a>
              </div>
            </div>
            <nav className="foot-nav" aria-label="フッターメニュー">
              {MENU.map((g) => (
                <Link key={g.key} href={g.href}>
                  {g.jp}
                </Link>
              ))}
            </nav>
          </div>
          <nav className="foot-legal" aria-label="サイトについて">
            <Link href="/terms">利用規約・コメントのルール</Link>
            <Link href="/privacy">プライバシーポリシー</Link>
          </nav>
          <p className="disclaimer">{DISCLAIMER}</p>
        </div>
      </footer>
      <Enhancer />
    </div>
  );
}
