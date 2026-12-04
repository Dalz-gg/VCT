import { useEffect } from 'react';
import { $$, disposer } from './util';

/** .tabs (anchor links + sections) → ARIA tabs. Without JS every panel is shown in order. */
export function useTabs(key: string) {
  useEffect(() => {
    const d = disposer();
    $$('.tabs').forEach((box) => {
      const list = box.querySelector<HTMLElement>('.tab-list');
      if (!list) return;
      const tabs = $$<HTMLAnchorElement>('.tab', list);
      const panels = tabs.map((t) => document.getElementById((t.getAttribute('href') || '').slice(1)));
      if (panels.some((p) => !p)) return;
      list.setAttribute('role', 'tablist');
      tabs.forEach((t, i) => {
        t.setAttribute('role', 'tab');
        t.id = t.id || 'tab-' + panels[i]!.id;
        t.setAttribute('aria-controls', panels[i]!.id);
        panels[i]!.setAttribute('role', 'tabpanel');
        panels[i]!.setAttribute('aria-labelledby', t.id);
        panels[i]!.tabIndex = 0;
      });
      const select = (i: number, focus: boolean, push: boolean) => {
        tabs.forEach((t, j) => {
          const on = i === j;
          t.setAttribute('aria-selected', on ? 'true' : 'false');
          t.tabIndex = on ? 0 : -1;
          panels[j]!.hidden = !on;
        });
        $$('.rv', panels[i]!).forEach((el) => el.classList.add('in'));
        window.dispatchEvent(new Event('resize'));
        if (focus) tabs[i].focus();
        if (push && history.replaceState) history.replaceState(history.state, '', '#' + panels[i]!.id);
      };
      tabs.forEach((t, i) => {
        d.on(t, 'click', (e) => {
          e.preventDefault();
          select(i, false, true);
        });
        d.on(t, 'keydown', (ev) => {
          const e = ev as KeyboardEvent;
          let n: number | null = null;
          if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
          if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
          if (e.key === 'Home') n = 0;
          if (e.key === 'End') n = tabs.length - 1;
          if (n !== null) {
            e.preventDefault();
            select(n, true, true);
          }
        });
      });
      const start = panels.findIndex((p) => '#' + p!.id === location.hash);
      box.classList.add('is-ready');
      select(start >= 0 ? start : 0, false, false);
    });
    return d.run;
  }, [key]);
}
