// Format: one page, 5 chapters (#overview #season #points #events #rules) — formatPage()
// The season map, the points section, the event tabs and the 2026/2027 switch are small client widgets
// (components/format/*); everything else is static. Rebuilt for the 2027 format + Championship Points.
import type { Metadata } from 'next';
import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { SiteShell } from '@/components/layout/SiteShell';
import { EventTabs } from '@/components/format/EventTabs';
import { PointsLab } from '@/components/format/PointsLab';
import { SeasonMap } from '@/components/format/SeasonMap';
import { YearSwitch } from '@/components/format/YearSwitch';
import { Arrow, Chevron, More, Silhouette, SoonPanel, Status } from '@/components/ui/primitives';
import { Hero, Section } from '@/components/ui/sections';
import { getFormat, getSiteData } from '@/lib/data';
import { FORMAT_CHAPTERS } from '@/lib/nav';
import { PageCtx } from '@/lib/page';
import { arr, pad2, route, str, sv } from '@/lib/site';
import type { Format, FormatEvent } from '@/lib/types';

export const metadata: Metadata = {
  title: '大会システム',
  description: 'VCT 2027の大会システムを1ページで。シーズンマップ、Championship Points、大会の種類、出場ルートと用語集。',
};

// 「開催中」 on the season map follows the date (the client also re-checks it).
export const revalidate = 3600;

/** Horizontal bars (amounts). --w = length, [data-count] counts up */
function Bars({ items, pre = '', post = '' }: { items: { label: string; value: number }[]; pre?: string; post?: string }) {
  const max = Math.max(1, ...items.map((x) => x.value));
  return (
    <ul className="bars">
      {items.map((x, i) => (
        <li key={i} className="bar rv" style={sv({ '--d': i, '--w': `${((x.value / max) * 100).toFixed(1)}%` })}>
          <span className="bar-label">{x.label}</span>
          <span className="bar-track" aria-hidden="true"><span className="bar-fill" /></span>
          <span className="bar-num">
            {pre}
            <span data-count={x.value}>{x.value}</span>
            {/^[A-Za-z]+$/.test(post) ? post : <small>{post}</small>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Accordion row (glossary / FAQ) */
const Acc = ({ sum, body, i = 0 }: { sum: ReactNode; body: ReactNode; i?: number }) => (
  <details className="acc rv" style={sv({ '--d': i % 4 })}>
    <summary>
      {sum}
      <span className="acc-ic" aria-hidden="true"><Chevron /></span>
    </summary>
    <div className="more-body">{body}</div>
  </details>
);

const BlkHead = ({ id, kicker, jp, lead }: { id: string; kicker: string; jp: string; lead?: ReactNode }) => (
  <header className="blk-head rv">
    <span className="kicker">{kicker}</span>
    <h3 className="blk-title" id={`${id}-h`}>{jp}</h3>
    {lead ? <p className="blk-lead">{lead}</p> : null}
  </header>
);
/** A block in a chapter. head = null when the chapter has a single block (the chapter heading is used). */
const Blk = ({ id, head, cls = '', children }: { id: string; head: { kicker: string; jp: string; lead?: ReactNode } | null; cls?: string; children: ReactNode }) => (
  <div className={`blk${cls ? ` ${cls}` : ''}`} id={id} aria-labelledby={head ? `${id}-h` : undefined}>
    {head ? <BlkHead id={id} {...head} /> : null}
    {children}
  </div>
);

type Tone = 'cream' | 'dark' | 'surface';
function Chapter({ id, n, total, tone, en, jp, lead, children }: {
  id: string; n: number; total: number; tone: Tone; en: string; jp: string; lead: string; children: ReactNode;
}) {
  return (
    <section className={`sec sec--${tone} chap chap--fx`} id={id} aria-labelledby={`${id}-h`} data-chapter={n}>
      <div className="wrap">
        <header className="chap-head rv">
          <p className="chap-num en" aria-hidden="true">
            Chapter <b>{pad2(n)}</b>
            <span className="chap-of">/ {pad2(total)}</span>
          </p>
          <h2 className="chap-title" id={`${id}-h`}>
            <span className="sr-only">第{n}章 </span>
            {jp}
          </h2>
          <span className="chap-en en" aria-hidden="true">{en}</span>
          {lead ? <p className="chap-lead">{lead}</p> : null}
        </header>
        {children}
      </div>
    </section>
  );
}

const TONES: Record<string, Tone> = { overview: 'cream', season: 'dark', points: 'surface', events: 'cream', rules: 'dark' };

export default async function FormatPage() {
  const [site, fmt] = await Promise.all([getSiteData(), getFormat()]);
  const ctx = new PageCtx('/format', site);
  ctx.src(fmt?.sources);
  ctx.asOf = str(fmt?.as_of);
  ctx.src(fmt?.date_sources);
  ctx.src(fmt?.points_sources);
  const img = ctx.siteImg('champions-la-2023');
  const top = (
    <Hero
      variant="page"
      img={img}
      kicker="Format — 2027 Season"
      title={<>How VCT <span className="r">Works</span></>}
      catchText="予選から世界一まで、ぜんぶトーナメント。"
      lead="シーズンマップの大会を押すと、日程・出場・ポイントが開きます。"
    />
  );
  if (!fmt) {
    return (
      <SiteShell ctx={ctx} current="format">
        {top}
        <Section id="soon" tone="cream"><SoonPanel text="このページは準備中です。" /></Section>
      </SiteShell>
    );
  }
  ctx.openQ.push(...arr<string>(fmt.open_questions).map((q) => `${q}は未確定です。`));
  const r = fmt.rules || {};
  const total = FORMAT_CHAPTERS.length;
  const C = Object.fromEntries(
    FORMAT_CHAPTERS.map(([id, jp, , en], i) => [id, { id, n: i + 1, total, jp, en, tone: TONES[id] || (i % 2 ? 'dark' : 'cream') }]),
  );
  const changesList = arr<NonNullable<Format['changes']>[number]>(fmt.changes);

  // ---- 01 overview
  const changes = (
    <Blk id="changes" head={null}>
      <ol className="grid grid--3 change-grid fx-changes">
        {changesList.map((c, i) => (
          <li key={i} className="change-card rv" style={sv({ '--d': i })}>
            <span className="change-num" aria-hidden="true">{pad2(i + 1)}</span>
            <span className="change-en">{c.en}</span>
            <h4 className="change-title">{c.title}</h4>
            <p className="change-line">{c.line}</p>
          </li>
        ))}
      </ol>
      {changesList.some((c) => c.detail) ? (
        <More label="3つの変化の説明">
          <dl className="facts">
            {changesList.map((c, i) => (
              <div key={i}><dt>{c.title}</dt><dd>{c.detail || c.line}</dd></div>
            ))}
          </dl>
        </More>
      ) : null}
    </Blk>
  );
  const compare = arr<[string, string, string]>(fmt.compare).length ? (
    <Blk id="compare" head={{ kicker: '2026 ⇄ 2027', jp: '2026年との違い', lead: 'ボタンで年を切り替えられます。' }}>
      <div className="rv"><YearSwitch rows={arr<[string, string, string]>(fmt.compare)} /></div>
    </Blk>
  ) : null;

  // ---- 02 season map
  const sm = fmt.season_map;
  const imgs: Record<string, string> = {};
  for (const s of sm?.stages || []) for (const nd of s.nodes) if (nd.img && !imgs[nd.img]) {
    const x = ctx.siteImg(nd.img);
    if (x) imgs[nd.img] = x.src;
  }
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const season = sm ? (
    <Blk id="flow" head={null}>
      <SeasonMap stages={sm.stages} table={fmt.points?.table || []} imgs={imgs} today={today} note={sm.date_note} />
    </Blk>
  ) : null;

  // ---- 03 points
  const points = fmt.points ? (
    <Blk id="points-lab" head={null}>
      <PointsLab pts={fmt.points} />
    </Blk>
  ) : null;

  // ---- 04 events
  const events = (
    <Blk id="event-list" head={null}>
      <div className="rv"><EventTabs events={arr<FormatEvent>(fmt.events)} /></div>
    </Blk>
  );

  // ---- 05 rules / glossary / FAQ
  const lane = (cls: string, en: string, jp: string, steps: string[] | undefined, note = '', d = 0) => (
    <div className={`lane lane--${cls} rv`} style={sv({ '--d': d })}>
      <div className="lane-label">
        <span className="lane-en">{en}</span>
        <span className="lane-jp">{jp}</span>
      </div>
      <ol className="lane-steps">
        {arr<string>(steps).map((x, i) => (
          <li key={i} className="lane-step">{x}</li>
        ))}
      </ol>
      {note ? <p className="lane-note">{note}</p> : null}
    </div>
  );
  const goal = arr<string>(r.goal);
  const paths = (
    <Blk id="paths" head={{ kicker: 'Two Paths', jp: 'パートナーとオープン', lead: 'パートナーの保証はKickoffだけです。' }}>
      <div className="paths">
        {lane('partner', 'Partner', 'パートナー', r.partner_path, r.partner_else, 0)}
        {lane('open', 'Open', 'オープン', r.open_path, '', 1)}
        <div className="paths-goal rv" style={sv({ '--d': 2 })}>
          <span className="kicker">Goal</span>
          <p className="paths-goal-t">
            {goal.map((g, i) => (
              <Fragment key={i}>
                {i > 0 ? <span className="paths-sep" aria-hidden="true" /> : null}
                {g}
              </Fragment>
            ))}
          </p>
          <span className="paths-goal-sub">成績しだいで、どちらの道からでも。</span>
        </div>
      </div>
    </Blk>
  );
  const keep = Number(r.roster_keep) || 3;
  const size = Number(r.roster_size) || 5;
  const roster = (
    <Blk id="roster" head={{ kicker: 'Roster Rule', jp: `ロスター継続ルール(${keep}/${size})`, lead: r.roster_line || '' }}>
      <div className="keep rv">
        <div className="keep-ratio" aria-hidden="true">
          <span className="keep-big">{keep}</span>
          <span className="keep-of">/{size}</span>
        </div>
        <ol className="keep-slots" aria-label={`${size}人中${keep}人が継続`}>
          {Array.from({ length: size }, (_, i) => (
            <li key={i} className={`keep-slot${i < keep ? ' is-keep' : ''}`} style={sv({ '--d': i })}>
              <Silhouette />
              <span>{i < keep ? 'KEEP' : 'NEW'}</span>
            </li>
          ))}
        </ol>
      </div>
    </Blk>
  );
  const stip = arr<{ label: string; amount: number }>(r.stipends).filter((x) => Number(x.amount) > 0);
  const support = stip.length ? (
    <Blk id="support" head={{ kicker: 'Support', jp: '支援金', lead: r.stipend_line || '' }}>
      <Bars items={stip.map((x) => ({ label: x.label, value: Math.round(Number(x.amount) / 1000) }))} pre="$" post="K" />
    </Blk>
  ) : null;
  const regs = arr<NonNullable<NonNullable<Format['rules']>['regions']>[number]>(r.regions);
  const segRegions = regs.filter((x) => arr(x.segments).length);
  const regions = (
    <Blk id="regions" head={{ kicker: 'By Region', jp: 'Kickoff 12チームの内訳', lead: 'どの地域も12チーム。中身が少しだけ違います。' }}>
      <div className="segs">
        {segRegions.map((x, i) => (
          <div key={i} className="seg rv" style={sv({ '--d': i })}>
            <span className="seg-name">{x.region}</span>
            <div className="seg-bar" role="img" aria-label={arr<{ label: string; n: number }>(x.segments).map((sg) => `${sg.label}${sg.n}`).join('・')}>
              {arr<{ kind: string; n: number }>(x.segments).flatMap((sg, j) =>
                Array.from({ length: Number(sg.n) || 0 }, (_, k) => <i key={`${j}-${k}`} className={`seg-c seg-c--${sg.kind}`} />),
              )}
            </div>
            <span className="seg-legend">
              {arr<{ kind: string; n: number; label: string }>(x.segments).map((sg, j) => (
                <span key={j} className={`seg-k seg-k--${sg.kind}`}>{sg.label} {sg.n}</span>
              ))}
            </span>
          </div>
        ))}
      </div>
      {regs.length ? (
        <More label="地域ごとの説明">
          <dl className="facts">
            {regs.map((x, i) => (
              <div key={i}><dt>{x.region}</dt><dd>{x.text}</dd></div>
            ))}
          </dl>
        </More>
      ) : null}
    </Blk>
  );

  const gl = arr<NonNullable<Format['glossary']>[number]>(fmt.glossary).filter((g) => g && g.term);
  const fq = arr<NonNullable<Format['faq']>[number]>(fmt.faq).filter((f) => f && f.q);
  const words = (
    <Blk id="glossary" head={{ kicker: 'Glossary', jp: '用語集', lead: '言葉の行をタップすると、説明が開きます。' }}>
      <div className="acc-list">
        {gl.map((g, i) => (
          <Acc
            key={i}
            i={i}
            sum={<><span className="acc-en">{g.en || ''}</span><span className="acc-t">{g.term}</span></>}
            body={<p>{g.def} <Status s={g.status ? ctx.fact(g.term, { status: g.status }) : undefined} /></p>}
          />
        ))}
      </div>
    </Blk>
  );
  const faq = (
    <Blk id="faq" head={{ kicker: 'FAQ', jp: 'よくある質問' }}>
      <div className="acc-list">
        {fq.map((f, i) => (
          <Acc
            key={i}
            i={i}
            sum={<><span className="acc-q" aria-hidden="true">Q</span><span className="acc-t">{f.q}</span></>}
            body={
              <>
                <p>{f.a} <Status s={f.status ? ctx.fact(f.q, { status: f.status }) : undefined} /></p>
                {Array.isArray(f.link) ? (
                  <p className="acc-link">
                    <Link className="link-arrow" href={route(f.link[0])}>{f.link[1]} <Arrow /></Link>
                  </p>
                ) : null}
              </>
            }
          />
        ))}
      </div>
    </Blk>
  );

  return (
    <SiteShell ctx={ctx} current="format">
      {top}
      <Chapter {...C.overview} lead="2027年、VCTはリーグ戦をやめてトーナメント中心に。">
        {changes}
        {compare}
      </Chapter>
      <Chapter {...C.season} lead="予選 → 地域大会 → 世界大会を、1年に3回。大会を押すとくわしく見られます。">
        {season}
      </Chapter>
      <Chapter {...C.points} lead={fmt.points?.lead || ''}>
        {points}
      </Chapter>
      <Chapter {...C.events} lead="入口から世界一まで、5つの大会。">{events}</Chapter>
      <Chapter {...C.rules} lead="パートナーもオープンも、最後は成績しだい。">
        <div className="fx-rules">
          {paths}
          {roster}
          {support}
          {regions}
        </div>
        <div className="fx-words">
          {words}
          {faq}
        </div>
      </Chapter>
      {/* end of page only: the next step (the only red fill) + back to top */}
      <section className="sec sec--surface sec--end" aria-label="次に読むページ">
        <div className="wrap end-bar">
          <Link className="btn btn--solid btn--next" href="/japan">
            <span className="btn-k en">Next</span>次は：日本の今 <Arrow />
          </Link>
          <a className="link-top" href="#main">
            <span aria-hidden="true">↑</span>
            <u>ページの先頭へ</u>
          </a>
        </div>
      </section>
    </SiteShell>
  );
}
