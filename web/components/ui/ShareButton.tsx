'use client';
// 「共有」 button (link icon). On phones / tablets with the Web Share API it opens the OS share sheet
// (LINE, Discord, X …); elsewhere it copies the page URL and shows 「リンクをコピーしました」 for a moment.
// The shared URL is the page itself without query / hash, so link previews use the page's OG image.
import { useEffect, useRef, useState } from 'react';
import { IconCheck, IconLink } from './icons';

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers / non-secure contexts: hidden textarea + execCommand.
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function ShareButton({ title, cls = '' }: { title?: string; cls?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const flash = (s: 'copied' | 'failed') => {
    setState(s);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 2200);
  };

  const onClick = async () => {
    const url = location.origin + location.pathname;
    const t = title || document.title;
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    if (touch && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: t, url });
        return;
      } catch (e) {
        if ((e as DOMException)?.name === 'AbortError') return; // closed the share sheet
      }
    }
    flash((await copy(url)) ? 'copied' : 'failed');
  };

  return (
    <span className={`share${cls ? ` ${cls}` : ''}`}>
      <button type="button" className={`btn btn--sm share-btn${state === 'copied' ? ' is-done' : ''}`} onClick={onClick} aria-label="このページを共有(リンクをコピー)">
        {state === 'copied' ? <IconCheck size={16} /> : <IconLink size={16} />}
        <span>{state === 'copied' ? 'コピーしました' : '共有'}</span>
      </button>
      <span className="share-msg" role="status" aria-live="polite">
        {state === 'copied' ? 'リンクをコピーしました' : state === 'failed' ? 'コピーできませんでした' : ''}
      </span>
    </span>
  );
}
