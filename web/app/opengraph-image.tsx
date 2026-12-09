// Default share image for every page without its own (LINE / Discord / X previews).
/* eslint-disable @next/next/no-img-element */
import { brand, C, EN, Frame, OG_SIZE, OG_TYPE, render } from '@/lib/og/card';

export const alt = 'VCT FAN — VCTをもっと気軽に。もっと楽しく。';
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default async function Image() {
  const b = await brand().catch(() => null);
  return render(
    <Frame kicker="VALORANT CHAMPIONS TOUR" foot={<span>VALORANT の世界大会 VCT の非公式ファンサイト</span>}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontFamily: EN, fontSize: 120, lineHeight: 1, letterSpacing: 2 }}>
            VCT FAN<span style={{ color: C.red, marginLeft: 22 }}>JP</span>
          </div>
          <div style={{ display: 'flex', fontSize: 50, marginTop: 30 }}>VCTをもっと気軽に。</div>
          <div style={{ display: 'flex', fontSize: 50, marginTop: 6 }}>もっと楽しく。</div>
        </div>
        {b ? <img src={b.emblem} width={250} height={250} alt="" style={{ marginRight: 40 }} /> : null}
      </div>
    </Frame>,
  );
}
