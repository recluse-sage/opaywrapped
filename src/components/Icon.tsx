import type { ReactNode, SVGProps } from 'react';

export type IconName =
  | 'arrow-right'
  | 'arrow-left'
  | 'arrow-up-right'
  | 'arrow-down-left'
  | 'upload'
  | 'download'
  | 'lock'
  | 'shield'
  | 'check'
  | 'alert'
  | 'info'
  | 'close'
  | 'share'
  | 'copy'
  | 'search'
  | 'eye'
  | 'eye-off'
  | 'file'
  | 'receipt'
  | 'calendar'
  | 'clock'
  | 'wallet'
  | 'people'
  | 'heart'
  | 'bag'
  | 'utensils'
  | 'signal'
  | 'car'
  | 'percent'
  | 'vault'
  | 'banknote'
  | 'dice'
  | 'book'
  | 'credit-card'
  | 'card'
  | 'spark'
  | 'sun'
  | 'moon'
  | 'coins'
  | 'trend'
  | 'repeat'
  | 'chevron-down'
  | 'chevron-right'
  | 'play'
  | 'pause'
  | 'music'
  | 'video'
  | 'palette'
  | 'x-social'
  | 'whatsapp'
  | 'instagram'
  | 'tiktok'
  | 'menu'
  | 'grid';

const FILLED: Partial<Record<IconName, boolean>> = {
  'x-social': true,
  'arrow-down-left': false,
  play: true,
  pause: true,
};

const ICONS: Record<Exclude<IconName, 'card'>, ReactNode> = {
  'arrow-right': <path d="M4 12h15M13 6l6 6-6 6" />,
  'arrow-left': <path d="M20 12H5M11 6l-6 6 6 6" />,
  'arrow-up-right': <path d="M7 17 17 7M8 7h9v9" />,
  'arrow-down-left': <path d="M17 7 7 17M16 17H7V8" />,
  upload: <path d="M12 16V4M7 8l5-5 5 5M4 16v4h16v-4" />,
  download: <path d="M12 4v12M7 11l5 5 5-5M4 16v4h16v-4" />,
  lock: (
    <>
      <rect x="5" y="10" width="14" height="10" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 4 6v6c0 4.4 3.4 7.5 8 9 4.6-1.5 8-4.6 8-9V6l-8-3Z" />
      <path d="m8.5 12 2.5 2.5 4.5-5" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7" />,
  alert: <path d="M12 3 2.5 20h19L12 3ZM12 9v5M12 17v.2" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.3" />
    </>
  ),
  close: <path d="M5 5l14 14M19 5 5 19" />,
  share: <path d="M12 15V3M8 7l4-4 4 4M5 11v9h14v-9" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" />
      <path d="M16 8V4H4v12h4" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.6-3.6" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  'eye-off': (
    <>
      <path d="M3 3l18 18M10.6 5.7A10.8 10.8 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a17 17 0 0 1-3.2 3.9M6.3 7.3A17.6 17.6 0 0 0 2 12s3.6 6.5 10 6.5c1.6 0 3-.4 4.3-1" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
  file: <path d="M6 3h8l4 4v14H6V3ZM14 3v4h4M9 12h6M9 16h6" />,
  receipt: (
    <>
      <path d="M5 3h14v18l-2.3-1.5L14.4 21 12 19.5 9.6 21 7.3 19.5 5 21V3Z" />
      <path d="M8.5 8h7M8.5 12h7M8.5 16h4" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </>
  ),
  wallet: (
    <>
      <path d="M3 6h16l2 3v11H3V6Z" />
      <path d="M3 10h18M16 14h3" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.5a3 3 0 0 1 0 5.5M17 14c2.4.6 4 2.8 4 6" />
    </>
  ),
  heart: <path d="M12 20s-8-4.8-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6.2-8 11-8 11Z" />,
  bag: <path d="M5 8h14l1.5 13h-17L5 8ZM8.5 8V6.5a3.5 3.5 0 0 1 7 0V8" />,
  utensils: <path d="M7 3v8M5 3v5c0 1.2 1 2 2 2s2-.8 2-2V3M7 11v10M16 3c-2 1-3 3-3 6s1 4 2 4v8M16 3v18" />,
  signal: <path d="M5 20v-4M10 20V10M15 20V6M20 20V3" />,
  car: <path d="M4 15l1.5-6h13L20 15M3 15h18v4h-3v-2H6v2H3v-4ZM7 15v-1M17 15v-1" />,
  percent: (
    <>
      <path d="M19 5 5 19" />
      <circle cx="7" cy="7" r="2.5" />
      <circle cx="17" cy="17" r="2.5" />
    </>
  ),
  vault: (
    <>
      <rect x="4" y="4" width="16" height="16" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 8v1.5M12 14.5V16M8 12h1.5M14.5 12H16" />
    </>
  ),
  banknote: (
    <>
      <rect x="3" y="6" width="18" height="12" />
      <circle cx="12" cy="12" r="3" />
      <path d="M6 9v.2M18 15v.2" />
    </>
  ),
  dice: (
    <>
      <rect x="4" y="4" width="16" height="16" />
      <path d="M8.5 8.5h.2M15.5 8.5h.2M12 12h.2M8.5 15.5h.2M15.5 15.5h.2" strokeWidth="2.4" />
    </>
  ),
  book: <path d="M4 5c3-1.5 5.5-1.5 8 0 2.5-1.5 5-1.5 8 0v14c-3-1.5-5.5-1.5-8 0-2.5-1.5-5-1.5-8 0V5ZM12 5v14" />,
  'credit-card': (
    <>
      <rect x="3" y="5" width="18" height="14" />
      <path d="M3 10h18M7 15h4" />
    </>
  ),
  spark: <path d="M12 2c.7 5.5 4.5 9.3 10 10-5.5.7-9.3 4.5-10 10-.7-5.5-4.5-9.3-10-10 5.5-.7 9.3-4.5 10-10Z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
    </>
  ),
  moon: <path d="M20 15.5A8.5 8.5 0 0 1 8.5 4a8.5 8.5 0 1 0 11.5 11.5Z" />,
  coins: (
    <>
      <ellipse cx="9" cy="7" rx="5" ry="2.5" />
      <path d="M4 7v4c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5V7M4 11v4c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5v-4M15 9.5c2.8.2 5 1.2 5 2.5v4c0 1.4-2.2 2.5-5 2.5s-5-1.1-5-2.5v-1.2" />
    </>
  ),
  trend: <path d="M3 17l6-6 4 4 8-9M15 6h6v6" />,
  repeat: <path d="M4 9a5 5 0 0 1 5-5h9l-3-3M20 15a5 5 0 0 1-5 5H6l3 3" />,
  'chevron-down': <path d="m5 9 7 7 7-7" />,
  'chevron-right': <path d="m9 5 7 7-7 7" />,
  play: <path d="M7 4v16l13-8L7 4Z" />,
  pause: <path d="M6.5 4h4v16h-4zM13.5 4h4v16h-4z" />,
  music: (
    <>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="16" r="2.5" />
    </>
  ),
  video: (
    <>
      <rect x="3" y="6" width="12" height="12" rx="1" />
      <path d="m15 10.2 6-3.2v10l-6-3.2" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1.5 0 2.4-1.1 2.4-2.4 0-.6-.2-1.1-.6-1.5-.4-.4-.6-.9-.6-1.4 0-1.2 1-2.1 2.2-2.1H17a4 4 0 0 0 4-4.1C20.6 6.2 16.7 3 12 3Z" />
      <circle cx="7.6" cy="11.2" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="9.8" cy="7.3" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="14.2" cy="6.9" r="1.05" fill="currentColor" stroke="none" />
    </>
  ),
  'x-social': <path d="M4 3h4.7l4.1 5.7L17.8 3H21l-6.6 8.1L21.4 21h-4.8l-4.5-6.3L6.2 21H3l7.1-8.8L4 3Z" />,
  whatsapp: (
    <>
      <path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.5-4.4A8.5 8.5 0 1 1 20.5 11.6Z" />
      <path d="M9 8.5c.3 3 2.4 5.2 5.5 6l1-1.6-2-1-.8.9c-1-.5-1.8-1.3-2.3-2.3l.9-.8-1-2L9 8.5Z" />
    </>
  ),
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.8" fill="currentColor" stroke="none" />
    </>
  ),
  tiktok: <path d="M14 3v11.5a4 4 0 1 1-3-3.9M14 5c1.2 2.3 3 3.5 5.5 3.7" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  grid: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />,
};

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName | string;
  size?: number;
}

export function Icon({ name, size = 24, className, ...rest }: IconProps) {
  const key = (name === 'card' ? 'credit-card' : name) as Exclude<IconName, 'card'>;
  const children = ICONS[key] ?? ICONS.spark;
  const filled = FILLED[key as IconName];
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 1.75}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
      className={['icon', className].filter(Boolean).join(' ')}
      {...rest}
    >
      {children}
    </svg>
  );
}

export function Asterisk({ size = 24, className, ...rest }: { size?: number; className?: string } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={['asterisk', className].filter(Boolean).join(' ')} {...rest}>
      <path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
    </svg>
  );
}
