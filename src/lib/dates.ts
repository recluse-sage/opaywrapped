/** Calendar helpers. Statement dates are calendar dates, so all maths uses UTC to avoid DST shifts. */

export const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

const DAY_MS = 86_400_000;

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function isoFromParts(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function isoToUtcMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function utcMsToIso(ms: number): string {
  const date = new Date(ms);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function dayIndexFromIso(iso: string): number {
  return Math.round(isoToUtcMs(iso) / DAY_MS);
}

export function addDaysISO(iso: string, days: number): string {
  return utcMsToIso(isoToUtcMs(iso) + days * DAY_MS);
}

export function daysBetweenISO(from: string, to: string): number {
  return Math.round((isoToUtcMs(to) - isoToUtcMs(from)) / DAY_MS) + 1;
}

export function weekdayFromISO(iso: string): number {
  return new Date(isoToUtcMs(iso)).getUTCDay();
}

export function monthKeyFromISO(iso: string): string {
  return iso.slice(0, 7);
}

export function monthKeyFromParts(year: number, monthIndex: number): string {
  return `${year}-${pad2(monthIndex + 1)}`;
}

export function parseMonthKey(key: string): { year: number; month: number } {
  const [y, m] = key.split('-').map(Number);
  return { year: y, month: (m || 1) - 1 };
}

export function monthKeysBetween(fromISO: string, toISO: string): string[] {
  const start = parseMonthKey(monthKeyFromISO(fromISO));
  const end = parseMonthKey(monthKeyFromISO(toISO));
  const keys: string[] = [];
  let year = start.year;
  let month = start.month;
  let guard = 0;
  while ((year < end.year || (year === end.year && month <= end.month)) && guard < 1200) {
    keys.push(monthKeyFromParts(year, month));
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
    guard += 1;
  }
  return keys;
}

export function formatISOShort(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_SHORT[(m || 1) - 1]} ${y}`;
}

export function formatISOLong(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_LONG[(m || 1) - 1]} ${y}`;
}

export function formatISODayMonth(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_SHORT[(m || 1) - 1]}`;
}

export function formatISOWeekday(iso: string, short = false): string {
  const index = weekdayFromISO(iso);
  return short ? WEEKDAYS_SHORT[index] : WEEKDAYS_LONG[index];
}

const MONTH_LOOKUP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function normalizeYear(year: number): number {
  if (year >= 100) return year;
  return year < 70 ? 2000 + year : 1900 + year;
}

export function parseTimeString(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = String(input).trim().toLowerCase();
  if (!raw) return null;
  const match = raw.match(/^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*(am|pm))?$/);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = Number(match[3] ?? 0);
  const meridiem = match[4];
  if (minute > 59 || second > 59) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    if (meridiem === 'pm' && hour !== 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
  } else if (hour > 23) {
    return null;
  }
  return `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;
}

function extractTime(raw: string): string | null {
  const match = raw.match(/(?:^|[\s,T•|]+)(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(am|pm))?(?=$|[\s,•|])/i);
  if (!match) return null;
  return parseTimeString(match[0].replace(/^[\s,T•|]+/, ''));
}

export interface ParsedDateTime {
  date: string;
  time: string | null;
}

/**
 * Parse the date formats found in Nigerian bank statements and spreadsheets.
 * Defaults to day-first (DD/MM/YYYY) when a numeric date is ambiguous.
 */
export function parseFlexibleDateTime(input: unknown, dayFirst = true): ParsedDateTime | null {
  if (input == null) return null;
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    const iso = isoFromParts(input.getUTCFullYear(), input.getUTCMonth() + 1, input.getUTCDate());
    if (!iso) return null;
    const hasTime = input.getUTCHours() !== 0 || input.getUTCMinutes() !== 0 || input.getUTCSeconds() !== 0;
    return {
      date: iso,
      time: hasTime ? `${pad2(input.getUTCHours())}:${pad2(input.getUTCMinutes())}:${pad2(input.getUTCSeconds())}` : null,
    };
  }
  if (typeof input === 'number') {
    // Plain numeric dates are uncommon; accept only unambiguous 8-digit YYYYMMDD.
    const str = String(Math.trunc(input));
    if (/^(19|20)\d{6}$/.test(str)) {
      return parseFlexibleDateTime(`${str.slice(0, 4)}-${str.slice(4, 6)}-${str.slice(6, 8)}`, dayFirst);
    }
    return null;
  }
  const raw = String(input).replace(/\u00a0/g, ' ').trim();
  if (!raw) return null;
  const cleaned = raw.replace(/\s+/g, ' ');

  // ISO: 2026-08-17, 2026/08/17, 2026-08-17T00:30:26
  let m = cleaned.match(
    /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s,•|]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(am|pm))?)?/i,
  );
  if (m) {
    const iso = isoFromParts(Number(m[1]), Number(m[2]), Number(m[3]));
    if (!iso) return null;
    let time: string | null = null;
    if (m[4] != null) {
      time = parseTimeString(`${m[4]}:${m[5]}${m[6] ? `:${m[6]}` : ''}${m[7] ? ` ${m[7]}` : ''}`);
    }
    return { date: iso, time: time ?? extractTime(cleaned.slice(m[0].length)) };
  }

  // Numeric day/month/year or month/day/year: 17/08/2026, 17-08-26, 8/17/2026 00:30
  m = cleaned.match(
    /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:[\s,T•|]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(am|pm))?)?/i,
  );
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const year = normalizeYear(Number(m[3]));
    let day: number;
    let month: number;
    if (a > 12 && b <= 12) {
      day = a;
      month = b;
    } else if (b > 12 && a <= 12) {
      month = a;
      day = b;
    } else if (dayFirst) {
      day = a;
      month = b;
    } else {
      month = a;
      day = b;
    }
    const iso = isoFromParts(year, month, day);
    if (!iso) return null;
    let time: string | null = null;
    if (m[4] != null) {
      time = parseTimeString(`${m[4]}:${m[5]}${m[6] ? `:${m[6]}` : ''}${m[7] ? ` ${m[7]}` : ''}`);
    }
    return { date: iso, time: time ?? extractTime(cleaned.slice(m[0].length)) };
  }

  // Day Month Year: 17 Aug 2026, 17th August, 2026 00:30:26
  m = cleaned.match(
    /^(\d{1,2})(?:st|nd|rd|th)?[\s\-./]+([A-Za-z]{3,9})[\s\-.,/]+(\d{2,4})(?:[\s,T•|]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(am|pm))?)?/i,
  );
  if (m) {
    const month = MONTH_LOOKUP[m[2].toLowerCase()];
    if (!month) return null;
    const iso = isoFromParts(normalizeYear(Number(m[3])), month, Number(m[1]));
    if (!iso) return null;
    let time: string | null = null;
    if (m[4] != null) {
      time = parseTimeString(`${m[4]}:${m[5]}${m[6] ? `:${m[6]}` : ''}${m[7] ? ` ${m[7]}` : ''}`);
    }
    return { date: iso, time: time ?? extractTime(cleaned.slice(m[0].length)) };
  }

  // Month Day, Year: Aug 17, 2026 00:30
  m = cleaned.match(
    /^([A-Za-z]{3,9})[\s\-./]+(\d{1,2})(?:st|nd|rd|th)?[\s,./\-]+(\d{2,4})(?:[\s,T•|]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(am|pm))?)?/i,
  );
  if (m) {
    const month = MONTH_LOOKUP[m[1].toLowerCase()];
    if (!month) return null;
    const iso = isoFromParts(normalizeYear(Number(m[3])), month, Number(m[2]));
    if (!iso) return null;
    let time: string | null = null;
    if (m[4] != null) {
      time = parseTimeString(`${m[4]}:${m[5]}${m[6] ? `:${m[6]}` : ''}${m[7] ? ` ${m[7]}` : ''}`);
    }
    return { date: iso, time: time ?? extractTime(cleaned.slice(m[0].length)) };
  }

  return null;
}

/** Detect DD/MM vs MM/DD ordering from a set of numeric dates. Defaults to day-first. */
export function detectDayFirst(values: string[]): boolean {
  let dayFirstEvidence = 0;
  let monthFirstEvidence = 0;
  for (const value of values) {
    const m = value.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
    if (!m) continue;
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > 12 && b <= 12) dayFirstEvidence += 1;
    if (b > 12 && a <= 12) monthFirstEvidence += 1;
  }
  if (dayFirstEvidence > 0 && monthFirstEvidence === 0) return true;
  if (monthFirstEvidence > 0 && dayFirstEvidence === 0) return false;
  return true;
}

export function makeSortKey(date: string, time: string | null): number {
  const base = isoToUtcMs(date);
  if (!time) return base;
  const [h, m, s] = time.split(':').map(Number);
  return base + ((h || 0) * 3600 + (m || 0) * 60 + (s || 0)) * 1000;
}

export function timeToHour(time: string | null): number | null {
  if (!time) return null;
  const hour = Number(time.slice(0, 2));
  return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : null;
}
