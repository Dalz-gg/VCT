import { useEffect } from 'react';
import { $$, disposer, prefersReducedMotion } from './util';

/** [data-parallax] drifts down slightly while the page scrolls past it (HOME hero). Off under reduced motion. */
export function useParallax(key: string) {
  useEffect(() => {
    const els = $$('[data-parallax]');
    if (!els.length || prefersReducedMotion()) return;
    const d = disposer();
    let tick = false;
    const update = () => {
      tick = false;
      const y = window.scrollY;
      if (y > (window.innerHeight || 800) * 1.2) return;
      els.forEach((el) => el.style.setProperty('--py', `${Math.round(y * 0.22)}px`));
    };
    d.on(window, 'scroll', () => {
      if (tick) return;
      tick = true;
      requestAnimationFrame(update);
    }, { passive: true });
    update();
    d.add(() => els.forEach((el) => el.style.removeProperty('--py')));
    return () => d.run();
  }, [key]);
}
