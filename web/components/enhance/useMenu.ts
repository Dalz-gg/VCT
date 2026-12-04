import { useEffect } from 'react';
import { $$, disposer, prefersReducedMotion } from './util';

/** <details class="menu"> → animated full-screen overlay with focus trap, Esc to close and scroll lock. */
export function useMenu(key: string) {
  useEffect(() => {
    const d = disposer();
    const reduce = prefersReducedMotion();
    const menu = document.querySelector<HTMLDetailsElement>('.menu');
    const btn = menu?.querySelector<HTMLElement>('.menu-btn');
    const panel = menu?.querySelector<HTMLElement>('.menu-panel');
    if (!menu || !btn || !panel) return;
    let closeTimer: ReturnType<typeof setTimeout> | undefined;
    let focusTimer: ReturnType<typeof setTimeout> | undefined;
    const focusables = () =>
      [btn].concat($$<HTMLElement>('a[href], button:not([disabled])', panel)).filter((el) => el.offsetParent !== null || el === btn);
    const open = () => {
      clearTimeout(closeTimer);
      menu.open = true;
      btn.setAttribute('aria-expanded', 'true');
      document.body.classList.add('menu-lock');
      requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('is-open')));
      // site map: bring "YOU ARE HERE" into view if it is below the fold
      const here = panel.querySelector('.map-item.is-here');
      if (here) {
        const r = here.getBoundingClientRect();
        if (r.bottom > window.innerHeight - 24) panel.scrollTop += r.top - window.innerHeight * 0.4;
      }
      const first = panel.querySelector<HTMLElement>('a[href]');
      if (first) focusTimer = setTimeout(() => first.focus({ preventScroll: true }), reduce ? 0 : 120);
    };
    const close = (restore = true) => {
      menu.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('menu-lock');
      closeTimer = setTimeout(() => {
        menu.open = false;
      }, reduce ? 0 : 340);
      if (restore) btn.focus({ preventScroll: true });
    };
    btn.setAttribute('aria-expanded', menu.open ? 'true' : 'false');
    d.on(btn, 'click', (e) => {
      e.preventDefault();
      if (menu.classList.contains('is-open')) close();
      else open();
    });
    d.on(document, 'keydown', (ev) => {
      const e = ev as KeyboardEvent;
      if (!menu.classList.contains('is-open')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      if (e.key === 'Tab') {
        const f = focusables();
        const i = f.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && i <= 0) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && i === f.length - 1) {
          e.preventDefault();
          f[0].focus();
        }
      }
    });
    $$('a', panel).forEach((a) => d.on(a, 'click', () => close(false)));
    d.add(() => {
      clearTimeout(closeTimer);
      clearTimeout(focusTimer);
      document.body.classList.remove('menu-lock');
      menu.classList.remove('is-open');
    });
    return d.run;
  }, [key]);
}
