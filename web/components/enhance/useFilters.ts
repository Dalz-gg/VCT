import { useEffect } from 'react';
import { $$, disposer } from './util';

/** .chips[data-filter-group] buttons filter [data-filter-key] items ([data-filter-scope] hides when empty). */
export function useFilters(key: string) {
  useEffect(() => {
    const d = disposer();
    $$('[data-filter-group]').forEach((group) => {
      const target = document.getElementById(group.getAttribute('data-filter-group') || '');
      if (!target) return;
      group.hidden = false;
      const chips = $$('.chip', group);
      const items = $$('[data-filter-key]', target);
      chips.forEach((c) => {
        d.on(c, 'click', () => {
          const v = c.getAttribute('data-filter') || '';
          chips.forEach((x) => x.setAttribute('aria-pressed', x === c ? 'true' : 'false'));
          items.forEach((it) => {
            const show = !v || it.getAttribute('data-filter-key') === v;
            it.hidden = !show;
            if (show) it.classList.add('in');
          });
          $$('[data-filter-scope]', target).forEach((sc) => {
            sc.hidden = !sc.querySelector('[data-filter-key]:not([hidden])');
            if (!sc.hidden) $$('.rv', sc).forEach((el) => el.classList.add('in'));
          });
          window.dispatchEvent(new Event('scroll'));
        });
      });
    });
    return d.run;
  }, [key]);
}
