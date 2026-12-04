// Atom feed of the latest 30 news (newsFeed() in scripts/build.mjs). Links are relative to /news/.
import { getNews } from '@/lib/data';
import { DISCLAIMER, SITE, SITE_JP, validDate } from '@/lib/site';

export const dynamic = 'force-static';
export const revalidate = 300;

const esc = (v: unknown) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export async function GET() {
  const news = await getNews();
  const updated = news[0]?.date || '2026-11-16';
  const t = (d: string) => `${validDate(d) ? d : updated}T00:00:00+09:00`;
  const entries = news
    .slice(0, 30)
    .map(
      (n) => `  <entry>
    <title>${esc(n.title)}</title>
    <id>tag:vct-fan-guide,2026:news/${esc(n.id)}</id>
    <link rel="alternate" type="text/html" href="${esc(n.id)}"/>
    <updated>${t(n.date)}</updated>
    <published>${t(n.date)}</published>
    <category term="${esc(n.category)}"/>
    <summary>${esc(n.summary || n.title)}</summary>
  </entry>`,
    )
    .join('\n');
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="ja">
  <title>${SITE_JP} ニュース</title>
  <subtitle>VCTと日本のVALORANTシーンのニュース(非公式ファンサイト)</subtitle>
  <id>tag:vct-fan-guide,2026:news</id>
  <link rel="alternate" type="text/html" href="./"/>
  <link rel="self" type="application/atom+xml" href="feed.xml"/>
  <updated>${t(updated)}</updated>
  <author><name>${SITE}</name></author>
  <rights>${esc(DISCLAIMER)}</rights>
${entries}
</feed>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/atom+xml; charset=utf-8' } });
}
