// Share image for a news article: category, date, headline.
import { getNewsItem } from '@/lib/data';
import { C, clip, Frame, headSize, OG_SIZE, OG_TYPE, render, Tag } from '@/lib/og/card';
import { dotDate } from '@/lib/site';

export const alt = 'VCT FAN のニュース';
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 300;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const n = await getNewsItem((await params).id);
  const title = clip(n?.title || 'ニュース', 60);
  return render(
    <Frame kicker="NEWS">
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 30 }}>
        {n?.category ? <Tag>{n.category}</Tag> : null}
        {n?.date ? <div style={{ display: 'flex', fontSize: 28, color: C.dim, marginLeft: 20 }}>{dotDate(n.date)}</div> : null}
      </div>
      <div style={{ display: 'flex', fontSize: headSize(title), lineHeight: 1.32, maxWidth: 1000 }}>{title}</div>
    </Frame>,
  );
}
