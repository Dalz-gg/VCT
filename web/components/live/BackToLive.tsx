// 「← LIVE」 pill shown at the top of the LIVE sub pages (schedule / results / events / a tournament).
import Link from 'next/link';

export function BackToLive({ cls = '' }: { cls?: string }) {
  return (
    <Link className={`back-live${cls ? ` ${cls}` : ''}`} href="/live" aria-label="LIVE のページに戻る">
      <span className="bl-arrow" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" /></svg>
      </span>
      <span className="bl-dot" aria-hidden="true" />
      <span className="bl-en en">LIVE</span>
      <span className="bl-jp">に戻る</span>
    </Link>
  );
}
