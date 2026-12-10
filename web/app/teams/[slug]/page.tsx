// Team detail (teamPage): hero (logo slot + team photo slot) and tabs (overview / roster / results / news).
/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { SiteShell } from '@/components/layout/SiteShell';
import { MatchRow } from '@/components/live/bits';
import { newsCard, playerCard, TeamLogo } from '@/components/ui/cards';
import { Arrow, More, Readmore, Status } from '@/components/ui/primitives';
import { Section } from '@/components/ui/sections';
import { getSiteData, getTeam, getTeams } from '@/lib/data';
import { creditFor, isRegion, pacificOrder } from '@/lib/derive';
import { getTeamMatches } from '@/lib/live/data';
import { matchView } from '@/lib/live/view';
import { PageCtx } from '@/lib/page';
import { arr, asField, assetPath, assetSrc, LINK_LABELS, ROSTER_STATUS, safeUrl, shortOf, str, sv, yearOf } from '@/lib/site';
import type { Fact, FactStatus, ImageCredit, JapanTeamEntry, Player } from '@/lib/types';
import { ShareButton } from '@/components/ui/ShareButton';

export const dynamicParams = false;

/** Tournament-only team pages are not tinted with a team colour. */
const NEUTRAL = '#8B978F';

// News comes from Supabase when configured: regenerate at most every 5 minutes (+ revalidatePath from /admin).
export const revalidate = 300;

export async function generateStaticParams() {
  return (await getTeams()).filter((t) => !t.inactive).map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const t = await getTeam((await params).slug);
  if (!t || t.inactive) return {};
  return {
    title: `${t.name}${t.name_kana ? `(${t.name_kana})` : ''}`,
    description: `${t.name}のチーム紹介。選手、歩み、実績、関連ニュースをまとめています。`,
  };
}

function shortCredit(c: ImageCredit) {
  const k = c.kind === 'graphic' ? '画像' : '写真';
  if (c.provided_by_owner === true || str(c.license) === '運営提供') return str(c.author) ? `${k}：${str(c.author)}(運営提供)` : `${k}：運営提供`;
  return `写真：${c.author || '作者不明'} / ${c.license || ''}`;
}

export default async function TeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [site, t, tm] = await Promise.all([getSiteData(), getTeam(slug), getTeamMatches(slug)]);
  if (!t || t.inactive) notFound();
  const ctx = new PageCtx(`/teams/${t.slug}`, site);
  const isJapan = isRegion(t, 'Japan');
  const base = asField(t.base);
  const partner = asField(t.partner);
  const path27 = asField(t.path_2027);
  const history = asField(t.history);
  const achievements = arr<Fact | string>(t.achievements).map(asField).filter((x): x is Fact => !!x);
  const roster = t.roster && typeof t.roster === 'object' ? t.roster : null;
  const players = arr<Player>(roster?.players).filter((p) => p && p.ign);
  const staff = arr<{ ign?: string; name?: string; role?: string }>(roster?.staff).filter((s) => s && (s.ign || s.name));
  const playstyle = asField(t.playstyle);
  const highlights = asField(t.highlights_2027);
  const tip = asField(t.beginner_tip);
  const featured = arr<{ ign: string; why?: string }>(t.featured_players).filter((f) => f && f.ign);
  const links = Object.entries(t.links && typeof t.links === 'object' ? t.links : {})
    .map(([k, v]) => [k, safeUrl(v)] as const)
    .filter((x): x is readonly [string, string] => !!x[1]);
  const related = site.news.filter((n) => n.teams.includes(t.slug));
  const jpEntry = arr<JapanTeamEntry>(site.japan?.teams).find((x) => x && String(x.slug || '').toLowerCase() === t.slug);
  const rsKey = jpEntry?.roster_status || t.roster_status;
  const rs = rsKey ? ROSTER_STATUS[rsKey] : undefined;
  ctx.openQ.push(...arr<string>(t.open_questions).filter((q) => typeof q === 'string' && q.trim()));
  ctx.asOf = str(t.researched_at);

  // ---- hero
  const heroPath = assetPath(t.images?.hero);
  const heroC = heroPath ? creditFor(t, heroPath) : null;
  if (heroC) ctx.credit({ ...heroC, title: heroC.title || `${t.name} のチーム写真枠の画像` });
  const regionLabel = isJapan ? 'Japan — Open' : `${t.region || 'Pacific'}${site.partnerSlugs.has(t.slug) ? ' — Partner' : ''}`;
  const tags = [isJapan ? '日本' : t.region, t.country]
    .filter((x): x is string => !!x)
    .filter((x, i, a) => a.indexOf(x) === i && !regionLabel.startsWith(x));
  const routeStatus = partner ? ctx.fact('パートナー', partner) : path27 ? ctx.fact('2027年の出場ルート', path27) : undefined;
  const heroHtml = (
    <section className="team-hero">
      <div className="wrap team-hero-grid">
        <div>
          <div className="ld" style={sv({ '--i': 1, marginTop: '28px' })}>
            <TeamLogo t={t} />
          </div>
          <h1 className="ld" style={sv({ '--i': 2 })}>{t.name}</h1>
          {t.name_kana ? <p className="kana ld" style={sv({ '--i': 2 })}>{t.name_kana}</p> : null}
          <div className="tags ld" style={sv({ '--i': 3 })}>
            <span className="tag">{regionLabel}</span>
            {tags.map((x) => (
              <span key={x} className="tag">{x}</span>
            ))}
          </div>
          <div className="share-row ld" style={sv({ '--i': 3 })}>
            <ShareButton />
          </div>
          {tip ? <p className="tip ld" style={sv({ '--i': 4 })}>{tip.text}</p> : null}
        </div>
        <div className="ld" style={sv({ '--i': 3 })}>
          <div className="slot slot--16x9 team-photo">
            {heroPath ? <img src={assetSrc(heroPath)!} alt="" fetchPriority="high" /> : <div className="slot-empty" aria-hidden="true">{shortOf(t)}</div>}
          </div>
          {heroC ? <p className="photo-credit">{shortCredit(heroC)}{heroC.description ? '(イメージ)' : ''}</p> : null}
        </div>
      </div>
    </section>
  );

  // ---- overview
  const five: (Player | null)[] = players.slice();
  while (five.length < 5) five.push(null);
  const rosterStatusDot = roster ? ctx.fact('ロスター', roster as Partial<Fact>) : undefined;
  const overviewPlayers = (
    <div className="block">
      <div className="block-head">
        <h3>Players</h3>
        <span className="jp">選手{roster?.as_of ? `(${roster.as_of} 時点)` : ''}</span>
        <Status s={rosterStatusDot} />
      </div>
      <div className="grid grid--5 grid--players">{five.map((p, i) => playerCard(ctx, t, p, i % 5, i))}</div>
    </div>
  );
  type TextBlock = [en: string, jp: string, st: FactStatus | undefined, f: Fact];
  const texts = (
    [
      history ? ['History', '歩み', ctx.fact('歩み', history), history] : null,
      playstyle ? ['Playstyle', 'プレースタイル', undefined, playstyle] : null,
      highlights ? ['2027', '見どころ', undefined, highlights] : null,
    ] as (TextBlock | null)[]
  ).filter((x): x is TextBlock => !!x);
  const overviewTexts = texts.length ? (
    <div className="block">
      <div className="grid grid--3">
        {texts.map(([en, jp, st, f], i) => (
          <div key={en} className="info-card rv" style={sv({ '--d': i })}>
            <h3>
              <span className="en">{en}</span>
              <span>{jp} <Status s={st} /></span>
            </h3>
            <Readmore text={f.text} />
          </div>
        ))}
      </div>
    </div>
  ) : null;
  const facts: [string, ReactNode][] = [];
  const factText = (txt: string, st: FactStatus | undefined): ReactNode =>
    txt.length > 48 ? <><Readmore text={txt} /><Status s={st} /></> : <>{txt} <Status s={st} /></>;
  if (base) facts.push(['拠点', factText(base.text, ctx.fact('拠点', base))]);
  if (partner) facts.push(['2027年', factText(partner.text, routeStatus)]);
  else if (path27) facts.push(['2027年', factText(path27.text, routeStatus)]);
  if (rs) facts.push(['ロスター', `2027年のロスター：${rs.text}`]);
  const factsHtml = facts.length ? (
    <div className="block rv">
      <div className="block-head"><h3>Profile</h3><span className="jp">基本情報</span></div>
      <dl className="facts">
        {facts.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
    </div>
  ) : null;
  const linksHtml = links.length ? (
    <div className="block rv">
      <div className="btns">
        {links.map(([k, u]) => (
          <a key={k} className="btn btn--sm" href={u} rel="noopener">
            {LINK_LABELS[k] || k} <span aria-hidden="true">↗</span>
          </a>
        ))}
      </div>
    </div>
  ) : null;

  // ---- roster
  const notes = players.filter((p) => str(p.note));
  const rosterPanel = (
    <>
      {players.length ? (
        <div className="roster-list rv">
          {players.map((p) => (
            <div key={p.ign} className="roster-row">
              <span className="ign">{p.ign}</span>
              <span className="role">{p.role || ''}</span>
              <span className="meta">{[p.name, p.country].filter(Boolean).join(' / ')}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">2027年の選手はまだ発表されていません。</p>
      )}
      {str(roster?.note) ? <p className="muted" style={{ marginTop: 16 }}>{roster!.note}</p> : null}
      {notes.length ? (
        <More label="選手メモ">
          <ul className="list-dots">
            {notes.map((p) => (
              <li key={p.ign}><b>{p.ign}</b>：{p.note}</li>
            ))}
          </ul>
        </More>
      ) : null}
      {staff.length ? (
        <div className="block">
          <div className="block-head"><h3>Staff</h3><span className="jp">スタッフ</span></div>
          <div className="staff">
            {staff.map((s, i) => (
              <div key={i}><b>{s.ign || s.name}</b><span>{s.role || ''}</span></div>
            ))}
          </div>
        </div>
      ) : null}
      {featured.length ? (
        <div className="block">
          <div className="block-head"><h3>Watch</h3><span className="jp">注目選手</span></div>
          <div className="grid grid--2">
            {featured.map((f, i) => (
              <div key={f.ign} className="info-card rv" style={sv({ '--d': i })}>
                <h3><span className="en">Player</span>{f.ign}</h3>
                {f.why ? <Readmore text={f.why} /> : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );

  // ---- results (newest first, 3 + MORE)
  achievements.forEach((a) => ctx.fact('実績', a));
  const achSorted = achievements
    .map((a, i) => ({ a, i, y: yearOf(a.text) }))
    .sort((x, y) => y.y - x.y || y.i - x.i)
    .map((x) => x.a);
  const tl = (list: Fact[]) => (
    <ol className="timeline rv">
      {list.map((a, i) => {
        const y = yearOf(a.text);
        return (
          <li key={i} className="tl-item">
            <span className="tl-when">{y || '—'}</span>
            <p className="tl-body">
              {a.text}
              {a.status === 'unverified' ? <> <Status s="unverified" /></> : null}
            </p>
          </li>
        );
      })}
    </ol>
  );
  const achPanel = achSorted.length ? (
    <>
      {tl(achSorted.slice(0, 3))}
      {achSorted.length > 3 ? <More label={`ほかの実績 ${achSorted.length - 3}件`}>{tl(achSorted.slice(3))}</More> : null}
    </>
  ) : (
    <p className="muted">実績は準備中です。</p>
  );

  // ---- news
  const newsPanel = related.length ? (
    <>
      <div className="grid grid--3">{related.slice(0, 6).map((n, i) => newsCard(ctx, n, { d: i % 3 }))}</div>
      {related.length > 6 ? (
        <p style={{ marginTop: 24 }}>
          <Link className="link-arrow" href="/news">ニュース一覧へ <Arrow /></Link>
        </p>
      ) : null}
    </>
  ) : (
    <p className="muted">関連ニュースはまだありません。</p>
  );

  // ---- matches (LIVE data: upcoming first, then recent results)
  const now = Date.now();
  const mv = tm.matches.map((m) => matchView(site, m, tm.tournaments));
  const upcoming = mv.filter((m) => m.status !== 'finished').sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  const done = mv.filter((m) => m.status === 'finished').slice(0, 8);
  const matchesPanel = mv.length ? (
    <>
      {upcoming.length ? (
        <div className="block">
          <div className="block-head"><h3>Next</h3><span className="jp">これからの試合</span></div>
          <ul className="mrows">{upcoming.map((m) => <MatchRow key={m.id} m={m} now={now} showDate />)}</ul>
        </div>
      ) : null}
      {done.length ? (
        <div className="block">
          <div className="block-head"><h3>Results</h3><span className="jp">最近の結果</span></div>
          <ul className="mrows">{done.map((m) => <MatchRow key={m.id} m={m} now={now} showDate />)}</ul>
        </div>
      ) : null}
      <p style={{ marginTop: 24 }}>
        <Link className="link-arrow" href="/live">LIVE・試合へ <Arrow /></Link>
      </p>
    </>
  ) : (
    <p className="muted">{tm.configured ? '登録されている試合はまだありません。' : '試合データは準備中です。'}</p>
  );

  const panels: [string, string, string, ReactNode][] = [
    ['overview', 'Overview', '概要', <>{overviewPlayers}{overviewTexts}{factsHtml}{linksHtml}</>],
    ['matches', 'Matches', '試合', matchesPanel],
    ['roster', 'Roster', '選手', rosterPanel],
    ['results', 'Results', '実績', achPanel],
    ['news', 'News', 'ニュース', newsPanel],
  ];
  const tabsSec = (
    <section className="sec sec--cream sec--tabs" aria-label={`${t.name} の詳細`}>
      <div className="wrap tabs">
        <nav className="tab-list" aria-label="ページ内の切り替え">
          {panels.map(([id, en, jp]) => (
            <a key={id} className="tab" href={`#${id}`}>
              <span className="en">{en}</span>
              {jp}
            </a>
          ))}
        </nav>
        {panels.map(([id, en, jp, inner]) => (
          <section key={id} className="tab-panel" id={id} aria-label={jp}>
            <h2 className="panel-title panel-title--tabbed"><span className="en">{en}</span>{jp}</h2>
            {inner}
          </section>
        ))}
      </div>
    </section>
  );
  const back = (
    <Section id="more-teams" tone="dark" cls="sec--tight">
      <div className="btns">
        {t.event ? (
          <Link className="btn" href={t.event.href}>← {t.event.label}</Link>
        ) : (
          <Link className="btn" href={isJapan ? '/teams/japan' : '/teams/pacific'}>← {isJapan ? '日本チーム' : 'Pacific'} 一覧</Link>
        )}
        <Link className="btn" href="/teams">チームトップ</Link>
      </div>
    </Section>
  );

  const parent = t.event ? t.event.href : isJapan ? '/teams/japan' : pacificOrder(site).some((x) => x.team.slug === t.slug) ? '/teams/pacific' : '/teams';
  return (
    <SiteShell ctx={ctx} current="teams" parent={parent} leaf={t.name} teamColor={t.event ? NEUTRAL : t.team_color ?? ''}>
      {heroHtml}
      {tabsSec}
      {back}
    </SiteShell>
  );
}
