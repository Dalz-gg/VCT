// News article (newsPage)
/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteShell } from '@/components/layout/SiteShell';
import { newsMedia, XEmbed } from '@/components/ui/cards';
import { Go, Status } from '@/components/ui/primitives';
import { SecHead, Section } from '@/components/ui/sections';
import { XWidgets } from '@/components/ui/XWidgets';
import { NewsEngagement } from '@/components/slots/NewsEngagement';
import { getNews, getNewsItem, getSiteData, type SiteData } from '@/lib/data';
import { hasTeamPage, teamName, xImage, xPosts } from '@/lib/derive';
import { PageCtx } from '@/lib/page';
import { assetSrc, dotDate, safeUrl, SITE, str, sv } from '@/lib/site';
import type { NewsItem } from '@/lib/types';
import { isXImage, parseBlock, validImageSrc } from '@/lib/news-body';
import { storagePublicUrl } from '@/lib/supabase/env';
import { ShareButton } from '@/components/ui/ShareButton';

// Articles published from /admin after the build are rendered on first request (then cached like the rest).
export const dynamicParams = true;
// News comes from Supabase when configured: regenerate at most every 5 minutes (+ revalidatePath from /admin).
export const revalidate = 300;

export async function generateStaticParams() {
  return (await getNews()).map((n) => ({ id: n.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [site, n] = await Promise.all([getSiteData(), getNewsItem((await params).id)]);
  if (!n) return {};
  const title = `${n.title}｜ニュース`;
  const description = n.summary || n.title;
  const img = shareImage(site, n);
  if (!img) return { title, description }; // share image: the generated card (opengraph-image.tsx)
  // The article's own picture as the share image (same order as the card: operator photo > X post image).
  // An X image is linked straight from pbs.twimg.com, never re-hosted. Setting images here replaces the
  // generated card, and openGraph / twitter replace the layout's objects, so the shared fields are repeated.
  const full = `${title}｜${SITE}`;
  const images = [{ url: img.url, alt: img.alt }];
  return {
    title,
    description,
    openGraph: { title: full, description, siteName: SITE, locale: 'ja_JP', type: 'website', images },
    twitter: { card: 'summary_large_image', title: full, description, images },
  };
}

function shareImage(site: SiteData, n: NewsItem): { url: string; alt: string } | null {
  const alt = n.image_alt || `ニュース「${n.title}」の画像`;
  const own = assetSrc(n.image) || safeUrl(n.image_url);
  if (own) return { url: own, alt };
  const xi = xImage(site, n);
  return xi ? { url: xi.src, alt: xi.alt } : null;
}

export default async function NewsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [site, n] = await Promise.all([getSiteData(), getNewsItem(id)]);
  if (!n) notFound();
  const ctx = new PageCtx(`/news/${n.id}`, site);
  ctx.src(n.sources);
  if (n.status) ctx.checks.push({ label: 'このニュース', status: n.status });
  const idx = site.news.findIndex((x) => x.id === n.id);
  const newer = site.news[idx - 1];
  const older = site.news[idx + 1];
  const pager = (x: NewsItem | undefined, label: string) =>
    x ? (
      <Link className="card pager-card" href={`/news/${x.id}`}>
        <span className="label">{label}</span>
        <span className="t">{x.title}</span>
        <Go />
      </Link>
    ) : (
      <span />
    );
  const tags = n.teams.map((slug) =>
    hasTeamPage(site, slug) ? (
      <Link key={slug} className="tag" href={`/teams/${slug}`}>{teamName(site, slug)}</Link>
    ) : (
      <span key={slug} className="tag">{teamName(site, slug)}</span>
    ),
  );
  const head = (
    <section className="hero hero--plain">
      <div className="wrap wrap--narrow hero-inner">
        <div className="news-meta ld" style={sv({ '--i': 1, marginTop: '20px' })}>
          <time className="news-date" dateTime={n.date}>{dotDate(n.date)}</time>
          <span className="news-cat">{n.category}</span>
          <Status s={n.status} />
          <ShareButton cls="share--end" />
        </div>
        <h1 className="ld" style={sv({ '--i': 2, marginTop: '16px', fontSize: 'clamp(26px,4.4vw,40px)', lineHeight: '1.45' })}>{n.title}</h1>
        {tags.length ? <div className="tags ld" style={sv({ '--i': 3, marginTop: '20px' })}>{tags}</div> : null}
      </div>
    </section>
  );

  // hero image: operator photo > X post image (credited) > design
  const xi = assetSrc(n.image) || safeUrl(n.image_url) ? null : xImage(site, n);
  const media = newsMedia(ctx, n, { eager: true, alt: xi ? xi.alt : str(n.image_alt) || n.title });
  const heroFig = (
    <figure className="news-hero">
      {media}
      {xi ? (
        <figcaption className="x-credit">
          画像：<a href={xi.post} rel="noopener">{xi.account} / X</a>
        </figcaption>
      ) : null}
    </figure>
  );

  const posts = xPosts(site, n);
  const pagerHtml = (
    <>
      <nav className="pager" aria-label="前後のニュース">
        {pager(newer, 'Newer')}
        {pager(older, 'Older')}
      </nav>
      <p style={{ marginTop: 32 }}>
        <Link className="link-arrow" href="/news">← ニュース一覧</Link>
      </p>
    </>
  );
  const narrow = { padding: 0, margin: '0 auto' };
  return (
    <SiteShell ctx={ctx} current="news" solidHead parent="/news" leaf={n.title}>
      {head}
      <Section id="article" tone="cream">
        <div className="wrap--narrow" style={narrow}>
          {heroFig}
          {n.summary ? <p className="lead">{n.summary}</p> : null}
          {n.body.length ? (
            <div className="prose" style={{ marginTop: 28 }}>
              {n.body.map((p, i) => {
                const b = parseBlock(p);
                if (b.type === 'text') return <p key={i}>{p}</p>;
                const src = isXImage(b.src) ? b.src : storagePublicUrl(b.src);
                if (!src || !validImageSrc(b.src)) return null;
                return (
                  <figure key={i} className="news-fig">
                    <img src={src} alt={b.alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                    {b.credit || b.link ? (
                      <figcaption>
                        {b.credit ? <span>{b.credit}</span> : null}
                        {b.link ? (
                          <a href={b.link} target="_blank" rel="noopener">
                            {/^https:\/\/(x|twitter)\.com\//.test(b.link) ? 'X の投稿' : '出典'} <span aria-hidden="true">↗</span>
                          </a>
                        ) : null}
                      </figcaption>
                    ) : null}
                  </figure>
                );
              })}
            </div>
          ) : null}
          <NewsEngagement newsId={n.id} />
          {posts.length ? null : pagerHtml}
        </div>
      </Section>
      {posts.length ? (
        <Section id="posts" tone="dark" head={<SecHead id="posts" kicker="Official Posts" en="On X" jp="公式の投稿" center />}>
          <XWidgets>
            {posts.map((p) => (
              <XEmbed key={p.id} p={p} />
            ))}
          </XWidgets>
          <div className="wrap--narrow" style={narrow}>
            {pagerHtml}
          </div>
        </Section>
      ) : null}
    </SiteShell>
  );
}
