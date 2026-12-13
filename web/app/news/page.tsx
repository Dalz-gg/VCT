// News list (newsIndexPage) — category filter chips
import type { Metadata } from 'next';
import { SiteShell } from '@/components/layout/SiteShell';
import { RecruitAlert } from '@/components/recruit/RecruitAlert';
import { newsCard } from '@/components/ui/cards';
import { SoonPanel } from '@/components/ui/primitives';
import { Hero, Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { PageCtx } from '@/lib/page';
import { NEWS_CATS } from '@/lib/types';

// News comes from Supabase when configured: regenerate at most every 5 minutes (+ revalidatePath from /admin).
export const revalidate = 300;

export const metadata: Metadata = {
  title: 'ニュース',
  description: 'VCTと日本のVALORANTシーンのニュースを、はじめての人向けにまとめています。',
};

export default async function NewsIndexPage() {
  const site = await getSiteData();
  const ctx = new PageCtx('/news', site);
  const news = site.news;
  const cats = NEWS_CATS.filter((c) => news.some((n) => n.category === c));
  for (const n of news) if (n.status && n.status !== 'confirmed') ctx.checks.push({ label: 'ニュース', status: n.status });
  const chips = (
    <div className="chips" data-filter-group="news-grid" role="group" aria-label="カテゴリで絞り込む" hidden>
      <button type="button" className="chip" data-filter="" aria-pressed="true">すべて <small>{news.length}</small></button>
      {cats.map((c) => (
        <button key={c} type="button" className="chip" data-filter={c} aria-pressed="false">
          {c} <small>{news.filter((n) => n.category === c).length}</small>
        </button>
      ))}
    </div>
  );
  return (
    <SiteShell ctx={ctx} current="news" solidHead>
      <Hero variant="plain" kicker="News — VCT & Japan" title={<>Latest <span className="r">News</span></>} catchText="VCTの「いま」を、やさしく。" />
      <Section id="list" tone="dark">
        <RecruitAlert variant="strip" />
        {news.length ? (
          <>
            {chips}
            <div className="grid news-grid" id="news-grid">
              {news.map((n, i) => newsCard(ctx, n, { d: i % 3, filter: true, featured: i === 0 }))}
            </div>
          </>
        ) : (
          <SoonPanel text="ニュースは準備中です。" />
        )}
      </Section>
    </SiteShell>
  );
}
