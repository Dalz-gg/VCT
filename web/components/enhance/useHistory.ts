import { useEffect } from 'react';
import { $$, disposer, prefersReducedMotion } from './util';

/** History page: current year in the sticky year nav + the timeline line that grows with scroll (--p). */
export function useHistoryTimeline(key: string) {
  useEffect(() => {
    const d = disposer();
    const reduce = prefersReducedMotion();
    const ynav = document.querySelector('.ynav');
    const tl2 = document.querySelector<HTMLElement>('.tl2');
    if (!ynav && !tl2) return;
    const ylinks = ynav ? $$<HTMLAnchorElement>('.ynav-a', ynav) : [];
    const ylist = ynav ? ynav.querySelector<HTMLElement>('.ynav-list') : null;
    const years = $$('.tl2 .yr');
    let curY: string | null = null;
    let tick = false;
    const setYear = (id: string | null) => {
      if (id === curY) return;
      curY = id;
      let on: HTMLAnchorElement | null = null;
      ylinks.forEach((a) => {
        const hit = a.getAttribute('href') === '#' + id;
        if (hit) {
          a.setAttribute('aria-current', 'true');
          on = a;
        } else a.removeAttribute('aria-current');
      });
      const o = on as HTMLAnchorElement | null;
      if (o && ylist && ylist.scrollWidth > ylist.clientWidth) {
        const li = o.parentNode as HTMLElement;
        const l = li.offsetLeft - ylist.offsetLeft;
        const to = Math.max(0, l - (ylist.clientWidth - o.offsetWidth) / 2);
        if (ylist.scrollTo) ylist.scrollTo({ left: to, behavior: reduce ? 'auto' : 'smooth' });
        else ylist.scrollLeft = to;
      }
    };
    const update = () => {
      tick = false;
      const vh = window.innerHeight;
      let id: string | null = null;
      years.forEach((y) => {
        if (!y.hidden && y.getBoundingClientRect().top <= vh * 0.38) id = y.id;
      });
      setYear(id);
      if (tl2 && !reduce) {
        const r = tl2.getBoundingClientRect();
        const p = r.height > 0 ? (vh * 0.62 - r.top) / r.height : 1;
        tl2.style.setProperty('--p', Math.max(0, Math.min(1, p)).toFixed(4));
      }
    };
    d.on(window, 'scroll', () => {
      if (!tick) {
        tick = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    d.on(window, 'resize', update);
    update();
    return d.run;
  }, [key]);
}
