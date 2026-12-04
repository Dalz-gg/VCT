import { useEffect } from 'react';
import { $$, disposer, prefersReducedMotion } from './util';

/**
 * Sub-nav: keeps the current item visible in the horizontal list (mobile).
 * Format page (one page, 5 chapters): scroll-spy marks the chapter being read, updates「02 / 05」,
 * the bar and the header location. A chapter link marks its chapter at once.
 */
export function useSubnav(key: string) {
  useEffect(() => {
    const d = disposer();
    const reduce = prefersReducedMotion();
    const subList = document.querySelector<HTMLElement>('.subnav-list');
    if (subList) {
      const curItem = subList.querySelector<HTMLElement>('.subnav-leaf') || subList.querySelector<HTMLElement>('.is-cur');
      if (curItem && subList.scrollWidth > subList.clientWidth) {
        const li = (curItem.closest('li') as HTMLElement) || curItem;
        const left = li.offsetLeft - subList.offsetLeft;
        const target = left + li.offsetWidth - subList.clientWidth + 32;
        subList.scrollLeft = Math.max(0, Math.min(left - 8, target > 0 ? target : 0));
      }
    }

    const chLinks = $$<HTMLAnchorElement>('[data-chapter-link]');
    const chs = chLinks.map((a) => document.getElementById((a.getAttribute('href') || '').slice(1)));
    if (chLinks.length && chs.every(Boolean)) {
      const chNum = document.querySelector('[data-chapter-num]');
      const chBars = $$('[data-chapter-prog] .prog-bar i');
      const chLabel = document.querySelector('[data-chapter-label]');
      const chList = chLinks[0].closest<HTMLElement>('.subnav-list');
      const siteHead = document.querySelector<HTMLElement>('.site-head');
      let chCur = -1;
      let chTick = false;
      let chLockUntil = 0;
      const setChapter = (i: number) => {
        if (i === chCur) return;
        chCur = i;
        chLinks.forEach((a, j) => {
          a.classList.toggle('is-cur', j === i);
          if (j === i) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        });
        if (chNum) chNum.textContent = (i < 9 ? '0' : '') + (i + 1);
        chBars.forEach((b, j) => b.classList.toggle('on', j <= i));
        const l = chLinks[i].querySelector('.subnav-l');
        if (chLabel && l) chLabel.textContent = l.textContent;
        if (chList && chList.scrollWidth > chList.clientWidth) {
          const li2 = chLinks[i].parentNode as HTMLElement;
          const to = Math.max(0, li2.offsetLeft - chList.offsetLeft - (chList.clientWidth - li2.offsetWidth) / 2);
          if (chList.scrollTo) chList.scrollTo({ left: to, behavior: reduce ? 'auto' : 'smooth' });
          else chList.scrollLeft = to;
        }
      };
      const spy = () => {
        chTick = false;
        if (Date.now() < chLockUntil) return;
        const line = (siteHead ? siteHead.offsetHeight : 100) + Math.min(160, window.innerHeight * 0.25);
        let idx = 0;
        chs.forEach((c, j) => {
          if (c!.getBoundingClientRect().top <= line) idx = j;
        });
        setChapter(idx);
      };
      d.on(window, 'scroll', () => {
        if (!chTick) {
          chTick = true;
          requestAnimationFrame(spy);
        }
      }, { passive: true });
      d.on(window, 'resize', spy);
      let t: ReturnType<typeof setTimeout> | undefined;
      d.on(document, 'click', (e) => {
        const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href*="#"]');
        if (!a || a.pathname !== location.pathname) return;
        const i = chs.findIndex((c) => '#' + c!.id === a.hash);
        if (i < 0) return;
        setChapter(i);
        chLockUntil = Date.now() + (reduce ? 0 : 900);
        clearTimeout(t);
        t = setTimeout(spy, reduce ? 0 : 950);
      });
      d.add(() => clearTimeout(t));
      spy();
    }
    return d.run;
  }, [key]);
}
