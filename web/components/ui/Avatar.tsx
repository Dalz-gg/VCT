// Round avatar: Discord image, or the first letter on a flat square-ish disc (anonymous / no image).
/* eslint-disable @next/next/no-img-element */
export function Avatar({ src, name, size = 32 }: { src: string | null | undefined; name: string; size?: number }) {
  const ok = !!src && /^https:\/\//.test(src);
  return ok ? (
    <img className="avatar" src={src!} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" />
  ) : (
    <span className="avatar avatar--text" style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }} aria-hidden="true">
      {[...(name || '?').trim()][0] || '?'}
    </span>
  );
}
