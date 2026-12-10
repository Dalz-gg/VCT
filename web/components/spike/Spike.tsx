'use client';
// The spike, drawn front-on in SVG (our own illustration, after the in-game device): three wedge feet with glowing
// tips, a base ring, a hexagonal body with side armour and the core channel, the flared collar with glowing
// corners, and the cap (window band + hatch + handle). The parts are separate groups so CSS can fold / unfold it:
//   state "plant"  — drops in folded (a puck), the body extends, the cap rises, the lights come on, then armed
//   state "armed"  — the core pulses and a beep ring goes out every --beat
//   state "hot"    — about to blow: white-hot, flashing fast
//   state "charge" — loader: the core fills up again and again
//   state "off"    — lights off (sealed / idle)
// tone "defused" turns the light cyan. Styles: app/styles/spike.css.
import { useId, type CSSProperties } from 'react';

export type SpikeState = 'plant' | 'armed' | 'hot' | 'charge' | 'off';

export function Spike({
  size = 120,
  state = 'armed',
  beat,
  tone = 'red',
  cls = '',
  label,
}: {
  /** height in px */
  size?: number;
  state?: SpikeState;
  /** seconds per pulse while armed */
  beat?: number;
  tone?: 'red' | 'defused';
  cls?: string;
  label?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const g = (n: string) => `spk-${n}-${id}`;
  const u = (n: string) => `url(#${g(n)})`;
  const style = { width: size * 0.6, height: size, ...(beat ? { '--beat': `${beat}s` } : {}) } as CSSProperties;
  const mirror = (pts: string) =>
    pts
      .split(' ')
      .map((p) => {
        const [x, y] = p.split(',').map(Number);
        return `${120 - x},${y}`;
      })
      .join(' ');
  const core = 'M50 88H70L66 96V146L70 154H50L54 146V96Z';
  const coreIn = 'M53 90.5H67L64 97.5V144.5L67 151.5H53L56 144.5V97.5Z';
  return (
    <svg
      className={`spk is-${state}${tone === 'defused' ? ' is-defused' : ''}${cls ? ` ${cls}` : ''}`}
      viewBox="0 0 120 200"
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      overflow="visible"
    >
      <defs>
        <linearGradient id={g('front')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5A616B" />
          <stop offset=".45" stopColor="#3E444D" />
          <stop offset="1" stopColor="#2A2E35" />
        </linearGradient>
        <linearGradient id={g('side')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1B1E23" />
          <stop offset="1" stopColor="#2E333A" />
        </linearGradient>
        <linearGradient id={g('cyl')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1E2126" />
          <stop offset=".35" stopColor="#4C535C" />
          <stop offset=".6" stopColor="#3A4048" />
          <stop offset="1" stopColor="#1A1D22" />
        </linearGradient>
        <linearGradient id={g('ring')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2A2E35" />
          <stop offset=".4" stopColor="#7A818B" />
          <stop offset=".65" stopColor="#5A616B" />
          <stop offset="1" stopColor="#24272D" />
        </linearGradient>
        <linearGradient id={g('core')} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" className="spk-c0" />
          <stop offset=".5" className="spk-c1" />
          <stop offset="1" className="spk-c0" />
        </linearGradient>
        <radialGradient id={g('bloom')} cx=".5" cy=".5" r=".5">
          <stop offset="0" className="spk-b0" />
          <stop offset="1" className="spk-b1" />
        </radialGradient>
        <clipPath id={g('fill')}>
          <rect className="spk-fill" x="40" y="88" width="40" height="66" />
        </clipPath>
      </defs>

      {/* ground: shadow, the plant dust ring, the beep ring */}
      <ellipse cx="60" cy="193" rx="46" ry="6" fill="rgba(0,0,0,.45)" />
      <ellipse className="spk-dust" cx="60" cy="190" rx="50" ry="8" />
      <ellipse className="spk-ring" cx="60" cy="190" rx="50" ry="8" />

      <g className="spk-all">
        {/* feet */}
        <g className="spk-feet">
          <polygon points="10,178 30,163 41,170 34,191 19,193" fill="#1C1F24" />
          <polygon points="30,163 41,170 34,191 31,177" fill="#30353D" />
          <polygon className="spk-led" points="10,178 17,173 20,186 15,189" />
          <polygon points={mirror('10,178 30,163 41,170 34,191 19,193')} fill="#1A1C21" />
          <polygon points={mirror('30,163 41,170 34,191 31,177')} fill="#2A2E35" />
          <polygon className="spk-led" points={mirror('10,178 17,173 20,186 15,189')} />
          <polygon points="47,175 73,175 71,192 60,199 49,192" fill="#23272D" />
          <polygon points="60,175 73,175 71,192 60,199" fill="#30353C" />
          <polygon className="spk-led" points="55.5,193.5 64.5,193.5 60,198.5" />
        </g>
        {/* base ring */}
        <g className="spk-base">
          <polygon points="23,159 97,159 101,169 93,178 27,178 19,169" fill="#262A30" />
          <polygon points="23,159 97,159 101,169 19,169" fill="#353A42" />
          <path d="M23 159H97" stroke="rgba(255,255,255,.22)" strokeWidth="1" />
          <rect x="33" y="171" width="10" height="3" fill="#15171B" />
          <rect x="55" y="171" width="10" height="3" fill="#15171B" />
          <rect x="77" y="171" width="10" height="3" fill="#15171B" />
        </g>

        {/* body: hexagonal prism, extends upward when planting */}
        <g className="spk-body">
          <polygon points="26,86 44,80 44,160 26,160" fill={u('side')} />
          <polygon points="76,80 94,86 94,160 76,160" fill="#22262B" />
          <rect x="44" y="80" width="32" height="80" fill={u('front')} />
          <path d="M47 82V158M73 82V158" stroke="rgba(255,255,255,.12)" strokeWidth="1" />
          <path d="M26 124H44M76 124H94" stroke="rgba(0,0,0,.45)" strokeWidth="1.2" />
          {/* side armour plates + clamps */}
          <polygon points="17,96 27,92 27,149 17,153" fill="#30353C" />
          <path d="M20.5 97V150M23.5 95.5V149" stroke="rgba(0,0,0,.5)" strokeWidth="1" />
          <polygon points={mirror('17,96 27,92 27,149 17,153')} fill="#262A30" />
          <path d="M99.5 97V150M96.5 95.5V149" stroke="rgba(0,0,0,.5)" strokeWidth="1" />
          <polygon points="19,86 28,83 28,92 19,95" fill="#3E444C" />
          <polygon points={mirror('19,86 28,83 28,92 19,95')} fill="#30353C" />
          <polygon className="spk-led spk-led--dim" points="17,150 27,146 27,152 17,156" />
          <polygon className="spk-led spk-led--dim" points={mirror('17,150 27,146 27,152 17,156')} />
          {/* core channel */}
          <path d={core} fill="#101215" />
          <path d={coreIn} fill="#2A0D12" />
          <path className="spk-bloom" d={coreIn} fill={u('core')} />
          <g clipPath={u('fill')}>
            <path className="spk-core" d={coreIn} fill={u('core')} />
          </g>
          <path d="M54 96L50 88M66 96L70 88M54 146L50 154M66 146L70 154" stroke="rgba(255,255,255,.12)" strokeWidth=".8" />
        </g>

        {/* upper: cap (behind) + collar; rides on top of the body */}
        <g className="spk-upper">
          <g className="spk-cap">
            <rect x="42" y="42" width="36" height="26" fill={u('cyl')} />
            <rect className="spk-win" x="46" y="46" width="28" height="12" fill={u('core')} />
            <path d="M53 46V58M60 46V58M67 46V58" stroke="rgba(16,18,21,.75)" strokeWidth="1.6" />
            <path d="M46 46H74" stroke="rgba(0,0,0,.5)" strokeWidth="1" />
            <rect x="39" y="35" width="42" height="9" fill={u('ring')} />
            <ellipse cx="60" cy="35" rx="21" ry="4.2" fill="#727983" />
            <ellipse cx="60" cy="35.2" rx="12.5" ry="2.4" fill="#262A30" />
            <path d="M50.5 35V28.5H69.5V35" fill="none" stroke="#8C939C" strokeWidth="2.6" strokeLinejoin="miter" />
            <path d="M54 28.5H66" stroke="#B4BAC1" strokeWidth="1" />
          </g>
          <g className="spk-collar">
            <polygon points="12,70 38,61.5 82,61.5 108,70 82,76 38,76" fill="#646B75" />
            <polygon points="38,61.5 82,61.5 82,76 38,76" fill="#7A818B" opacity=".55" />
            <polygon points="12,70 38,76 60,80 60,88 25,82" fill="#3A3F47" />
            <polygon points="108,70 82,76 60,80 60,88 95,82" fill="#2C3037" />
            <polygon points="25,82 60,88 95,82 93,86.5 60,93 27,86.5" fill="#1B1E22" />
            <path d="M12 70L38 61.5H82L108 70" fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="1" />
            <path d="M38 76L60 80L82 76" fill="none" stroke="rgba(255,255,255,.16)" strokeWidth="1" />
            <polygon className="spk-led" points="12,70 21,67.5 23,74 15,75.5" />
            <polygon className="spk-led" points={mirror('12,70 21,67.5 23,74 15,75.5')} />
            <polygon className="spk-led" points="55.5,84.5 64.5,84.5 60,90.5" />
          </g>
        </g>
      </g>
    </svg>
  );
}
