// HOME (homePage() in scripts/build.mjs)
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SiteShell } from '@/components/layout/SiteShell';
import { newsCard } from '@/components/ui/cards';
import { Arrow, Go, SoonPanel, Status } from '@/components/ui/primitives';
import { Hero, SecHead, Section } from '@/components/ui/sections';
import { getFormat, getSiteData } from '@/lib/data';
import { pacificOrder } from '@/lib/derive';
import { PageCtx } from '@/lib/page';
import { arr, shortOf, sv, teamVars } from '@/lib/site';
import type { PacificVenue } from '@/lib/types';

// News comes from Supabase when configured: regenerate at most every 5 minutes (+ revalidatePath from /admin).
export const revalidate = 300;

export default async function HomePage() {
  const [site, fmt] = await Promise.all([getSiteData(), getFormat()]);
  const ctx = new PageCtx('/', site);
  const heroImg = ctx.siteImg('champions-istanbul-2022');
  const pac = pacificOrder(site);
  ctx.src(site.partners?.sources);
  if (site.partners?.status) ctx.checks.push({ label: 'Pacific パートナー8チーム', status: site.partners.status });
  ctx.asOf = site.partners?.as_of || '';
  const nCycles = Number(fmt?.numbers?.cycles) || arr(fmt?.cycles).length || 3;
  const nKickoff = Number(fmt?.numbers?.kickoff_teams) || 12;
  const nPac = pac.length || 8;

  const top = (
    <>
      <Hero
        variant="home"
        img={heroImg}
        kicker="Unofficial Fan Guide — 2027 Season"
        title={
          <>
            <span className="ld-rise" style={sv({ '--i': 1 })}>VCT</span>{' '}
            <span className="ld-rise r" style={sv({ '--i': 2 })}>FAN</span>
          </>
        }
        titleLabel="VCT FAN"
        catchText={<>VCTをもっと気軽に。<br />もっと楽しく。</>}
        lead="VALORANTの世界大会を、はじめての人にもひと目で。"
        btns={
          <>
            <Link className="btn btn--solid" href="/format">大会のしくみ <Arrow /></Link>
            <Link className="btn" href="/teams">チームを見る</Link>
          </>
        }
        extra={
          <div className="stats ld" style={sv({ '--i': 5 })}>
            <div className="stat"><span className="stat-num" data-count={nPac}>{nPac}</span><span className="stat-label">Pacific<br />パートナー</span></div>
            <div className="stat"><span className="stat-num" data-count={nCycles}>{nCycles}</span><span className="stat-label">シーズンの<br />サイクル</span></div>
            <div className="stat"><span className="stat-num" data-count={nKickoff}>{nKickoff}</span><span className="stat-label">Kickoff<br />出場チーム</span></div>
          </div>
        }
      />
      <span className="scroll-cue" aria-hidden="true">Scroll</span>
    </>
  );

  // 3 entrances
  const fmtImg = ctx.siteImg('champions-la-2023');
  const jpImg = ctx.siteImg('city-tokyo');
  const tiles = pac.slice(0, 8).map(({ team: t }) => <span key={t.slug} style={sv(teamVars(t.team_color))}>{shortOf(t)}</span>);
  const entry = (n: string, href: string, en: string, jp: string, line: string, media: ReactNode, d: number) => (
    <Link className="card entry-card rv" href={href} style={sv({ '--d': d })}>
      <div className="slot slot--16x9">{media}</div>
      <div className="entry-body">
        <span className="entry-num" aria-hidden="true">{n}</span>
        <h3 className="entry-title">{en}</h3>
        <span className="entry-jp">{jp}</span>
        <p className="entry-line">{line}</p>
        <Go />
      </div>
    </Link>
  );
  const entries = (
    <Section id="start" tone="cream" num="01" head={<SecHead id="start" kicker="Start Here" en="Where to Start" jp="まずは、ここから。" />}>
      <div className="grid grid--3">
        {entry('01', '/format', 'Format', '大会システム', '2027年、VCTはトーナメント中心に。', fmtImg ? <img src={fmtImg.src} alt="" loading="lazy" /> : null, 0)}
        {entry('02', '/teams', 'Teams', 'チーム', 'Pacific 8チームと日本のチーム。', <div className="entry-tiles" aria-hidden="true">{tiles}</div>, 1)}
        {entry('03', '/japan', 'Japan', '日本', 'VCJからオープン予選へ。', jpImg ? <img src={jpImg.src} alt="" loading="lazy" /> : null, 2)}
      </div>
    </Section>
  );

  // latest 3 news
  const latest = site.news.slice(0, 3);
  const newsSec = (
    <Section
      id="news"
      tone="dark"
      num="02"
      head={
        <div className="sec-head-row">
          <SecHead id="news" kicker="Latest" en="News" jp="最新ニュース" />
          <Link className="link-arrow rv" href="/news">すべて見る <Arrow /></Link>
        </div>
      }
    >
      {latest.length ? <div className="grid grid--3">{latest.map((n, i) => newsCard(ctx, n, { d: i }))}</div> : <SoonPanel text="ニュースは準備中です。" />}
    </Section>
  );

  // Tokyo Cup 2
  const tokyo = ctx.siteImg('city-tokyo');
  const cup2: Pick<PacificVenue, 'event' | 'month' | 'status'> = arr<PacificVenue>(fmt?.pacific_venues).find((v) => v.city === 'Tokyo') || {
    event: 'Cup 2', month: '2027.08', status: 'reported',
  };
  const cup2Month = Number(String(cup2.month).split('.')[1]) || 8;
  const cup2St = ctx.fact(`${cup2.event} 東京の日程(${cup2Month}月)`, { status: cup2.status, sources: fmt?.date_sources });
  ctx.checks.push({ label: `${cup2.event} の会場・チケット`, status: 'unverified' });
  const band = (
    <section className="band" id="tokyo" aria-labelledby="tokyo-h">
      {tokyo ? <div className="hero-media"><img src={tokyo.src} alt="" loading="lazy" /></div> : null}
      <div className="wrap hero-inner">
        <span className="kicker rv">Pacific {cup2.event} — {cup2.month}</span>
        <h2 className="band-title rv" style={sv({ '--d': 1 })} id="tokyo-h" aria-label={`東京で${cup2.event}`}>Tokyo</h2>
        <p className="band-line rv" style={sv({ '--d': 2 })}>2027年{cup2Month}月、Pacificの決戦が東京へ。 <Status s={cup2St} /></p>
        <div className="btns rv" style={sv({ '--d': 3 })}><Link className="btn" href="/format#season">1年の流れを見る <Arrow /></Link></div>
      </div>
    </section>
  );

  return (
    <SiteShell ctx={ctx} current="home">
      {top}
      {entries}
      {newsSec}
      {band}
    </SiteShell>
  );
}
