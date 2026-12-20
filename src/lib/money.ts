/** Money helpers. All amounts are naira; rounding happens in integer kobo. */

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function toKobo(value: number): number {
  return Math.round((value + Number.EPSILON) * 100);
}

export function sumMoney(values: Iterable<number>): number {
  let kobo = 0;
  for (const value of values) kobo += toKobo(value);
  return kobo / 100;
}

export function hasKobo(value: number): boolean {
  return Math.abs(Math.round(value * 100) % 100) !== 0;
}

const NUMBER_FORMAT = new Intl.NumberFormat('en-NG', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatNumber(value: number, decimals: 'auto' | 'always' | 'none' = 'auto'): string {
  const safe = Number.isFinite(value) ? value : 0;
  const fractionDigits = decimals === 'always' ? 2 : decimals === 'none' ? 0 : hasKobo(safe) ? 2 : 0;
  return new Intl.NumberFormat('en-NG', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(safe);
}

export function formatNaira(
  value: number,
  options: { decimals?: 'auto' | 'always' | 'none'; sign?: boolean } = {},
): string {
  const safe = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(safe);
  const body = formatNumber(abs, options.decimals ?? 'auto');
  const sign = safe < 0 ? '−' : options.sign ? '+' : '';
  return `${sign}₦${body}`;
}

/** Compact money for tight chart ticks. Always keep the exact value in accessible text. */
export function compactNaira(value: number): string {
  const safe = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (safe >= 1_000_000_000) return `${sign}₦${trimZero(safe / 1_000_000_000, 2)}b`;
  if (safe >= 1_000_000) return `${sign}₦${trimZero(safe / 1_000_000, 1)}m`;
  if (safe >= 10_000) return `${sign}₦${trimZero(safe / 1_000, 0)}k`;
  if (safe >= 1_000) return `${sign}₦${trimZero(safe / 1_000, 1)}k`;
  return `${sign}₦${formatNumber(safe, 'none')}`;
}

function trimZero(value: number, digits: number): string {
  const fixed = value.toFixed(digits);
  return fixed.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
}

/** Convert a 0-1 share into "32%" or "0.4%" when small. */
export function formatPercent(share: number, digits?: number): string {
  const safe = Number.isFinite(share) ? share : 0;
  const pct = safe * 100;
  const autoDigits = digits ?? (pct > 0 && pct < 1 ? 1 : pct < 10 && pct % 1 !== 0 ? 1 : 0);
  return `${pct.toFixed(autoDigits).replace(/\.0+$/, '')}%`;
}

/** Mask naira figures inside generated copy for sensitive shares. */
export function maskNairaText(text: string): string {
  return text.replace(/−?\+?₦\s?[\d,]+(?:\.\d+)?/g, (match) => {
    const prefix = match.startsWith('−') || match.startsWith('+') ? match[0] : '';
    return `${prefix}₦••••••`;
  });
}

export const MASKED_AMOUNT = '₦••••••';

export function maskedNaira(value: number, hideAmounts: boolean, options?: { decimals?: 'auto' | 'always' | 'none'; sign?: boolean }): string {
  return hideAmounts ? MASKED_AMOUNT : formatNaira(value, options);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function safeDivide(numerator: number, denominator: number, fallback = 0): number {
  if (!denominator || !Number.isFinite(denominator)) return fallback;
  const result = numerator / denominator;
  return Number.isFinite(result) ? result : fallback;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export { NUMBER_FORMAT };
