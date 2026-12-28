// Cards. Functions that register credits take the page ctx and are called while the body is built.
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { creditFor, playerPhoto, teamLogoFile, teamName, xImage, type XPost } from '@/lib/derive';
import type { PageCtx } from '@/lib/page';
import { arr, assetPath, assetSrc, dotDate, hexColor, jpDate, safeUrl, shortOf, sv, teamVars } from '@/lib/site';
import type { NewsItem, Player, Team, TeamLike } from '@/lib/types';
import { Go, Silhouette, Status } from './primitives';
import { XMedia } from './XMedia';
import { NewsCounts } from '@/components/news/NewsCounts';

export function TeamLogo({ t }: { t: TeamLike }) {
  const logo =
    assetPath(t.images?.logo) || assetPath(`assets/img/teams/${t.slug}/logo.png`) || assetPath(`assets/img/teams/${t.slug}/logo.svg`);
  return logo ? (
    <div className="slot slot-team-logo">
      <img src={assetSrc(logo)!} alt={`${t.name} のロゴ`} loading="lazy" />
    </div>
  ) : (
    <div className="slot slot-team-logo" aria-hidden="true">
      <span className="slot-text">{shortOf(t)}</span>
    </div>
  );
}

/** Team card: logo slot + name + one line. A link card only when href is given. */
export function TeamCard({ t, href = null, sub = '', d = 0, filterKey = '' }: {
  t: TeamLike; href?: string | null; sub?: string; d?: number; filterKey?: string;
}) {
  const inner = (
    <>
      <TeamLogo t={t} />
      <div className="team-body">
        <div>
          <h3 className="team-name">{t.name}</h3>
          {sub ? <span className="team-sub">{sub}</span> : null}
        </div>
        {href ? <Go /> : null}
      </div>
    </>
  );
  const style = sv({ ...teamVars(t.team_color), '--d': d });
  const fk = filterKey ? { 'data-filter-key': filterKey } : {};
  return href ? (
    <Link className="card team-card rv" href={href} style={style} {...fk}>
      {inner}
    </Link>
  ) : (
    <div className="card team-card rv" style={style} {...fk}>
      {inner}
    </div>
  );
}

/** Player card: 3:4 photo slot + IGN + role. p = null → TBA slot. */
export function playerCard(ctx: PageCtx, t: Team, p: Player | null, d = 0, key?: number) {
  if (!p) {
    return (
      <div key={key} className="card player-card is-tba rv" style={sv({ '--d': d })}>
        <div className="slot slot-photo">
          <Silhouette />
          <span className="slot-tag">TBA</span>
        </div>
        <span className="player-ign">TBA</span>
        <span className="player-role">未発表</span>
      </div>
    );
  }
  const ph = playerPhoto(t, p);
  const c = ph ? creditFor(t, ph) : null;
  if (c) ctx.credit({ ...c, title: c.title || `${p.ign}選手の写真` });
  return (
    <div key={key} className="card player-card rv" style={sv({ '--d': d })}>
      <div className="slot slot-photo">{ph ? <img src={assetSrc(ph)!} alt={`${p.ign}選手`} loading="lazy" /> : <Silhouette />}</div>
      <span className="player-ign">{p.ign}</span>
      {p.role ? <span className="player-role">{p.role}</span> : null}
    </div>
  );
}

// ---------------------------------------------------------------- news
const CAT_ART: Record<string, { en: string; k: string }> = {
  公式発表: { en: 'Official', k: 'official' },
  '移籍・ロスター': { en: 'Roster', k: 'roster' },
  '大会・日程': { en: 'Schedule', k: 'schedule' },
  結果: { en: 'Results', k: 'results' },
  日本: { en: 'Japan', k: 'japan' },
  その他: { en: 'News', k: 'other' },
};

/** Design shown when there is no image (or the X image fails): team logos on team colours, or a category pattern. */
export function newsArt(ctx: PageCtx, n: NewsItem) {
  const site = ctx.site;
  const list = n.teams.slice(0, 3).map((slug) => {
    const t: TeamLike = site.bySlug.get(slug) || {
      slug,
      name: teamName(site, slug),
      team_color: arr<{ slug: string; team_color?: string }>(site.partners?.teams).find((x) => x.slug === slug)?.team_color,
    };
    return { t, logo: teamLogoFile(site, slug), color: hexColor(t.team_color || '#394656') };
  });
  if (list.length && n.teams.length <= 3) {
    const c1 = list[0].color;
    const c2 = list[1]?.color || '#0F1923';
    return (
      <div className="news-art news-art--team" style={sv({ '--c1': c1, '--c2': c2 })} aria-hidden="true">
        {list.map(({ t, logo }) =>
          logo ? (
            <span key={t.slug} className="na-logo">
              <img src={assetSrc(logo)!} alt="" loading="lazy" />
            </span>
          ) : (
            <span key={t.slug} className="na-logo na-logo--text">{shortOf(t)}</span>
          ),
        )}
      </div>
    );
  }
  const c = CAT_ART[n.category] || CAT_ART['その他'];
  return (
    <div className={`news-art news-art--${c.k}`} aria-hidden="true">
      <span className="na-en">{c.en}</span>
      {n.teams.length > 3 ? <span className="na-count">{n.teams.length} Teams</span> : null}
    </div>
  );
}

/** 16:9 news image: operator photo > X post image (with credit) > design. */
export function newsMedia(ctx: PageCtx, n: NewsItem, { eager = false, cls = '', alt = '' } = {}) {
  const local = assetSrc(n.image) || safeUrl(n.image_url);
  if (local) {
    if (n.image_credit)
      ctx.credit(
        typeof n.image_credit === 'string'
          ? n.image_credit
          : { ...n.image_credit, file: n.image_credit.file || n.image || n.image_url, title: n.image_credit.title || `ニュース「${n.title}」の画像` },
      );
    return (
      <div className={`slot slot--16x9 news-media${cls}`}>
        {newsArt(ctx, n)}
        <img src={local} alt={alt} loading={eager ? undefined : 'lazy'} />
      </div>
    );
  }
  const xi = xImage(ctx.site, n);
  if (xi) {
    ctx.credit({ x: true, file: xi.src, source_url: xi.post, author: xi.account, title: `ニュース「${n.title}」の画像` });
    return (
      <XMedia className={`slot slot--16x9 news-media has-x${cls}`} src={xi.src} alt={alt} eager={eager} account={xi.account}>
        {newsArt(ctx, n)}
      </XMedia>
    );
  }
  return <div className={`slot slot--16x9 news-media${cls}`}>{newsArt(ctx, n)}</div>;
}

/** News card: image (16:9) + date・category (・報道/未定) + title + READ */
export function newsCard(ctx: PageCtx, n: NewsItem, { d = 0, filter = false, featured = false, rv = true } = {}) {
  return (
    <Link
      key={n.id}
      className={`card news-card${featured ? ' news-card--featured' : ''}${rv ? ' rv' : ''}`}
      href={`/news/${n.id}`}
      style={sv({ '--d': d })}
      {...(filter ? { 'data-filter-key': n.category } : {})}
    >
      {newsMedia(ctx, n, { eager: featured })}
      <div className="news-body">
        <div className="news-meta">
          <time className="news-date" dateTime={n.date}>{dotDate(n.date)}</time>
          <span className="news-cat">{n.category}</span>
          <Status s={n.status} />
        </div>
        <h3 className="news-title">{n.title}</h3>
        {featured && n.summary ? <p className="news-sum">{n.summary}</p> : null}
        <span className="news-read">
          <span>READ</span>
          <NewsCounts id={n.id} />
          <Go />
        </span>
      </div>
    </Link>
  );
}

/** Official X embed. Without JS (or if widgets.js fails) it stays a readable quote. */
export function XEmbed({ p }: { p: XPost }) {
  const who = p.name ? `${p.name} (${p.account})` : p.account;
  return (
    <div className="x-embed">
      <blockquote className="twitter-tweet" data-theme="dark" data-lang="ja" data-dnt="true">
        {p.text ? <p>{p.text}</p> : <p>{p.account} の投稿</p>}
        <span className="x-by">— {who}</span>{' '}
        <a href={p.url} rel="noopener">
          {p.date ? jpDate(p.date) : 'X で見る'}
        </a>
      </blockquote>
    </div>
  );
}
