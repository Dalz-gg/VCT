import { useEffect } from 'react';
import { $$, prefersReducedMotion } from './util';

/** .rv gets .in when it enters the viewport; [data-count] numbers count up once visible. */
export function useReveal(key: string) {
  useEffect(() => {
    const reduce = prefersReducedMotion();
    const cleanups: (() => void)[] = [];
    const rv = $$('.rv');
    if (reduce || !('IntersectionObserver' in window)) {
      rv.forEach((el) => el.classList.add('in'));
    } else {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            if (e.isIntersecting) {
              e.target.classList.add('in');
              io.unobserve(e.target);
            }
          });
        },
        { rootMargin: '0px 0px -6% 0px', threshold: 0.08 },
      );
      rv.forEach((el) => io.observe(el));
      cleanups.push(() => io.disconnect());
    }

    const counters = $$('[data-count]');
    if (counters.length && !reduce && 'IntersectionObserver' in window) {
      let alive = true;
      const runCount = (el: Element) => {
        const to = parseFloat(el.getAttribute('data-count') || '');
        if (isNaN(to)) return;
        const dur = 1400;
        let t0: number | null = null;
        const fmt = (v: number) => Math.round(v).toLocaleString('en-US');
        const step = (t: number) => {
          if (!alive) return;
          if (t0 === null) t0 = t;
          const p = Math.min(1, (t - t0) / dur);
          el.textContent = fmt(to * (1 - Math.pow(1 - p, 3)));
          if (p < 1) requestAnimationFrame(step);
        };
        el.textContent = '0';
        requestAnimationFrame(step);
      };
      const cio = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            if (e.isIntersecting) {
              runCount(e.target);
              cio.unobserve(e.target);
            }
          });
        },
        { threshold: 0.4 },
      );
      counters.forEach((el) => cio.observe(el));
      cleanups.push(() => {
        alive = false;
        cio.disconnect();
        // leave the final numbers in place
        counters.forEach((el) => (el.textContent = Number(el.getAttribute('data-count')).toLocaleString('en-US')));
      });
    }
    return () => cleanups.forEach((f) => f());
  }, [key]);
}
