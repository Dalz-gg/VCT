// Match grids for the schedule / results pages and the tournament tabs (server components).
import type { ReactNode } from 'react';
import { dayTab, groupByDay } from '@/lib/live/group';
import { dayLabel, jstDay } from '@/lib/live/time';
import type { MatchView } from '@/lib/live/view';
import { LiveTabs } from './LiveTabs';
import { MatchCard } from './MatchCard';

export function MatchGrid({ list, now, showDate = false, showTournament = true }: { list: MatchView[]; now: number; showDate?: boolean; showTournament?: boolean }) {
  return (
    <div className="mgrid">
      {list.map((m, i) => (
        <MatchCard key={m.id} m={m} now={now} showDate={showDate} showTournament={showTournament} d={Math.min(i, 8)} cls="ld-card" />
      ))}
    </div>
  );
}

const todayKey = (now: number) => jstDay(new Date(now).toISOString());

/** Heading for a day group: 「今日 12月7日(月)」. */
export function dayHeading(key: string, now: number, first?: MatchView): ReactNode {
  if (key === 'tbd') return '日程未定';
  const t = dayTab(key, todayKey(now));
  return (
    <>
      {t.rel ? <b className="dg-rel">{t.rel}</b> : null}
      {dayLabel(first?.start)}
    </>
  );
}

/** Date-grouped grids (results, tournament tabs). data-group lets the tournament filter hide empty days. */
export function DayGroups({ list, now, showTournament = true, startIdx = 0 }: { list: MatchView[]; now: number; showTournament?: boolean; startIdx?: number }) {
  return (
    <>
      {groupByDay(list, (m) => m.start).map((g, i) => (
        <section key={g.key} className="dg" data-group="" aria-labelledby={`dg-${g.key}-${startIdx + i}`}>
          <h3 className="dg-h" id={`dg-${g.key}-${startIdx + i}`}>
            {dayHeading(g.key, now, g.items[0])}
            <span className="dg-n">{g.items.length}試合</span>
          </h3>
          <MatchGrid list={g.items} now={now} showTournament={showTournament} />
        </section>
      ))}
    </>
  );
}

/** Upcoming by day as horizontal day tabs (今日 / 明日 / 12/9 …). */
export function DayTabs({ list, now, sticky = true }: { list: MatchView[]; now: number; sticky?: boolean }) {
  const today = todayKey(now);
  const days = groupByDay(list, (m) => m.start);
  return (
    <LiveTabs
      variant="chips"
      sticky={sticky}
      label="日付"
      items={days.map((g) => {
        const t = dayTab(g.key, today);
        return {
          id: `d-${g.key}`,
          label: (
            <>
              <span className="dt-rel">{t.rel || t.dow}</span>
              {t.date ? <span className="dt-date">{t.date}</span> : null}
            </>
          ),
          badge: g.items.length,
          title: g.key === 'tbd' ? '日程未定' : `${t.rel ? `${t.rel} ` : ''}${dayLabel(g.items[0].start)}`,
          live: g.items.some((m) => m.status === 'live'),
          tokens: [...new Set(g.items.map((m) => m.tournament?.slug || 'none'))].join(' '),
        };
      })}
    >
      {days.map((g) => (
        <div key={g.key}>
          <MatchGrid list={g.items} now={now} showDate={g.key === 'tbd'} />
          <p className="flt-none">この日は、選んだ大会の試合はありません。</p>
        </div>
      ))}
    </LiveTabs>
  );
}

/** Filter options: tournaments of the listed matches with counts. */
export function filterOptions(list: MatchView[]) {
  const map = new Map<string, { slug: string; name: string; n: number }>();
  for (const m of list) {
    if (!m.tournament) continue;
    const o = map.get(m.tournament.slug);
    if (o) o.n++;
    else map.set(m.tournament.slug, { slug: m.tournament.slug, name: m.tournament.name, n: 1 });
  }
  return [...map.values()];
}
