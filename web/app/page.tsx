// HOME — hero (copy + image editable in /admin/site, NEXT / LIVE status, featured bracket, マイページ card), 4 entrances, matches strip, world champion, latest news,
// team logo marquee, key dates, community band. Data: site JSON / Supabase news + the LIVE layer
// (Supabase or nothing). ISR every 60 s so the LIVE / next-match bits stay fresh.
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { SiteShell } from '@/components/layout/SiteShell';
import { Countdown } from '@/components/live/Countdown';
import { MatchCard } from '@/components/live/MatchCard';
import { StatusPill, liveMapLine } from '@/components/live/bits';
import { LiveCard } from '@/components/live/LiveCard';
import { LiveRefresher } from '@/components/live/LiveRefresher';
import { newsCard } from '@/components/ui/cards';
import { IconDiscord, IconYouTube } from '@/components/ui/icons';
import { Arrow, Go, SoonPanel, Status } from '@/components/ui/primitives';
import { Reveal } from '@/components/ui/Reveal';
import { SecHead, Section } from '@/components/ui/sections';
import { HeroCopy } from '@/components/home/HeroCopy';
import { CustomCard } from '@/components/home/HeroCards';
import { HomeMeCard } from '@/components/home/HomeMeCard';
import { RecruitAlert } from '@/components/recruit/RecruitAlert';
import { getFormat, getHomeTop, getSiteData } from '@/lib/data';
import { HERO_ASSETS, themeClass, visibleSide, type SideCardId } from '@/lib/site-settings';
import { storagePublicUrl } from '@/lib/supabase/env';
import { japanTeams, pacificOrder, teamLogoFile } from '@/lib/derive';
import { HOME_IMG, JAPAN_IMG, keyDates, nextKeyDate, shortRange, type HomeImage, type KeyDate } from '@/lib/home';
import { getFeaturedBracket, getLiveOverview, getTournamentPage, japanQualifierSlug } from '@/lib/live/data';
import { dayLabel, hm, shortWhen } from '@/lib/live/time';
import { matchView, matchWhere, tournamentName, type MatchView } from '@/lib/live/view';
import { FORMAT_CHAPTERS } from '@/lib/nav';
import { PageCtx } from '@/lib/page';
import { COMMUNITY, SITE, SITE_URL, assetSrc, dotDate, shortOf, sv, teamVars } from '@/lib/site';
import type { TeamLike } from '@/lib/types';

export const revalidate = 30;

/** seed slug of the 2027 Kickoff Japan qualifier (used when the overview does not list it) */
const JP_QUALIFIER_SLUG = 'kickoff-2027-japan-qualifier';

/** <img> for the operator-provided home images (registers the credit). */
function homeImg(ctx: PageCtx, im: HomeImage, { cls = '', sizes = '100vw', eager = false, alt }: { cls?: string; sizes?: string; eager?: boolean; alt?: string } = {}) {
  ctx.credit(im.credit);
  return (
    <img
      className={cls || undefined}
      src={im.src}
      srcSet={im.srcSet}
      sizes={im.srcSet ? sizes : undefined}
      width={im.w}
      height={im.h}
      alt={alt ?? im.alt}
      loading={eager ? undefined : 'lazy'}
      decoding={eager ? undefined : 'async'}
      fetchPriority={eager ? 'high' : undefined}
    />
  );
}

const SITE_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: SITE,
  alternateName: ['VCT FAN JP', 'VCTファン'],
  url: `${SITE_URL}/`,
  inLanguage: 'ja',
  description: 'VALORANTの世界大会VCTを、はじめての人にもひと目でわかるように紹介する非公式ファンサイトです。',
};

export default async function HomePage() {
  const [site, fmt, ov, { top }] = await Promise.all([getSiteData(), getFormat(), getLiveOverview(), getHomeTop()]);
  const ctx = new PageCtx('/', site);
  const now = Date.now();
  ctx.src(site.partners?.sources);
  if (site.partners?.status) ctx.checks.push({ label: 'Pacific パートナー8チーム', status: site.partners.status });
  ctx.asOf = site.japan?.as_of || site.partners?.as_of || '';

  const view = (list: typeof ov.live) => list.map((m) => matchView(site, m, ov.tournaments));
  const live = view(ov.live);
  const upcoming = view(ov.upcoming).filter((m) => !m.start || Date.parse(m.start) > now - 3600e3);
  const recent = view(ov.recent);
  const nextMatch = upcoming.find((m) => m.start && !m.tbd && Date.parse(m.start) > now) || null;

  // brackets: the featured / live one (hero link) and the Japan qualifier (the 「日本予選 Finals」 key date links to it)
  const fb = await getFeaturedBracket(ov);
  const jpSlug =
    japanQualifierSlug(ov.tournaments) ||
    (fb && japanQualifierSlug([fb.tournament])) ||
    (ov.configured && (await getTournamentPage(JP_QUALIFIER_SLUG)).tournament ? JP_QUALIFIER_SLUG : null);
  const jpHref = jpSlug ? `/live/${jpSlug}` : null;
  const dates = keyDates(site.japan, fmt).map((k) => (k.kind === 'japan' && jpHref ? { ...k, href: jpHref } : k));
  const nextEv = nextKeyDate(dates, now);
  for (const k of dates) ctx.fact(`${k.label}(${k.place})の日程`, { status: k.status, sources: k.sources });

  const pac = pacificOrder(site).slice(0, 8);
  const jp = japanTeams(site);
  const latest = site.news.slice(0, 3);

  // ------------------------------------------------------------ 1. hero
  const v = HOME_IMG.vMark;
  ctx.credit(v.credit);
  const vMark = (cls: string) => <img className={cls} src={v.src} width={v.w} height={v.h} alt="" aria-hidden="true" />;

  // right-side cards: which ones, their order and some texts are set in /admin/site (top.side); --i follows the order
  const sideIds = visibleSide(top.side);
  const si = (id: SideCardId) => sv({ '--i': 6 + Math.max(0, sideIds.indexOf(id)) });
  let nextCard: ReactNode = null;
  if (live.length) {
    const m = live[0];
    nextCard = (
      <Link className="h-next h-next--live ld" style={si('next')} href="/live">
        <span className="h-next-k"><StatusPill status="live" /><span>{live.length > 1 ? `${live.length}試合 配信中` : '配信中'}</span></span>
        <span className="h-next-t">{m.t1.name} <i>vs</i> {m.t2.name}</span>
        <span className="h-next-m">{[matchWhere(m).event, m.round].filter(Boolean).join(' · ')}</span>
        <span className="h-next-score">
          <b className="en">{m.s1 ?? 0}-{m.s2 ?? 0}</b>
          {liveMapLine(m) ? <span>{liveMapLine(m)}</span> : null}
        </span>
        <Go />
      </Link>
    );
  } else if (nextEv) {
    const cd = nextMatch && Date.parse(nextMatch.start!) < Date.parse(nextEv.startIso) ? null : nextEv;
    nextCard = cd ? (
      <Link className="h-next ld" style={si('next')} href={cd.href}>
        <span className="h-next-k"><b className="en">Next</b><Status s={cd.status} /></span>
        <span className="h-next-t">{cd.label}</span>
        <span className="h-next-m">
          {shortRange(cd)} · {cd.place}
          <Countdown iso={cd.startIso} prefix=" · " />
        </span>
        <Go />
      </Link>
    ) : (
      <Link className="h-next ld" style={si('next')} href={nextMatch!.href}>
        <span className="h-next-k"><b className="en">Next Match</b></span>
        <span className="h-next-t">{nextMatch!.t1.name} <i>vs</i> {nextMatch!.t2.name}</span>
        <span className="h-next-m">
          {dayLabel(nextMatch!.start)} {hm(nextMatch!.start)}
          <Countdown iso={nextMatch!.start!} prefix=" · " />
        </span>
        <Go />
      </Link>
    );
  }

  // compact link to the featured bracket (unless the NEXT card is shown and already goes there)
  const bkHref = fb ? `/live/${fb.tournament.slug}` : null;
  const cardHref =
    !sideIds.includes('next') || live.length ? null : nextEv && (!nextMatch || Date.parse(nextMatch.start!) >= Date.parse(nextEv.startIso)) ? nextEv.href : null;
  const bracketLink =
    fb && bkHref && bkHref !== cardHref ? (
      <Link className="h-bk ld" style={si('bracket')} href={bkHref}>
        <span className="h-bk-k en">Bracket</span>
        <span className="h-bk-t">{fb.tournament.short_name || tournamentName(fb.tournament)} {top.side.bracket_label}</span>
        <Arrow />
      </Link>
    ) : null;
  const sideCards: Record<SideCardId, ReactNode> = {
    next: nextCard,
    bracket: bracketLink,
    me: <HomeMeCard style={si('me')} title={top.side.me_title} sub={top.side.me_sub} />,
    custom: top.side.custom ? <CustomCard c={top.side.custom} style={si('custom')} /> : null,
  };

  // top image + copy: set in /admin/site (lib/site-settings.ts), else the built-in trophy photo (portrait crop on phones)
  const im = top.image;
  let heroMedia: ReactNode;
  if (im.kind === 'upload') {
    ctx.credit(im.credit);
    heroMedia = <img src={storagePublicUrl(im.path) || undefined} alt={im.alt} fetchPriority="high" style={{ objectPosition: `${im.focus_x}% ${im.focus_y}%` }} />;
  } else if (im.id === 'trophy') {
    heroMedia = (
      <picture className="h-hero-trophy">
        <source media="(max-width: 767px)" srcSet={HOME_IMG.trophy.portrait.src} width={HOME_IMG.trophy.portrait.w} height={HOME_IMG.trophy.portrait.h} />
        {homeImg(ctx, HOME_IMG.trophy, { eager: true, sizes: '100vw' })}
      </picture>
    );
  } else {
    const a = HERO_ASSETS[im.id].img;
    ctx.credit(a.credit);
    heroMedia = (
      <img
        src={a.src} srcSet={a.srcSet} sizes={a.srcSet ? '100vw' : undefined} width={a.w} height={a.h} alt={a.alt}
        fetchPriority="high" style={{ objectPosition: `${im.focus_x}% ${im.focus_y}%` }}
      />
    );
  }
  const hero = (
    <section className={`h-hero ${themeClass(top.theme)}`} aria-labelledby="h-hero-t">
      <div className="h-hero-media">
        <div className="h-hero-zoom" data-parallax="">
          {heroMedia}
        </div>
      </div>
      <div className="h-hero-slash" aria-hidden="true" />
      <div className="wrap h-hero-inner">
        <HeroCopy top={top} mark={vMark('h-v')} />
        <div className="h-side">
          {/* open rank recruitments (only while there are some): PC = pinned top-right, phone = first card */}
          <RecruitAlert variant="hero" />
          {sideIds.map((id) => (sideCards[id] ? <Fragment key={id}>{sideCards[id]}</Fragment> : null))}
        </div>
      </div>
      <a className="h-scroll" href="#explore" aria-label="4つの入口へ">
        <span className="en">Scroll</span>
      </a>
    </section>
  );

  // ------------------------------------------------------------ 2. four entrances
  const liveHint = live.length ? (
    <><StatusPill status="live" /> {live.length}試合 配信中</>
  ) : nextMatch ? (
    <><i className="dot" />次の試合 {shortWhen(nextMatch.start)}</>
  ) : nextEv ? (
    <><i className="dot" />次は {nextEv.label} {shortRange(nextEv)}</>
  ) : (
    <><i className="dot" />日程・結果・トーナメント表</>
  );
  const nJp = jp.filter((x) => x.linked).length;
  const tileLogos = pac.slice(0, 4).map(({ team: t }) => {
    const f = teamLogoFile(site, t.slug);
    return (
      <span key={t.slug} className="tile-logo" style={sv(teamVars(t.team_color))}>
        {f ? <img src={assetSrc(f)!} alt="" width={40} height={40} loading="lazy" /> : <span>{shortOf(t)}</span>}
      </span>
    );
  });
  const newsImg = ctx.siteImg('champions-istanbul-2022');
  const tile = (o: { n: string; href: string; en: string; jp: string; hint: ReactNode; media: ReactNode; cls: string; d: number; extra?: ReactNode }) => (
    <Link className={`tile ${o.cls} rv`} href={o.href} style={sv({ '--d': o.d })}>
      <span className="tile-media">{o.media}</span>
      <span className="tile-body">
        <span className="tile-n en" aria-hidden="true">{o.n}</span>
        <span className="tile-en en">{o.en}</span>
        <span className="tile-jp">{o.jp}</span>
        <span className="tile-hint">{o.hint}</span>
        {o.extra}
      </span>
      <Go />
    </Link>
  );
  const explore = (
    <Section id="explore" tone="dark" cls="h-explore" head={<SecHead id="explore" kicker="Start Here" en="Explore" jp="4つの入口から。" />}>
      <div className="tiles">
        {tile({
          n: '01', href: '/live', en: 'Matches & Live', jp: '試合・LIVE', cls: 'tile--live', d: 0, hint: liveHint,
          media: homeImg(ctx, HOME_IMG.zetaHuddle, { sizes: '(min-width:960px) 58vw, 100vw', alt: '' }),
        })}
        {tile({
          n: '02', href: '/format', en: 'Format', jp: '大会システム', cls: 'tile--format', d: 1,
          hint: <><i className="dot" />全{FORMAT_CHAPTERS.length}章で、2027年のしくみ</>,
          media: homeImg(ctx, HOME_IMG.mastersLift, { sizes: '(min-width:960px) 42vw, 100vw', alt: '' }),
        })}
        {tile({
          n: '03', href: '/news', en: 'News', jp: 'ニュース', cls: 'tile--news', d: 2,
          hint: <><i className="dot" />{latest[0] ? `最新 ${dotDate(latest[0].date)}` : '公式発表・移籍・大会'}</>,
          media: newsImg ? <img src={newsImg.src} alt="" loading="lazy" decoding="async" /> : null,
        })}
        {tile({
          n: '04', href: '/teams', en: 'Teams', jp: 'チーム', cls: 'tile--teams', d: 3,
          hint: <><i className="dot" />Pacific {pac.length} + 日本 {nJp}チーム</>,
          media: homeImg(ctx, HOME_IMG.zetaTeam, { sizes: '(min-width:960px) 58vw, 100vw', alt: '' }),
          extra: <span className="tile-logos" aria-hidden="true">{tileLogos}</span>,
        })}
      </div>
    </Section>
  );

  // ------------------------------------------------------------ 3. matches strip
  const rows = (list: MatchView[], showDate: boolean) => (
    <div className="mgrid h-mgrid">
      {list.map((m) => <MatchCard key={m.id} m={m} now={now} showDate={showDate} />)}
    </div>
  );
  const col = (k: string, title: string, body: ReactNode) => (
    <div className="h-col">
      <h3 className="h-col-h"><span className="en">{k}</span>{title}</h3>
      {body}
    </div>
  );
  let matchBody: ReactNode;
  if (!ov.configured) {
    matchBody = (
      <div className="h-empty rv">
        <p className="h-empty-t">試合の速報は準備中です。</p>
        {nextEv ? (
          <p className="h-empty-l">
            次の大会：<b>{nextEv.label}</b> <span className="nw">{shortRange(nextEv)}</span>({nextEv.place})
          </p>
        ) : null}
        <div className="btns">
          <Link className="btn btn--sm" href="/japan">日本の今 <Arrow /></Link>
        </div>
      </div>
    );
  } else {
    const soon = upcoming.slice(0, 2);
    const left = live.length
      ? (
        <div className="h-col-stack">
          {col('Now Live', '配信中', <div className="lcs h-lcs">{live.slice(0, 2).map((m) => <LiveCard key={m.id} m={m} stream={false} />)}</div>)}
          {soon.length ? col('Up Next', '次の試合', rows(soon, true)) : null}
        </div>
      )
      : col('Up Next', '次の試合', upcoming.length ? rows(upcoming.slice(0, 2), true) : <p className="live-empty">予定されている試合はまだありません。</p>);
    const right = col('Results', '最近の結果', recent.length ? rows(recent.slice(0, 2), true) : <p className="live-empty">結果はまだありません。</p>);
    matchBody = <Reveal className="h-cols" stagger>{left}{right}</Reveal>;
  }
  const matches = (
    <Section
      id="matches"
      tone="cream"
      cls="h-matches"
      head={
        <div className="sec-head-row">
          <SecHead id="matches" kicker="Matches" en="Live & Results" jp="試合とライブ" />
          <Link className="link-arrow rv" href="/live">LIVE・試合ページへ <Arrow /></Link>
        </div>
      }
    >
      {ov.fixture ? <p className="fixture-note">DEV_LIVE_FIXTURE=1：開発用のサンプルデータです(本番ビルドでは無効)。</p> : null}
      {ov.configured && (live.length || (nextMatch && Date.parse(nextMatch.start!) - now < 3 * 3600e3)) ? <LiveRefresher cls="h-refresh" /> : null}
      {matchBody}
    </Section>
  );

  // ------------------------------------------------------------ 4. world champion
  const champNews = site.news.find((n) => /champions/i.test(n.id) && /loud/i.test(`${n.id} ${n.title}`)) || null;
  let champ: ReactNode = null;
  if (champNews) {
    const st = ctx.fact('Champions 2026 の結果', { status: champNews.status, sources: champNews.sources });
    const first = (champNews.summary || '').split('。')[0];
    const line = first ? `${first}。` : champNews.title;
    champ = (
      <section className="h-champ" id="champion" aria-labelledby="champion-h">
        <div className="h-champ-glow" aria-hidden="true" />
        <div className="wrap h-champ-grid">
          <div className="h-champ-copy">
            <div className="h-champ-logo rv">{homeImg(ctx, HOME_IMG.championsLogo, { alt: 'VALORANT Champions' })}</div>
            <span className="kicker h-champ-k rv" style={sv({ '--d': 1 })}>World Champion</span>
            <h2 className="h-champ-t rv" style={sv({ '--d': 2 })} id="champion-h">
              <span className="en" aria-hidden="true">LOUD</span>
              <span className="h-champ-jp">Champions 2026 上海、優勝は LOUD</span>
            </h2>
            <p className="h-champ-l rv" style={sv({ '--d': 3 })}>
              {line} <Status s={st} />
            </p>
            <div className="rv" style={sv({ '--d': 4 })}>
              <Link className="link-arrow" href="/champions">歴代の優勝チームを見る <Arrow /></Link>
            </div>
          </div>
          <figure className="h-champ-photo rv" style={sv({ '--d': 2 })}>
            {homeImg(ctx, HOME_IMG.loudTrophy, { sizes: '(min-width:960px) 56vw, 100vw' })}
          </figure>
        </div>
      </section>
    );
  }

  // ------------------------------------------------------------ 5. latest news
  const news = (
    <Section
      id="news"
      tone="cream"
      head={
        <div className="sec-head-row">
          <SecHead id="news" kicker="Latest" en="News" jp="最新ニュース" />
          <Link className="link-arrow rv" href="/news">すべて見る <Arrow /></Link>
        </div>
      }
    >
      {latest.length ? <Reveal className="grid grid--3" stagger>{latest.map((n) => newsCard(ctx, n, { rv: false }))}</Reveal> : <SoonPanel text="ニュースは準備中です。" />}
    </Section>
  );

  // ------------------------------------------------------------ 6. team marquee
  const chip = (t: TeamLike, linked: boolean, clone: boolean) => {
    const f = teamLogoFile(site, t.slug);
    const inner = (
      <>
        <span className="mq-logo" style={sv(teamVars(t.team_color))}>
          {f ? <img src={assetSrc(f)!} alt="" width={48} height={48} loading="lazy" decoding="async" /> : <span className="mq-txt">{shortOf(t)}</span>}
        </span>
        <span className="mq-name">{t.name}</span>
        {linked ? <span className="arrow" aria-hidden="true">→</span> : null}
      </>
    );
    const key = `${t.slug}${clone ? '-c' : ''}`;
    return linked ? (
      <li key={key}><Link className="mq-chip" href={`/teams/${t.slug}`} tabIndex={clone ? -1 : undefined}>{inner}</Link></li>
    ) : (
      <li key={key}><span className="mq-chip mq-chip--flat">{inner}</span></li>
    );
  };
  const jpLogo = jp.filter(({ entry, team }) => entry?.roster_status !== 'disbanded' && teamLogoFile(site, team.slug));
  const track = (label: string, list: { team: TeamLike; linked: boolean }[], rev: boolean) =>
    list.length ? (
      <div className={`mq${rev ? ' mq--rev' : ''}`} style={sv({ '--n': list.length })}>
        <p className="mq-label en">{label}</p>
        <div className="mq-view">
          <ul className="mq-track" aria-label={label}>
            {list.map(({ team, linked }) => chip(team, linked, false))}
          </ul>
          <ul className="mq-track mq-clone" aria-hidden="true">
            {list.map(({ team, linked }) => chip(team, linked, true))}
          </ul>
        </div>
      </div>
    ) : null;
  const marquee = (
    <Section
      id="teams"
      tone="dark"
      cls="h-teams"
      head={
        <div className="sec-head-row">
          <SecHead id="teams" kicker="Teams" en="Pacific & Japan" jp="戦うチームたち" />
          <Link className="link-arrow rv" href="/teams">チーム一覧へ <Arrow /></Link>
        </div>
      }
    >
      <div className="mqs rv">
        {track('Pacific Partners', pac, false)}
        {track('Japan', jpLogo, true)}
      </div>
    </Section>
  );

  // ------------------------------------------------------------ 7. key dates
  const today = new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
  const kd = (k: KeyDate, i: number) => {
    const past = k.end < today;
    const isNext = nextEv?.id === k.id;
    const [y] = k.start.split('-');
    return (
      <li key={k.id} className={`kd kd--${k.kind}${past ? ' is-past' : ''}${isNext ? ' is-next' : ''}`} style={sv({ '--d': i })}>
        <span className="kd-dot" aria-hidden="true" />
        <span className="kd-y en">{isNext ? <b>Next</b> : y}</span>
        <span className="kd-date en">{shortRange(k)}</span>
        <span className="kd-name">{k.label}</span>
        <span className="kd-place">
          {k.place}
          <span className="sr-only">、{dayLabel(`${k.start}T03:00:00Z`)}{k.start !== k.end ? `から${dayLabel(`${k.end}T03:00:00Z`)}` : ''}</span>
          <Status s={k.status} />
        </span>
      </li>
    );
  };
  const timeline = (
    <Section
      id="dates"
      tone="cream"
      cls="h-dates"
      head={
        <div className="sec-head-row">
          <SecHead id="dates" kicker="Key Dates" en="Road to 2027" jp="これからの日程" />
          <Link className="link-arrow rv" href="/format#season">1年の流れを見る <Arrow /></Link>
        </div>
      }
    >
      <ol className="kds rv" style={sv({ '--n': dates.length })}>{dates.map(kd)}</ol>
    </Section>
  );

  // ------------------------------------------------------------ 8. community band
  ctx.credit(JAPAN_IMG.momentsCredit);
  const community = (
    <section className="h-comm" id="community" aria-labelledby="comm-h">
      <div className="wrap rv">
        <div className="h-comm-head">
          {vMark('h-comm-v')}
          <div className="h-comm-copy">
            <span className="kicker">Join the Community</span>
            <h2 className="h-comm-t" id="comm-h">一緒に、VCTを楽しもう。</h2>
            <p className="h-comm-l">試合の感想や予想はDiscordで。動画はYouTubeで。</p>
          </div>
          <ul className="h-comm-photos" aria-hidden="true">
            {[7, 8, 9].map((n) => {
              const m = JAPAN_IMG.moments[n - 1];
              return <li key={n}><img src={m.src} alt="" width={m.w} height={m.h} loading="lazy" decoding="async" /></li>;
            })}
          </ul>
        </div>
        <div className="h-soc">
          <a className="h-soc-card h-soc-card--discord" href={COMMUNITY.discord} target="_blank" rel="noopener">
            <span className="h-soc-ic"><IconDiscord size={30} /></span>
            <span className="h-soc-body">
              <span className="h-soc-en en">Discord</span>
              <span className="h-soc-t">コミュニティサーバーに参加</span>
              <span className="h-soc-l">試合を見ながら、みんなで語ろう。</span>
            </span>
            <span className="go" aria-hidden="true">↗</span>
          </a>
          <a className="h-soc-card h-soc-card--youtube" href={COMMUNITY.youtube} target="_blank" rel="noopener">
            <span className="h-soc-ic"><IconYouTube size={30} /></span>
            <span className="h-soc-body">
              <span className="h-soc-en en">YouTube</span>
              <span className="h-soc-t">Dalz のチャンネル</span>
              <span className="h-soc-l">@dalz_01</span>
            </span>
            <span className="go" aria-hidden="true">↗</span>
          </a>
        </div>
        <p className="h-comm-note">
          このサイトでは、Discordでログインすると、いいね・コメント・推しチームの登録ができます。
          <Link className="link-arrow" href="/me">マイページ <Arrow /></Link>
        </p>
      </div>
    </section>
  );

  return (
    <SiteShell ctx={ctx} current="home">
      {/* structured data: lets search engines show the site name 「VCT FAN」 for this site */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_LD).replace(/</g, '\\u003c') }} />
      {hero}
      {explore}
      {matches}
      {champ}
      {news}
      {marquee}
      {timeline}
      {community}
    </SiteShell>
  );
}
