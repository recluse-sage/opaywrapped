import type { SVGProps } from 'react';
import { BRAND } from '../lib/brand';
import { OPAY_BAR_PATH, OPAY_LETTER_PATHS, OPAY_LOOP_PATH } from '../lib/opay-mark';
import { SantaHat } from './SantaHat';

type LogoVariant = 'official' | 'light' | 'mono';

interface OPayLogoProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  variant?: LogoVariant;
}

/** Official OPay logo geometry. `light` is for indigo fields; `mono` uses currentColor. */
export function OPayLogo({ variant = 'official', className, ...rest }: OPayLogoProps) {
  const ink = variant === 'official' ? '#210F60' : variant === 'light' ? '#F6F2E7' : 'currentColor';
  const loop = variant === 'mono' ? 'currentColor' : '#1DCF9F';
  return (
    <svg
      viewBox="0 0 85 40"
      role="img"
      aria-label="OPay"
      className={['opay-logo', className].filter(Boolean).join(' ')}
      {...rest}
    >
      {OPAY_LETTER_PATHS.map((d, index) => (
        <path key={index} d={d} fill={ink} />
      ))}
      <path d={OPAY_LOOP_PATH} fill={loop} />
      <path d={OPAY_BAR_PATH} fill={variant === 'official' ? '#210F60' : variant === 'light' ? '#F6F2E7' : 'currentColor'} />
    </svg>
  );
}

interface AuthorCreditProps {
  className?: string;
  prefix?: string;
  /** Kept for compatibility; the credit no longer repeats the domain next to the author link. */
  short?: boolean;
}

/**
 * The author credit. Clicking "Selim Abdulsalam" always opens selimabdulsalam.com
 * in a new tab.
 */
export function AuthorCredit({ className, prefix = 'by' }: AuthorCreditProps) {
  return (
    <span className={['author-credit', className].filter(Boolean).join(' ')}>
      {prefix ? <span className="author-credit__prefix">{prefix} </span> : null}
      <a
        className="author-credit__link"
        href={BRAND.creatorUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Selim Abdulsalam — open selimabdulsalam.com in a new tab"
        title="Selim Abdulsalam — selimabdulsalam.com"
      >
        Selim Abdulsalam
      </a>
    </span>
  );
}

interface BrandLockupProps {
  variant?: LogoVariant;
  className?: string;
  showEdition?: boolean;
  credit?: boolean;
}

export function BrandLockup({ variant = 'official', className, showEdition = true, credit = true }: BrandLockupProps) {
  return (
    <span className={['brand-lockup', className].filter(Boolean).join(' ')}>
      <OPayLogo variant={variant} className="brand-lockup__logo" />
      <span className="brand-lockup__slash" aria-hidden="true" />
      <span className="brand-lockup__name">
        {/* The hat is absolutely perched on the word only, so the edition mark and credit never move. */}
        <span className="brand-lockup__word">
          Wrapped
          <SantaHat className="brand-lockup__hat" />
        </span>
        {showEdition ? <span className="brand-lockup__edition">’26</span> : null}
      </span>
      {credit ? <AuthorCredit className="brand-lockup__credit" short /> : null}
    </span>
  );
}
