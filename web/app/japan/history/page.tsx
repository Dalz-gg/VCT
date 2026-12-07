// History of the Japanese scene (japanHistoryPage): year blocks, two lanes on PC
// (domestic = left / international・Pacific = right), key moments as big cards, year jump, filters.
/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/layout/SiteShell';
import { Arrow, Chevron, SoonPanel, Status } from '@/components/ui/primitives';
import { Hero, SecHead, Section } from '@/components/ui/sections';
import { getJapanHistory, getSiteData } from '@/lib/data';
import { hasTeamPage, teamLogoFile, teamName } from '@/lib/derive';
import { PageCtx } from '@/lib/page';
import { arr, assetSrc, str, sv } from '@/lib/site';
import type { HistoryEvent } from '@/lib/types';

const TITLE = '日本シーンの歴史';

export const metadata: Metadata = {
  title: TITLE,
  description: '2020年から、日本のVALORANTの歩み。国内リーグ(VCJ)と、世界大会・VCT Pacificでの日本チームの歴史を年表で紹介します。',
};

const HIST_CATS: Record<string, { key: string; lane: 'l' | 'r'; cls: string }> = {
  国内リーグ: { key: 'dom', lane: 'l', cls: 'dom' },
  'チーム・移籍': { key: 'org', lane: 'l', cls: 'team' },
  国際大会: { key: 'intl', lane: 'r', cls: 'intl' },
  'VCT Pacific': { key: 'intl', lane: 'r', cls: 'pac' },
  '開催・イベント': { key: 'host', lane: 'r', cls: 'host' },
  制度: { key: 'org', lane: 'r', cls: 'sys' },
};
const HIST_FILTERS: [string, string][] = [['', 'すべて'], ['dom', '国内'], ['intl', '国際・Pacific'], ['host', '開催']];
const MONTHS_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** month-only dates show the month name (AUG) */
const histDate = (d: unknown) => {
  const m = str(d).match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  return m ? { y: +m[1], dot: m[3] ? `${m[2]}.${m[3]}` : MONTHS_EN[+m[2] - 1] || m[2], iso: m[0] } : null;
};
type Ev = HistoryEvent & { d: NonNullable<ReturnType<typeof histDate>> };

export default async function JapanHistoryPage() {
  const [site, H] = await Promise.all([getSiteData(), getJapanHistory()]);
  const ctx = new PageCtx('/japan/history', site);
  const evs = arr<HistoryEvent>(H?.events)
    .map((e) => ({ ...e, d: histDate(e.date) }))
    .filter((e): e is Ev => !!e.d && !!str(e.title))
    .sort((a, b) => a.d.iso.localeCompare(b.d.iso));
  const years = [...new Set(evs.map((e) => e.d.y))].sort((a, b) => a - b);
  const span = years.length ? `${years[0]}–${years[years.length - 1]}` : '';
  const stats = arr<NonNullable<NonNullable<typeof H>['stats']>[number]>(H?.stats).filter((s) => s && Number.isFinite(Number(s.value)));
  const top = (
    <Hero
      variant="plain"
      kicker={`Japan — ${span || 'History'}`}
      title={<>Japan <span className="r">Story</span></>}
      catchText="2020年から、日本のVALORANTの歩み。"
      extra={
        stats.length ? (
          <div className="glance ld" style={sv({ '--i': 4 })}>
            <span className="glance-k en">At a glance</span>
            <div className="stats stats--4">
              {stats.map((s, i) => (
                <div key={i} className="stat">
                  <span className="stat-num">
                    <span data-count={Number(s.value)}>{Number(s.value)}</span>
                    {s.unit ? <small>{s.unit}</small> : null}
                  </span>
                  <span className="stat-label">
                    {s.label}
                    {s.sub ? <span className="stat-sub">{s.sub}</span> : null}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null
      }
    />
  );
  if (!H || !evs.length) {
    return (
      <SiteShell ctx={ctx} current="japan" solidHead>
        {top}
        <Section id="soon" tone="cream"><SoonPanel text="このページは準備中です。" links={[['/japan', '日本予選']]} /></Section>
      </SiteShell>
    );
  }
  ctx.asOf = str(H.as_of);
  ctx.openQ.push(...arr<string>(H.open_questions).filter((q) => typeof q === 'string' && q.trim()));
  const eras = new Map(arr<{ year: number; label: string; summary?: string }>(H.eras).filter((x) => x && x.year).map((x) => [Number(x.year), x]));

  const teamTags = (e: Ev) => {
    const list = arr<string>(e.teams).map((s) => String(s).toLowerCase()).filter((s) => site.bySlug.has(s));
    return list.length ? (
      <span className="ev-teams">
        {list.map((s) => (
          hasTeamPage(site, s) ? (
            <Link key={s} className="tag" href={`/teams/${s}`}>{site.bySlug.get(s)!.name}</Link>
          ) : (
            <span key={s} className="tag">{site.bySlug.get(s)!.name}</span>
          )
        ))}
      </span>
    ) : null;
  };
  const row = (e: Ev, n: number) => {
    const c = HIST_CATS[str(e.category)] || { key: 'org', lane: 'r', cls: 'sys' };
    ctx.src(e.sources);
    if (e.status && e.status !== 'confirmed') ctx.checks.push({ label: `${e.d.y}年：${e.title}`, status: e.status });
    const meta = (
      <span className="ev-meta">
        <time className="ev-date" dateTime={e.d.iso}>{e.d.dot}</time>
        <span className={`ev-cat ev-cat--${c.cls}`}>{e.category}</span>
        <Status s={e.status} />
      </span>
    );
    const cls = `ev ev--${c.lane}${e.highlight ? ' ev--hl' : ''} rv`;
    if (e.highlight) {
      const slug = arr<string>(e.teams).map((s) => String(s).toLowerCase()).find((s) => teamLogoFile(site, s));
      return (
        <li key={n} className={cls} style={{ order: n }} data-filter-key={c.key}>
          <article className="ev-card">
            <span className="ev-key en" aria-hidden="true">Key moment</span>
            {meta}
            <div className="ev-main">
              <h4 className="ev-title">{e.title}</h4>
              {slug ? (
                <span className="ev-logo">
                  <img src={assetSrc(teamLogoFile(site, slug))!} alt={`${teamName(site, slug)} のロゴ`} loading="lazy" />
                </span>
              ) : null}
            </div>
            <p className="ev-text">{e.text}</p>
            {teamTags(e)}
          </article>
        </li>
      );
    }
    return (
      <li key={n} className={cls} style={{ order: n }} data-filter-key={c.key}>
        <details className="ev-row">
          <summary>
            {meta}
            <span className="ev-title">{e.title}</span>
            <span className="ev-plus" aria-hidden="true"><Chevron /></span>
          </summary>
          <div className="more-body">
            <p className="ev-text">{e.text}</p>
            {teamTags(e)}
          </div>
        </details>
      </li>
    );
  };
  const blocks = years.map((y) => {
    const era = eras.get(y);
    const list = evs.filter((e) => e.d.y === y);
    return (
      <section key={y} className="yr" id={`y${y}`} aria-labelledby={`y${y}-h`} data-filter-scope="">
        <header className="yr-head rv">
          <h3 className="yr-num" id={`y${y}-h`}>
            <span className="sr-only">{y}年 </span>
            <span aria-hidden="true">{y}</span>
          </h3>
          {era ? (
            <>
              <p className="yr-label">{era.label}</p>
              {era.summary ? <p className="yr-sum">{era.summary}</p> : null}
            </>
          ) : null}
        </header>
        <div className="yr-evs">
          {(['l', 'r'] as const).map((lane) => {
            const items = list.map((e, n) => ({ e, n })).filter(({ e }) => (HIST_CATS[str(e.category)]?.lane || 'r') === lane);
            return items.length ? (
              <ol key={lane} className={`yr-lane yr-lane--${lane}`} aria-label={lane === 'l' ? '国内' : '国際・Pacific・その他'}>
                {items.map(({ e, n }) => row(e, n))}
              </ol>
            ) : (
              <div key={lane} className={`yr-lane yr-lane--${lane}`} aria-hidden="true" />
            );
          })}
        </div>
      </section>
    );
  });

  const nowY = Number(str(H.as_of).slice(0, 4)) || 0;
  const ynav = (
    <nav className="ynav" aria-label="年へ移動">
      <div className="wrap ynav-bar">
        <span className="ynav-k en" aria-hidden="true">Jump</span>
        <ol className="ynav-list">
          {years.map((y) => (
            <li key={y}>
              <a className={`ynav-a${y === nowY ? ' is-now' : ''}`} href={`#y${y}`} title={y === nowY ? '今年' : undefined}>{y}</a>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
  const chips = (
    <div className="chips hist-chips" data-filter-group="hist-tl" role="group" aria-label="出来事の種類で絞り込む" hidden>
      {HIST_FILTERS.map(([k, l]) => (
        <button key={k} type="button" className="chip" data-filter={k} aria-pressed={k ? 'false' : 'true'}>{l}</button>
      ))}
    </div>
  );

  return (
    <SiteShell ctx={ctx} current="japan" solidHead>
      {top}
      <div className="hist">
        {ynav}
        <Section
          id="timeline"
          tone="dark"
          cls="sec--hist"
          head={<SecHead id="timeline" kicker="Timeline" en="Year by Year" jp="年ごとのあゆみ" lead={`${evs.length}の出来事でたどる${years.length}年。赤いカードが歴史を動かした瞬間です。`} />}
        >
          {chips}
          <div className="tl2-lanes" aria-hidden="true"><span>国内</span><span>国際・Pacific</span></div>
          <div className="tl2" id="hist-tl">{blocks}</div>
        </Section>
      </div>
      <Section id="next" tone="cream" cls="sec--tight" head={<SecHead id="next" kicker="Next Chapter" en="Write the Next" jp="次の1ページは、日本予選から。" />}>
        <div className="btns rv">
          <Link className="btn btn--solid" href="/japan">日本予選を見る <Arrow /></Link>
          <Link className="btn" href="/teams/japan">日本チーム</Link>
        </div>
      </Section>
    </SiteShell>
  );
}
