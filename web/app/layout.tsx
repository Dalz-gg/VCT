import type { Metadata, Viewport } from 'next';
import { Anton, Noto_Sans_JP } from 'next/font/google';
import { SITE, SITE_URL, TAGLINE } from '@/lib/site';
import './styles/site.css';
import './styles/app.css';
import './styles/live.css';
import './styles/home.css';
import './styles/format.css';
import './styles/spike.css';
import './styles/community.css';
import './styles/member.css';
import './styles/blackjack.css';
import './styles/recruit.css';
// last: Next-only overrides (incl. the 2026-12 design update) win over the page styles above
import './styles/next.css';
// design renewal 2026-12-28 (look only). Remove this line to go back to the previous design.
import './styles/renewal.css';
import { Intro, INTRO_SCRIPT } from '@/components/layout/Intro';
import { NavSpike } from '@/components/spike/NavSpike';

// Same families as the static site (Google Fonts: Anton + Noto Sans JP 400/700/900), self-hosted by next/font.
// site.css reads them through --f-display / --f-jp (overridden in styles/next.css).
const anton = Anton({ weight: '400', subsets: ['latin'], display: 'swap', variable: '--font-anton' });
const noto = Noto_Sans_JP({ weight: ['400', '700', '900'], subsets: ['latin'], display: 'swap', variable: '--font-noto-jp', preload: false });

export const metadata: Metadata = {
  title: { default: `${SITE}｜${TAGLINE}`, template: `%s｜${SITE}` },
  description: 'VALORANTの世界大会VCTを、はじめての人にもひと目でわかるように紹介する非公式ファンサイトです。',
  alternates: { types: { 'application/atom+xml': [{ url: '/news/feed.xml', title: `${SITE} ニュース` }] } },
  // Absolute URLs for og:image / og:url. Production domain on Vercel, else NEXT_PUBLIC_SITE_URL, else the default.
  metadataBase: new URL(SITE_URL),
  // og:title / og:description fall back to each page's <title> / description; the image is opengraph-image.tsx.
  openGraph: { siteName: SITE, locale: 'ja_JP', type: 'website' },
  twitter: { card: 'summary_large_image' },
  // Google Search Console: set GOOGLE_SITE_VERIFICATION (the content of its <meta name="google-site-verification">) on Vercel.
  ...(process.env.GOOGLE_SITE_VERIFICATION?.trim() ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION.trim() } } : {}),
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0F1923',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // html.js is added before paint (like the static site) so .rv etc. start hidden only when JS runs.
  // html.has-intro (first page of a tab session only) shows <Intro> over the page; see components/layout/Intro.tsx.
  // has-tabbar = mobile glass tab bar on. has-subnav is derived in CSS (styles/next.css).
  return (
    <html lang="ja" data-scroll-behavior="smooth" className={`has-tabbar ${anton.variable} ${noto.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js');try{var m=/^\\/matches\\/([^/?#]+)/.exec(location.pathname);if(m&&JSON.parse(localStorage.getItem('vctfan:revealed')||'[]').indexOf(decodeURIComponent(m[1]))>-1)document.documentElement.classList.add('rv-open')}catch(e){}" }} />
        <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
        {/* Motion <Reveal> starts hidden; keep it visible without JS */}
        <noscript><style>{'.mv,.mv-i{opacity:1!important;transform:none!important}'}</style></noscript>
      </head>
      <body>
        <Intro />
        {children}
        <NavSpike />
      </body>
    </html>
  );
}
