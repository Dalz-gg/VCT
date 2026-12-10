import type { NextConfig } from 'next';

// Old static-site URLs (GitHub Pages, *.html) keep working: they redirect to the new routes.
const CHAPTERS = ['overview', 'season', 'events', 'rules', 'glossary'];

const nextConfig: NextConfig = {
  // Share images (opengraph-image.tsx) read the bundled fonts / brand SVGs and local team / tournament logos from disk.
  outputFileTracingIncludes: {
    'opengraph-image': ['./lib/og/**/*', './public/assets/img/teams/**/*.{png,jpg,jpeg,svg}', './public/assets/img/tournaments/*.{png,jpg,jpeg}'],
  },
  // Cache Components is off on purpose for P0: every page is fully static (generateStaticParams),
  // and keeping previous routes mounted (<Activity>) would duplicate in-page anchor ids (#season …).
  async redirects() {
    return [
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/format.html', destination: '/format', permanent: true },
      { source: '/japan.html', destination: '/japan', permanent: true },
      { source: '/news.html', destination: '/news', permanent: true },
      { source: '/format/index.html', destination: '/format', permanent: true },
      ...CHAPTERS.flatMap((c) => [
        { source: `/format/${c}.html`, destination: `/format#${c}`, permanent: true },
        { source: `/format/${c}`, destination: `/format#${c}`, permanent: true },
      ]),
      { source: '/teams/index.html', destination: '/teams', permanent: true },
      { source: '/teams/:slug([a-z0-9-]+)\\.html', destination: '/teams/:slug', permanent: true },
      { source: '/japan/index.html', destination: '/japan', permanent: true },
      { source: '/japan/history.html', destination: '/japan/history', permanent: true },
      { source: '/news/index.html', destination: '/news', permanent: true },
      { source: '/news/:id([a-z0-9-]+)\\.html', destination: '/news/:id', permanent: true },
    ];
  },
};

export default nextConfig;
