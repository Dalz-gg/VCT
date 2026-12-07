// YouTube / Twitch / generic icons (stream tabs, card buttons, the 「アプリで開く」 row).
export function PlatformIcon({ p }: { p: string }) {
  if (p === 'twitch')
    return (
      <svg viewBox="0 0 24 24" width={16} height={16} aria-hidden="true">
        <path fill="currentColor" d="M4.3 2 3 5.4v13.8h4.7V22h2.6l2.8-2.8h3.8l5.1-5.1V2zm15.2 11.2-2.9 2.9H12l-2.8 2.8v-2.8H5.4V3.9h14.1zM16.6 7v5.2h-1.9V7zm-5.1 0v5.2H9.6V7z" />
      </svg>
    );
  if (p === 'youtube')
    return (
      <svg viewBox="0 0 24 24" width={16} height={16} aria-hidden="true">
        <path fill="currentColor" d="M22.5 7.2a2.8 2.8 0 0 0-2-2C18.8 4.7 12 4.7 12 4.7s-6.8 0-8.5.5a2.8 2.8 0 0 0-2 2C1 8.9 1 12 1 12s0 3.1.5 4.8a2.8 2.8 0 0 0 2 2c1.7.5 8.5.5 8.5.5s6.8 0 8.5-.5a2.8 2.8 0 0 0 2-2c.5-1.7.5-4.8.5-4.8s0-3.1-.5-4.8zM9.8 15.1V8.9l5.7 3.1z" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" width={16} height={16} aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth="2" d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />
    </svg>
  );
}
