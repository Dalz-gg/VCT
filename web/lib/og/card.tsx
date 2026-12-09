// Shared pieces for the generated share images (opengraph-image.tsx): fonts, the brand logo, team logos as
// data URIs, and the VALORANT-style frame (navy, red accent, cut corners). 1200×630 PNG.
// Fonts: Noto Sans JP Bold (subset: ASCII, Latin-1, JIS X 0208 + a few symbols) and Anton, both OFL (see fonts/).
// Files are read from process.cwd(); next.config.ts traces them into the image functions.
/* eslint-disable @next/next/no-img-element */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ReactElement, ReactNode } from 'react';
import { ImageResponse } from 'next/og';
import { TAGLINE } from '@/lib/site';

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = 'image/png';

export const C = { navy: '#0F1923', navy2: '#1F2933', red: '#FF4655', cream: '#ECE8E1', dim: 'rgba(236,232,225,0.62)', line: 'rgba(236,232,225,0.18)' };
export const JP = 'NotoJP';
export const EN = 'Anton';

const ROOT = process.cwd();
const OG_DIR = join(ROOT, 'lib/og');

type Font = { name: string; data: Buffer; weight: 400 | 700; style: 'normal' };
let fontsP: Promise<Font[]> | null = null;
function fonts(): Promise<Font[]> {
  fontsP ??= Promise.all([
    readFile(join(OG_DIR, 'fonts/NotoSansJP-Bold-subset.ttf')),
    readFile(join(OG_DIR, 'fonts/Anton-Regular.ttf')),
  ]).then(([jp, en]) => [
    { name: JP, data: jp, weight: 700, style: 'normal' },
    { name: EN, data: en, weight: 400, style: 'normal' },
  ]);
  fontsP.catch(() => (fontsP = null));
  return fontsP;
}

const svgUri = (buf: Buffer) => `data:image/svg+xml;base64,${buf.toString('base64')}`;
let logoP: Promise<{ logo: string; emblem: string }> | null = null;
export function brand() {
  logoP ??= Promise.all([readFile(join(OG_DIR, 'logo.svg')), readFile(join(OG_DIR, 'emblem.svg'))]).then(([l, e]) => ({
    logo: svgUri(l),
    emblem: svgUri(e),
  }));
  logoP.catch(() => (logoP = null));
  return logoP;
}

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' };

/**
 * A team logo (TeamView.logo / assetSrc output) as a data URI the renderer can draw, or null.
 * Local "/assets/..." files are read from public/; Supabase storage URLs are fetched (short timeout).
 * WebP/AVIF/GIF are skipped (not supported by the image renderer) — the card then shows the short name.
 */
export async function imgSrc(src: string | null | undefined): Promise<string | null> {
  if (!src) return null;
  try {
    if (src.startsWith('/assets/')) {
      const rel = decodeURIComponent(src.slice(1));
      const ext = rel.split('.').pop()?.toLowerCase() || '';
      if (rel.includes('..') || !MIME[ext]) return null;
      const buf = await readFile(join(ROOT, 'public', rel));
      return `data:${MIME[ext]};base64,${buf.toString('base64')}`;
    }
    if (/^https:\/\//.test(src)) {
      const res = await fetch(src, { signal: AbortSignal.timeout(4000) });
      const type = (res.headers.get('content-type') || '').split(';')[0].trim();
      if (!res.ok || !['image/png', 'image/jpeg'].includes(type)) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 2_000_000) return null;
      return `data:${type};base64,${buf.toString('base64')}`;
    }
  } catch {
    return null;
  }
  return null;
}

/** Cuts a string to n characters (by code point) with an ellipsis. */
export function clip(s: string, n: number): string {
  const a = Array.from(s.trim());
  return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join('');
}

/** Font size for a headline so it fits in about three lines of the 1040px text column. */
export function headSize(s: string): number {
  const n = Array.from(s).length;
  return n <= 16 ? 76 : n <= 28 ? 66 : n <= 42 ? 58 : 50;
}

/** The outer frame: navy ground, faint grid lines, a cut-corner outline, the logo and a kicker, the tagline. */
export function Frame({ kicker, children, foot }: { kicker: string; children: ReactNode; foot?: ReactNode }) {
  return (
    <div style={{ width: OG_SIZE.width, height: OG_SIZE.height, display: 'flex', position: 'relative', backgroundColor: C.navy, color: C.cream, fontFamily: JP }}>
      {/* diagonal red slab, bottom right */}
      <svg width="1200" height="630" viewBox="0 0 1200 630" style={{ position: 'absolute', left: 0, top: 0 }}>
        <path d="M930 630 L1200 360 L1200 630 Z" fill={C.red} opacity="0.92" />
        <path d="M860 630 L1200 290 L1200 318 L888 630 Z" fill={C.red} opacity="0.35" />
        <path d="M60 28 L1172 28 L1172 560 L1102 602 L28 602 L28 60 Z" fill="none" stroke={C.line} strokeWidth="2" />
        <path d="M28 60 L60 28" stroke={C.red} strokeWidth="6" />
      </svg>
      <div style={{ position: 'absolute', left: 72, top: 64, width: OG_SIZE.width - 144, height: OG_SIZE.height - 120, display: 'flex', flexDirection: 'column' }}>
        <Top kicker={kicker} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>{children}</div>
        <div style={{ display: 'flex', alignItems: 'center', fontSize: 24, color: C.dim }}>
          {foot ?? <span>{TAGLINE}</span>}
        </div>
      </div>
    </div>
  );
}

function Top({ kicker }: { kicker: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <LogoSlot />
      <div style={{ display: 'flex', alignItems: 'center', fontFamily: EN, fontSize: 30, letterSpacing: 5, color: C.red }}>
        <div style={{ width: 28, height: 4, background: C.red, marginRight: 14 }} />
        {kicker}
      </div>
    </div>
  );
}

// Filled in by render() (the logo data URI is loaded async, the frame is sync JSX).
let LOGO = '';
function LogoSlot() {
  return LOGO ? <img src={LOGO} width={176} height={52} alt="" /> : <div style={{ display: 'flex', fontFamily: EN, fontSize: 40 }}>VCT FAN</div>;
}

/** Square tag (category / status) — red fill or outline. */
export function Tag({ children, solid = true }: { children: ReactNode; solid?: boolean }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        height: 44,
        padding: '0 18px',
        fontSize: 24,
        background: solid ? C.red : 'transparent',
        border: solid ? 'none' : `2px solid ${C.line}`,
        color: solid ? '#fff' : C.cream,
      }}
    >
      {children}
    </div>
  );
}

/** Team logo tile (cut corner) or the short name when there is no drawable logo. */
export function LogoTile({ src, short, size }: { src: string | null; short: string; size: number }) {
  const cut = Math.round(size * 0.14);
  return (
    <div
      style={{
        width: size,
        height: size,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: C.navy2,
        position: 'relative',
      }}
    >
      {src ? (
        <img src={src} width={Math.round(size * 0.74)} height={Math.round(size * 0.74)} style={{ objectFit: 'contain' }} alt="" />
      ) : (
        <div style={{ display: 'flex', fontFamily: EN, fontSize: Math.round(size * 0.3), color: C.cream }}>{clip(short, 4)}</div>
      )}
      <svg width={size} height={size} style={{ position: 'absolute', left: 0, top: 0 }}>
        <path d={`M0 0 L${cut} 0 L0 ${cut} Z`} fill={C.navy} />
        <path d={`M${size} ${size} L${size - cut} ${size} L${size} ${size - cut} Z`} fill={C.navy} />
      </svg>
    </div>
  );
}

/** Renders a card. */
export async function render(node: ReactNode): Promise<ImageResponse> {
  const [f, b] = await Promise.all([fonts(), brand().catch(() => null)]);
  LOGO = b?.logo || '';
  return new ImageResponse(node as ReactElement, { ...OG_SIZE, fonts: f });
}
