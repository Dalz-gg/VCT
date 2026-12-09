// Share image for /champions: the six winners, oldest → newest.
import { CHAMPIONS, REGION_JA } from '@/lib/champions';
import { C, EN, Frame, OG_SIZE, OG_TYPE, render } from '@/lib/og/card';

export const alt = 'VALORANT Champions 歴代優勝チーム';
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default async function Image() {
  const list = [...CHAMPIONS].sort((a, b) => a.year - b.year);
  return render(
    <Frame kicker="CHAMPIONS" foot={<span>VALORANT Champions 歴代優勝チーム</span>}>
      <div style={{ display: 'flex', fontSize: 58, marginBottom: 34 }}>歴代チャンピオン</div>
      <div style={{ display: 'flex', flexWrap: 'wrap' }}>
        {list.map((c, i) => (
          <div
            key={c.year}
            style={{
              display: 'flex',
              alignItems: 'center',
              width: 516,
              height: 74,
              marginRight: i % 2 === 0 ? 24 : 0,
              marginBottom: 14,
              background: '#1F2933',
              borderLeft: `6px solid ${C.red}`,
              padding: '0 22px',
            }}
          >
            <span style={{ fontFamily: EN, fontSize: 34, color: C.red, width: 96 }}>{c.year}</span>
            <span style={{ fontFamily: EN, fontSize: 36, flex: 1 }}>{c.team}</span>
            <span style={{ fontSize: 22, color: C.dim }}>{REGION_JA[c.region]}</span>
          </div>
        ))}
      </div>
    </Frame>,
  );
}
