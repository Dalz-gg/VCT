import { useEffect } from 'react';
import { $$, disposer, prefersReducedMotion } from './util';

/**
 * <details class="more|acc|ev-row"> open/close height animation, and .readmore (2-line clamp +
 *「くわしく見る」, only when the text overflows). Without JS / with reduced motion they open instantly.
 */
export function useDisclosures(key: string) {
  useEffect(() => {
    const d = disposer();
    const reduce = prefersReducedMotion();
    $$<HTMLDetailsElement>('details.more, details.acc, details.ev-row').forEach((det) => {
      const sum = det.querySelector('summary');
      const body = det.querySelector<HTMLElement>('.more-body');
      if (!sum || !body || reduce || !body.animate) return;
      let anim: Animation | null = null;
      d.on(sum, 'click', (e) => {
        e.preventDefault();
        if (anim) anim.cancel();
        if (!det.open) {
          det.open = true;
          const h = body.scrollHeight;
          anim = body.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.75,.2,1)' });
          anim.onfinish = () => (anim = null);
        } else {
          const h2 = body.scrollHeight;
          anim = body.animate([{ height: h2 + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 320, easing: 'cubic-bezier(.4,0,.2,1)' });
          anim.onfinish = () => {
            det.open = false;
            anim = null;
          };
        }
      });
    });

    $$('.readmore').forEach((r) => {
      const text = r.querySelector<HTMLElement>('.readmore-text');
      const b = r.querySelector<HTMLElement>('.readmore-btn');
      if (!text || !b) return;
      text.classList.add('is-clamped');
      const check = () => {
        if (!text.classList.contains('is-clamped')) return;
        r.classList.toggle('has-more', text.scrollHeight > text.clientHeight + 2);
      };
      check();
      d.on(window, 'resize', check);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(check);
      const bl = b.querySelector('.more-t') || b;
      b.setAttribute('aria-expanded', 'false');
      d.on(b, 'click', () => {
        const clamped = text.classList.toggle('is-clamped');
        b.setAttribute('aria-expanded', clamped ? 'false' : 'true');
        bl.textContent = clamped ? 'くわしく見る' : '閉じる';
      });
    });
    return d.run;
  }, [key]);
}
