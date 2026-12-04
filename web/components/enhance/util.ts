// Shared helpers for the progressive-enhancement hooks (port of assets/js/site.js).
export const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T[] =>
  Array.prototype.slice.call(root.querySelectorAll(sel));

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Collects teardown functions so each hook can return one cleanup. */
export function disposer() {
  const fns: (() => void)[] = [];
  return {
    add(fn: () => void) {
      fns.push(fn);
    },
    on<K extends keyof WindowEventMap>(target: Window, type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions): void;
    on(target: EventTarget, type: string, fn: (e: Event) => void, opts?: AddEventListenerOptions): void;
    on(target: EventTarget, type: string, fn: (e: Event) => void, opts?: AddEventListenerOptions) {
      target.addEventListener(type, fn, opts);
      fns.push(() => target.removeEventListener(type, fn, opts));
    },
    run() {
      while (fns.length) fns.pop()!();
    },
  };
}
