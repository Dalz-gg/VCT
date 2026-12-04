// Prev / next pages of a series section (Japan). The next page is large, with title and one line.
import Link from 'next/link';
import { MENU, type SectionKey } from '@/lib/nav';
import { pad2 } from '@/lib/site';
import { Section } from './sections';

export function PagerSeries({ path, group }: { path: string; group: SectionKey }) {
  const list = MENU.find((g) => g.key === group)?.items || [];
  const i = list.findIndex(([h]) => h === path);
  const n = list.length;
  const isLast = i === n - 1;
  const nextI = isLast ? 0 : i + 1;
  const nx = list[nextI];
  const pv = i > 0 ? list[i - 1] : null;
  return (
    <Section id="pager" tone="surface" cls="sec--pager">
      <nav className={`pager-series${pv ? '' : ' pager-series--first'}`} aria-label="前後のページ">
        {n > 1 ? (
          <Link className="pager-next" href={nx[0]}>
            <span className="pager-label en">
              {isLast ? 'Back to start ↺' : 'Next'}
              <span className="pager-step">{pad2(nextI + 1)} / {pad2(n)}</span>
            </span>
            <span className="pager-t">{nx[1]}</span>
            <span className="pager-d">{nx[3] || ''}</span>
            <span className="pager-arrow" aria-hidden="true">→</span>
          </Link>
        ) : null}
        {pv ? (
          <Link className="pager-prev" href={pv[0]}>
            <span className="pager-label en">
              ← Prev<span className="pager-step">{pad2(i)} / {pad2(n)}</span>
            </span>
            <span className="pager-t">{pv[1]}</span>
          </Link>
        ) : null}
      </nav>
    </Section>
  );
}
