// Format: one page, 5 chapters (#overview #season #events #rules #glossary) — formatPage()
/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next';
import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { SiteShell } from '@/components/layout/SiteShell';
import { Arrow, Chevron, More, Silhouette, SoonPanel, Status } from '@/components/ui/primitives';
import { Hero, Section } from '@/components/ui/sections';
import { getFormat, getSiteData } from '@/lib/data';
import { FORMAT_CHAPTERS } from '@/lib/nav';
import { PageCtx } from '@/lib/page';
import { arr, pad2, route, str, sv } from '@/lib/site';
import type { FlowKind, Format, FormatEvent, FormatStep } from '@/lib/types';

export const metadata: Metadata = {
  title: '大会システム',
  description: 'VCT 2027の大会システムを1ページで。概要・1年の流れ・大会の種類・ルールと支援金・用語集の5章で紹介します。',
};

const KIND: Record<FlowKind, { en: string; jp: string }> = {
  online: { en: 'Online', jp: 'オンライン予選' },
  lan: { en: 'LAN', jp: '地域大会(LAN)' },
  intl: { en: 'World', jp: '世界大会' },
};
const EVENT_KIND: Record<string, FlowKind> = { open: 'online', kickoff: 'lan', cup: 'lan', masters: 'intl', champions: 'intl' };

/** Event kind mark (dot + text). online = hollow dot, LAN = filled, world = red dot + red text */
const KindMark = ({ k }: { k: string }) => (k in KIND ? <span className={`kmark kmark--${k}`}>{KIND[k as FlowKind].jp}</span> : null);

/** Open Qualifiers → Kickoff → … → Champions as a line-and-dot diagram (horizontal on PC, vertical on mobile). */
function FlowStrip({ list, cycles = [] }: { list: Format['flow']; cycles: Format['cycles'] }) {
  let cyc = 0;
  const steps = arr<NonNullable<Format['flow']>[number]>(list);
  const kinds = [...new Set(steps.map((s) => s.kind))].filter((k) => k in KIND);
  return (
    <div className="flow-wrap rv">
      <ol className="flow" aria-label="2027年の大会の流れ(左から順に)">
        {steps.map((s, i) => {
          const startCycle = i === 0 || steps[i - 1].kind === 'intl';
          const c = startCycle ? arr<NonNullable<Format['cycles']>[number]>(cycles)[cyc++] : null;
          return (
            <li key={i} className={`flow-step flow-step--${s.kind}${startCycle ? ' flow-step--start' : ''}`} style={sv({ '--d': i })}>
              {startCycle ? (
                <span className="flow-cyc">
                  Cycle {cyc}
                  {c?.line ? <small>{c.line}</small> : null}
                </span>
              ) : null}
              <span className="flow-dot" aria-hidden="true" />
              <span className="flow-txt">
                <span className="flow-en">{s.en}</span>
                <span className="flow-jp">{s.jp}</span>
                {s.kind === 'intl' ? <span className="flow-tag">世界大会</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="flow-legend" aria-label="点の意味">
        {kinds.map((k) => (
          <KindMark key={k} k={k} />
        ))}
      </p>
    </div>
  );
}

/** 2026 / 2027 comparison table (stacks on mobile) */
const CmpTable = ({ rows }: { rows: Format['compare'] }) => (
  <div className="cmp" role="table" aria-label="2026年と2027年の比較">
    <div className="cmp-row cmp-row--head" role="row">
      <span role="columnheader">項目</span>
      <span role="columnheader">2026</span>
      <span role="columnheader">2027</span>
    </div>
    {arr<[string, string, string]>(rows).map(([k, a, b], i) => (
      <div key={i} className="cmp-row" role="row">
        <span className="cmp-k" role="rowheader">{k}</span>
        <span className="cmp-a" role="cell" data-y="2026">{a}</span>
        <span className="cmp-b" role="cell" data-y="2027">{b}</span>
      </div>
    ))}
  </div>
);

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
const Blk = ({ id, head, children }: { id: string; head: { kicker: string; jp: string; lead?: ReactNode } | null; children: ReactNode }) => (
  <div className="blk" id={id} aria-labelledby={head ? `${id}-h` : undefined}>
    {head ? <BlkHead id={id} {...head} /> : null}
    {children}
  </div>
);

function Chapter({ id, n, total, tone, en, jp, lead, children }: {
  id: string; n: number; total: number; tone: 'cream' | 'dark'; en: string; jp: string; lead: string; children: ReactNode;
}) {
  return (
    <section className={`sec sec--${tone} chap`} id={id} aria-labelledby={`${id}-h`} data-chapter={n}>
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

export default async function FormatPage() {
  const [site, fmt] = await Promise.all([getSiteData(), getFormat()]);
  const ctx = new PageCtx('/format', site);
  ctx.src(fmt?.sources);
  ctx.asOf = str(fmt?.as_of);
  ctx.src(fmt?.date_sources);
  const img = ctx.siteImg('champions-la-2023');
  const top = (
    <Hero
      variant="page"
      img={img}
      kicker="Format — 2027 Season"
      title={<>How VCT <span className="r">Works</span></>}
      catchText="2027年、VCTはトーナメント中心に。"
      lead={`${FORMAT_CHAPTERS.length}つの章で、1ページにまとめました。上から順に読めば全体がわかります。`}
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
  const n = fmt.numbers || {};
  const r = fmt.rules || {};
  const total = FORMAT_CHAPTERS.length;
  const C = Object.fromEntries(
    FORMAT_CHAPTERS.map(([id, jp, , en], i) => [id, { id, n: i + 1, total, jp, en, tone: (i % 2 ? 'dark' : 'cream') as 'dark' | 'cream' }]),
  );
  const changesList = arr<NonNullable<Format['changes']>[number]>(fmt.changes);

  // ---- 01 overview
  const changes = (
    <Blk id="changes" head={{ kicker: "What's New", jp: '2027年の3つの変化' }}>
      <ol className="grid grid--3 change-grid">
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
  const vs = (label: string, a: ReactNode, b: ReactNode, d: number) => (
    <div className="vs rv" style={sv({ '--d': d })}>
      <span className="vs-label">{label}</span>
      <span className="vs-row">
        <span className="vs-y">2026</span>
        <span className="vs-a">{a}</span>
        <span className="vs-line" aria-hidden="true" />
        <span className="vs-y vs-y--now">2027</span>
        <span className="vs-b">{b}</span>
      </span>
    </div>
  );
  const compare = (
    <Blk id="compare" head={{ kicker: '2026 → 2027', jp: '2026年との違い', lead: 'パートナーは減り、地域リーグはトーナメントに。' }}>
      <div className="grid grid--2 vs-grid">
        {vs('1地域のパートナー', n.partners_2026 ?? 10, n.partners_per_region ?? 8, 0)}
        {vs('地域の大会', 'Stage', 'Cup', 1)}
      </div>
      {arr(fmt.compare).length ? <More label="2026年と2027年の比較表"><CmpTable rows={fmt.compare} /></More> : null}
    </Blk>
  );

  // ---- 02 season
  const flow = (
    <Blk id="flow" head={{ kicker: 'At a Glance', jp: '1年の流れ', lead: `オープン予選から世界大会までを、1年に${n.cycles || 3}回くり返します。` }}>
      <FlowStrip list={fmt.flow} cycles={fmt.cycles} />
    </Blk>
  );
  const stepCard = (s: FormatStep, key: number) => {
    const im = s.img ? ctx.siteImg(s.img) : null;
    const st = str(s.dates) === '未発表' ? undefined : ctx.fact(`${s.event}(${s.city})の日程`, { status: s.status });
    return (
      <li key={key} className={`step-card step-card--${s.kind}`}>
        <div className="slot slot--16x9">
          {im ? <img src={im.src} alt="" loading="lazy" /> : <span className="step-online" aria-hidden="true" />}
          <span className="step-cap">
            <span className="step-event">{s.event}</span>
            <span className="step-city">{s.city}</span>
          </span>
        </div>
        <p className="step-meta"><KindMark k={s.kind} /></p>
        <p className="step-date">{s.dates} <Status s={st} /></p>
      </li>
    );
  };
  const cycles = (
    <Blk id="cycles" head={{ kicker: 'Three Cycles', jp: '3つのサイクルの日程', lead: '日程は Pacific のものです。' }}>
      <ol className="cycles">
        {arr<NonNullable<Format['cycles']>[number]>(fmt.cycles).map((c) => (
          <li key={c.n} className="cycle rv">
            <div className="cycle-head">
              <span className="cycle-num" aria-hidden="true">{pad2(c.n)}</span>
              <div>
                <h4 className="cycle-en">{c.en}</h4>
                <span className="cycle-when">{c.line}</span>
              </div>
            </div>
            <ol className="cycle-steps">{arr<FormatStep>(c.steps).map(stepCard)}</ol>
          </li>
        ))}
      </ol>
      {arr(fmt.date_notes).length ? (
        <More label="日程について">
          <ul className="list-dots">
            {arr<string>(fmt.date_notes).map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </More>
      ) : null}
    </Blk>
  );
  const venues = (
    <Blk id="venues" head={{ kicker: 'Pacific Venues', jp: 'Pacificの開催地', lead: 'Kickoffはバンコク、Cup 1はマニラ、Cup 2は東京。' }}>
      <div className="grid grid--3 venue-grid">
        {arr<NonNullable<Format['pacific_venues']>[number]>(fmt.pacific_venues).map((v, i) => {
          const im = ctx.siteImg(v.img);
          const st = ctx.fact(`${v.event}(${v.city_jp})の日程`, { status: v.status });
          const home = v.city === 'Tokyo';
          return (
            <article key={i} className={`venue-card${home ? ' venue-card--home' : ''} rv`} style={sv({ '--d': i })}>
              <div className="slot venue-media">
                {im ? <img src={im.src} alt={im.alt} loading="lazy" /> : null}
                {home ? <span className="venue-flag">日本開催</span> : null}
              </div>
              <div className="venue-cap">
                <span className="venue-event">{v.event} — {v.month}</span>
                <h4 className="venue-city">{v.city}</h4>
                <span className="venue-meta">{v.city_jp}・{v.dates} <Status s={st} /></span>
              </div>
            </article>
          );
        })}
      </div>
    </Blk>
  );

  // ---- 03 events
  const eventCard = (e: FormatEvent, i: number) => {
    const kind = EVENT_KIND[e.key] || 'lan';
    const whoSt = e.who_status ? ctx.fact(`${e.en}の出場チーム数`, { status: e.who_status }) : undefined;
    const facts: [string, ReactNode][] = (
      [
        ['形式', e.format ? e.format : null],
        ['出場', <>{e.who} <Status s={whoSt} /></>],
        ['次へ', e.next ? e.next : null],
      ] as [string, ReactNode][]
    ).filter(([, v]) => v != null);
    const isNum = /^\d+$/.test(str(e.num));
    return (
      <article key={e.key} className={`event-card event-card--${kind} rv`} style={sv({ '--d': i % 2 })}>
        <div className="event-key">
          <span className="event-num" {...(isNum ? { 'data-count': e.num } : {})}>{e.num}</span>
          <span className="event-unit">{e.unit}</span>
        </div>
        <div className="event-body">
          <p className="event-kind">
            <span className="event-i en">{pad2(i + 1)}</span>
            <KindMark k={kind} />
          </p>
          <h4 className="event-name">{e.en}</h4>
          <p className="event-line">{e.line}</p>
          <More label="形式・出場・次の大会">
            <dl className="facts">
              {facts.map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
          </More>
        </div>
      </article>
    );
  };
  const events = (
    <Blk id="event-list" head={null}>
      <p className="blk-note rv">大きな数字は、その大会をひと言で表す数です。</p>
      <div className="event-list">{arr<FormatEvent>(fmt.events).map(eventCard)}</div>
    </Blk>
  );

  // ---- 04 rules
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
    <Blk id="regions" head={{ kicker: 'By Region', jp: 'Kickoff 12チームの内訳', lead: `どの地域も${n.kickoff_teams ?? 12}チーム。中身が少しだけ違います。` }}>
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

  // ---- 05 glossary / FAQ
  const gl = arr<NonNullable<Format['glossary']>[number]>(fmt.glossary).filter((g) => g && g.term);
  const fq = arr<NonNullable<Format['faq']>[number]>(fmt.faq).filter((f) => f && f.q);
  const words = (
    <Blk id="words" head={{ kicker: 'Glossary', jp: '用語集', lead: '言葉の行をタップすると、説明が開きます。' }}>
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
      <Chapter {...C.season} lead={`予選 → 地域大会 → 世界大会を、1年に${n.cycles || 3}回。`}>
        {flow}
        {cycles}
        {venues}
      </Chapter>
      <Chapter {...C.events} lead="入口から世界一まで、5つの大会。">{events}</Chapter>
      <Chapter {...C.rules} lead="パートナーもオープンも、最後は成績しだい。">
        {paths}
        {roster}
        {support}
        {regions}
      </Chapter>
      <Chapter {...C.glossary} lead="わからない言葉と、よくある質問。">
        {words}
        {faq}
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
