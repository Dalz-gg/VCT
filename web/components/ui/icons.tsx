// Small inline icons for the account / engagement UI (no emoji, inherit currentColor).
const P = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

export const IconDiscord = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="currentColor"
      d="M19.6 5.3A17 17 0 0 0 15.4 4l-.5 1a15.7 15.7 0 0 0-5.8 0L8.6 4a17 17 0 0 0-4.2 1.3C1.7 9.3 1 13.2 1.3 17a17.2 17.2 0 0 0 5.2 2.6l1.1-1.8a11 11 0 0 1-1.7-.8l.4-.3a12.2 12.2 0 0 0 11.4 0l.4.3c-.5.3-1.1.6-1.7.8l1.1 1.8a17.1 17.1 0 0 0 5.2-2.6c.4-4.4-.7-8.3-3.1-11.7zM8.5 14.7c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1zm7 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1z"
    />
  </svg>
);
export const IconYouTube = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="currentColor"
      d="M22.5 7.2a2.8 2.8 0 0 0-2-2C18.8 4.7 12 4.7 12 4.7s-6.8 0-8.5.5a2.8 2.8 0 0 0-2 2C1 8.9 1 12 1 12s0 3.1.5 4.8a2.8 2.8 0 0 0 2 2c1.7.5 8.5.5 8.5.5s6.8 0 8.5-.5a2.8 2.8 0 0 0 2-2c.5-1.7.5-4.8.5-4.8s0-3.1-.5-4.8zM9.8 15.1V8.9l5.7 3.1z"
    />
  </svg>
);
export const IconHeart = ({ filled = false }: { filled?: boolean }) => (
  <svg {...P} fill={filled ? 'currentColor' : 'none'}>
    <path d="M12 20s-7.5-4.6-9-9.3C2 7.4 4.2 4.5 7.3 4.5c2 0 3.5 1.1 4.7 2.8 1.2-1.7 2.7-2.8 4.7-2.8 3.1 0 5.3 2.9 4.3 6.2C19.5 15.4 12 20 12 20z" />
  </svg>
);
export const IconThumb = ({ filled = false }: { filled?: boolean }) => (
  <svg {...P} fill={filled ? 'currentColor' : 'none'}>
    <path d="M7.5 10.5V20H4v-9.5zM7.5 10.5l3.6-6.3c1.4 0 2.4 1.1 2.1 2.5l-.7 3.3h5.8c1.3 0 2.2 1.2 1.9 2.4l-1.6 6.2c-.3 1-1.1 1.4-2 1.4H7.5" />
  </svg>
);
export const IconReply = () => (
  <svg {...P}>
    <path d="M9.5 6 4 11.5 9.5 17M4.5 11.5H14c3.3 0 6 2.6 6 6V19" />
  </svg>
);
export const IconFlag = () => (
  <svg {...P}>
    <path d="M5 21V4M5 4.5h11l-2 4 2 4H5" />
  </svg>
);
export const IconChevronDown = () => (
  <svg {...P} width={14} height={14}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);
export const IconComment = () => (
  <svg {...P} strokeLinejoin="miter">
    <path d="M4 4.5h16v11.5H10l-6 4.5z" />
  </svg>
);
export const IconLink = ({ size = 18 }: { size?: number }) => (
  <svg {...P} width={size} height={size}>
    <path d="M10 14a4 4 0 0 0 5.66 0l3.17-3.17a4 4 0 0 0-5.66-5.66l-1.1 1.1" />
    <path d="M14 10a4 4 0 0 0-5.66 0l-3.17 3.17a4 4 0 0 0 5.66 5.66l1.1-1.1" />
  </svg>
);
export const IconCheck = ({ size = 18 }: { size?: number }) => (
  <svg {...P} width={size} height={size} strokeWidth={2.2}>
    <path d="M5 12.5 9.5 17 19 7" />
  </svg>
);
