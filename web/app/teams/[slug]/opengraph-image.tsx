// Share image for a team page: logo, name, kana, region.
import { getSiteData, getTeam } from '@/lib/data';
import { teamView } from '@/lib/live/view';
import { C, clip, EN, Frame, imgSrc, LogoTile, OG_SIZE, OG_TYPE, render, Tag } from '@/lib/og/card';

export const alt = 'VCT FAN のチーム紹介';
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const [site, t] = await Promise.all([getSiteData(), getTeam(slug)]);
  const v = teamView(site, t ? slug : null, t?.name || null);
  const logo = await imgSrc(v.logo);
  const name = clip(t?.name || 'チーム', 24);
  return render(
    <Frame kicker="TEAM">
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <LogoTile src={logo} short={v.short} size={250} />
        <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 56, maxWidth: 720 }}>
          {t?.region ? (
            <div style={{ display: 'flex', marginBottom: 22 }}>
              <Tag solid={false}>{t.region}</Tag>
            </div>
          ) : null}
          <div style={{ display: 'flex', fontFamily: /^[\x20-\x7E]+$/.test(name) ? EN : undefined, fontSize: name.length > 14 ? 62 : 84, lineHeight: 1.1 }}>
            {name}
          </div>
          {t?.name_kana ? <div style={{ display: 'flex', fontSize: 32, color: C.dim, marginTop: 16 }}>{t.name_kana}</div> : null}
        </div>
      </div>
    </Frame>,
  );
}
