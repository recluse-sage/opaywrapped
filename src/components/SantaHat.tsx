import type { SVGProps } from 'react';

/**
 * Fixed festive palette for the seasonal hat. It is deliberately independent of the five
 * edition palettes so the hat stays recognisably Santa on paper, indigo and photo fields.
 */
export const SANTA_HAT_COLORS = {
  red: '#D74332',
  redDeep: '#B32E25',
  redLight: '#EE6450',
  cream: '#FFF9EE',
  ink: '#15122A',
} as const;

const CROWN_PATH =
  'M8.1 26.7C7.9 16.4 12.9 6.2 22.8 4.7C29.2 3.7 34.8 6 38 10.2C36.5 14.3 32.9 16.1 30.5 18.3C32.7 20.1 34.7 23.5 35.7 26.7Z';

/**
 * Custom vector Santa hat: red crown with a folded tip, cream fur brim and pom-pom, and a
 * crisp ink outline so the same drawing reads on light and dark editorial fields.
 * Decorative only — always hidden from assistive tech; the 46 × 36 viewBox keeps a ~1.28:1
 * footprint that tucks against the top edge of a wordmark or card.
 */
export function SantaHat({ className, style, ...rest }: Omit<SVGProps<SVGSVGElement>, 'children'>) {
  const stroke = {
    stroke: SANTA_HAT_COLORS.ink,
    strokeWidth: 2.2,
    strokeLinejoin: 'round' as const,
    strokeLinecap: 'round' as const,
  };
  return (
    <svg
      viewBox="0 0 46 36"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={['santa-hat', className].filter(Boolean).join(' ')}
      style={style}
      {...rest}
    >
      {/* Crown, flat red first so the crease and highlight sit inside the outline */}
      <path d={CROWN_PATH} fill={SANTA_HAT_COLORS.red} />
      {/* Deep red fold: wedge along the right base and a crease running down from the peak */}
      <path
        d="M30.5 18.8C32.6 20.6 34.6 23.6 35.4 26.7H33.4C32.6 23.9 31.4 21.3 29.8 18.8Z"
        fill={SANTA_HAT_COLORS.redDeep}
      />
      <path
        d="M24.6 6.3C26.7 9.4 28 12.8 28.4 16.8"
        fill="none"
        stroke={SANTA_HAT_COLORS.redDeep}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Light catch on the lit left flank */}
      <path
        d="M12.2 21.2C13.1 13.6 17 8.4 22.4 6.5C18.5 9.4 15.8 14 14.5 21.6Z"
        fill={SANTA_HAT_COLORS.redLight}
      />
      {/* Ink outline over the colour blocks */}
      <path d={CROWN_PATH} {...stroke} />
      {/* Fur brim */}
      <rect
        x="3.4"
        y="26"
        width="39.2"
        height="7.2"
        rx="3.5"
        fill={SANTA_HAT_COLORS.cream}
        {...stroke}
      />
      {/* Two short fur ticks, quiet enough to disappear at 16px without turning muddy */}
      <path
        d="M12.6 29.7H14.8M31.2 29.7H33.4"
        stroke={SANTA_HAT_COLORS.ink}
        strokeOpacity="0.28"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* Pom-pom over the folded tip */}
      <circle cx="39.3" cy="13.3" r="4.1" fill={SANTA_HAT_COLORS.cream} {...stroke} />
    </svg>
  );
}
