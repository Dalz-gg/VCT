import { useEffect } from 'react';
import { disposer } from './util';

/** .site-head gets .is-scrolled after scrolling; the mobile tab bar hides while scrolling down. */
export function useHeader(key: string) {
  useEffect(() => {
    const d = disposer();
    const doc = document.documentElement;
    const head = document.querySelector('.site-head');
    if (head) {
      const onScroll = () => head.classList.toggle('is-scrolled', window.scrollY > 24);
      d.on(window, 'scroll', onScroll, { passive: true });
      onScroll();
    }
    if (doc.classList.contains('has-tabbar')) {
      let lastY = window.scrollY;
      let tick = false;
      d.on(window, 'scroll', () => {
        if (tick) return;
        tick = true;
        requestAnimationFrame(() => {
          const y = window.scrollY;
          const dy = y - lastY;
          const nearBottom = window.innerHeight + y >= document.documentElement.scrollHeight - 80;
          if (y < 80 || dy < -6 || nearBottom) doc.classList.remove('tabbar-hide');
          else if (dy > 6) doc.classList.add('tabbar-hide');
          if (Math.abs(dy) > 6) lastY = y;
          tick = false;
        });
      }, { passive: true });
      d.add(() => doc.classList.remove('tabbar-hide'));
    }
    return d.run;
  }, [key]);
}
