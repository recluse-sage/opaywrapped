import { roundMoney } from '../money';

const EMPTY_AMOUNT = /^(?:-{1,2}|–|—|n\/?a|nil|none|null|\.|-?\s*₦?\s*-+)$/i;

/**
 * Parse a money cell. Returns a signed number (negative for parentheses, a leading
 * minus or a trailing minus) or null when the cell is empty/placeholder.
 */
export function parseAmount(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? roundMoney(value) : null;
  }
  let raw = String(value).replace(/\u00a0/g, ' ').trim();
  if (!raw) return null;
  if (EMPTY_AMOUNT.test(raw)) return null;

  // Excel-style formula text or leading apostrophe
  raw = raw.replace(/^['=]/, '').trim();

  let negative = false;
  if (/^\(.*\)$/.test(raw)) {
    negative = true;
    raw = raw.slice(1, -1);
  }
  if (/^--/.test(raw)) return null; // "--200.00" is a placeholder bleeding into a value cell
  if (/^-\s*/.test(raw)) {
    negative = true;
    raw = raw.replace(/^-\s*/, '');
  }
  if (/\s*(?:dr|debit)$/i.test(raw)) {
    negative = true;
    raw = raw.replace(/\s*(?:dr|debit)$/i, '');
  }
  raw = raw.replace(/\s*(?:cr|credit)$/i, '');
  if (/-$/.test(raw)) {
    negative = true;
    raw = raw.replace(/-$/, '');
  }

  // Remove currency markers and grouping; keep digits, dot and single minus.
  raw = raw
    .replace(/₦|NGN|NGR|naira/gi, '')
    .replace(/[,\s]/g, '')
    .replace(/[^\d.\-]/g, '');

  if (!raw || raw === '-' || raw === '.' || !/\d/.test(raw)) return null;
  // If a stray dash remains after cleaning, reject ambiguous values.
  if ((raw.match(/-/g) || []).length > 0) {
    if (/^-\d+(?:\.\d+)?$/.test(raw)) negative = true;
    raw = raw.replace(/-/g, '');
  }
  if ((raw.match(/\./g) || []).length > 1) return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  return roundMoney(negative ? -parsed : parsed);
}

export function cleanText(value: unknown): string {
  if (value == null) return '';
  return String(value)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeReference(value: unknown): string {
  return cleanText(value).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function isPlaceholder(value: unknown): boolean {
  const raw = cleanText(value);
  return !raw || EMPTY_AMOUNT.test(raw);
}
