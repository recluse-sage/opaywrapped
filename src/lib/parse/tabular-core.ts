import { detectDayFirst, parseFlexibleDateTime, parseTimeString } from '../dates';
import { roundMoney } from '../money';
import { cleanText, parseAmount } from './amounts';
import type { ParseMetaHints, RawParseResult, RawTransaction, Direction, SectionStatementSummary } from '../types';

export interface TabularSheet {
  name: string;
  rows: unknown[][];
}

export type SerialConverter = (value: number) => { date: string; time: string | null; timeOnly: string | null } | null;

type Field =
  | 'date'
  | 'time'
  | 'description'
  | 'debit'
  | 'credit'
  | 'amount'
  | 'type'
  | 'balance'
  | 'reference'
  | 'channel'
  | 'account';

const ALIASES: Record<Field, string[]> = {
  date: [
    'date',
    'trans date',
    'transaction date',
    'trans time',
    'transaction time',
    'trans datetime',
    'transaction datetime',
    'value date',
    'posting date',
    'date time',
    'datetime',
    'created at',
    'date created',
    'completed at',
    'time',
  ],
  time: ['time', 'trans time', 'transaction time', 'value time', 'time only'],
  description: [
    'description',
    'narration',
    'details',
    'transaction details',
    'particulars',
    'remarks',
    'memo',
    'transaction description',
    'transaction narration',
    'narrative',
    'desc',
    'transaction',
    'transaction remark',
  ],
  debit: ['debit', 'debit amount', 'withdrawal', 'withdrawals', 'money out', 'outflow', 'dr', 'amount debit', 'debit ngn', 'debit naira', 'withdrawal amount'],
  credit: ['credit', 'credit amount', 'deposit', 'deposits', 'money in', 'inflow', 'cr', 'amount credit', 'credit ngn', 'credit naira', 'deposit amount'],
  amount: ['amount', 'transaction amount', 'amt', 'value', 'amount ngn', 'amount naira', 'transaction value', 'money'],
  type: ['type', 'transaction type', 'dr cr', 'drcr', 'direction', 'entry type', 'credit debit', 'debit credit', 'trans type', 'transaction direction', 'indicator'],
  balance: ['balance', 'balance after', 'running balance', 'closing balance', 'available balance', 'bal', 'balance ngn', 'balance after ngn', 'balance after transaction', 'remaining balance'],
  reference: ['reference', 'transaction reference', 'ref', 'ref no', 'transaction id', 'trx ref', 'txn ref', 'session id', 'reference no', 'reference number', 'trans ref', 'transaction ref'],
  channel: ['channel', 'mode', 'payment method', 'channel type', 'transaction channel'],
  account: ['account', 'account type', 'account name', 'wallet', 'source account', 'account category', 'acct type', 'account group'],
};

const FIELD_BY_ALIAS = new Map<string, Field>();
for (const [field, aliases] of Object.entries(ALIASES) as Array<[Field, string[]]>) {
  for (const alias of aliases) {
    if (!FIELD_BY_ALIAS.has(alias)) FIELD_BY_ALIAS.set(alias, field);
  }
}

export type TabularField = Field;

export function fieldForHeaderNormalized(norm: string): Field | null {
  return FIELD_BY_ALIAS.get(norm) ?? null;
}

export function normalizeHeader(value: unknown): string {
  return cleanText(value)
    .toLowerCase()
    .replace(/\(?\s*(?:₦|ngn|naira|ngn\.)\s*\)?/gi, ' ')
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SUMMARY_ROW = /\b(?:opening balance|closing balance|total debit|total credit|debit count|credit count|statement period|generated on|account name|account number|grand total|total transactions|summary|period|page \d+|generated at|statement of account|account statement)\b/i;
const SECTION_ROW = /^(wallet|savings|business|owealth|current|primary|personal|fixed|target|flex|deposit|main)\b.*\baccount$|^(wallet|owealth|savings|target savings|fixed savings)\b$/i;

function isSectionName(value: unknown): string | null {
  const text = cleanText(value);
  if (!text) return null;
  return SECTION_ROW.test(text) ? text : null;
}

export function normalizeSectionName(value: unknown, fallback = ''): string {
  const raw = cleanText(value);
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  if (lower === 'wallet' || lower === 'wallet account') return 'Wallet Account';
  if (lower === 'savings' || lower === 'savings account' || lower === 'owealth' || lower === 'owealth savings') return 'Savings Account';
  if (lower === 'business' || lower === 'business account') return 'Business Account';
  return raw;
}

function sectionFromSheetName(name: string): string {
  const lower = (name || '').toLowerCase();
  if (/(wallet|current|main|primary)/.test(lower)) return 'Wallet Account';
  if (/(savings|owealth|target|fixed|flex|vault)/.test(lower)) return 'Savings Account';
  if (/(business|merchant|pos)/.test(lower)) return 'Business Account';
  return '';
}

type SummaryField = 'openingBalance' | 'closingBalance' | 'totalDebit' | 'totalCredit' | 'debitCount' | 'creditCount';

const SUMMARY_KEYS: Record<string, SummaryField> = {
  'opening balance': 'openingBalance',
  'opening bal': 'openingBalance',
  'closing balance': 'closingBalance',
  'closing bal': 'closingBalance',
  'total debit': 'totalDebit',
  'total debits': 'totalDebit',
  'total credit': 'totalCredit',
  'total credits': 'totalCredit',
  'debit count': 'debitCount',
  'debits count': 'debitCount',
  'credit count': 'creditCount',
  'credits count': 'creditCount',
};

/** Read an OPay/bank summary block sitting above (or beside) the sheet header. */
function extractSheetSummary(rows: unknown[][], headerRow: number, sectionName: string): SectionStatementSummary | null {
  const draft: Partial<Record<SummaryField, number>> = {};
  let found = false;
  const limit = Math.min(rows.length, Math.max(headerRow, 12));
  for (let r = 0; r < limit; r += 1) {
    const row = rows[r] ?? [];
    for (let c = 0; c < row.length; c += 1) {
      const key = normalizeHeader(row[c]);
      const field = SUMMARY_KEYS[key];
      if (!field || draft[field] != null) continue;
      let value: number | null = null;
      // Value is normally in the next filled cell to the right on the same row.
      for (let cc = c + 1; cc < Math.min(row.length, c + 6); cc += 1) {
        if (!cleanText(row[cc])) continue;
        value = parseAmount(row[cc]);
        break;
      }
      // Some layouts put the value directly underneath the label.
      if (value == null) {
        for (let rr = r + 1; rr < Math.min(rows.length, r + 3); rr += 1) {
          const cell = rows[rr]?.[c];
          if (!cleanText(cell)) continue;
          value = parseAmount(cell);
          if (value != null) break;
        }
      }
      if (value == null) continue;
      draft[field] = field === 'debitCount' || field === 'creditCount' ? Math.round(value) : roundMoney(value);
      found = true;
    }
  }
  if (!found) return null;
  const lower = sectionName.toLowerCase();
  const kind = /(savings|owealth|target|fixed|flex|vault|deposit)/.test(lower)
    ? 'savings'
    : /(wallet|current|business|main|primary|personal|spend)/.test(lower)
      ? 'wallet'
      : 'other';
  return { name: sectionName || 'Statement', kind, ...draft };
}

interface HeaderMapping {
  rowIndex: number;
  fields: Partial<Record<Field, number>>;
  backupDateCols: number[];
  score: number;
}

function scoreHeaderRow(row: unknown[]): HeaderMapping | null {
  const fields: Partial<Record<Field, number>> = {};
  const backupDateCols: number[] = [];
  const normalized: string[] = [];
  for (let c = 0; c < row.length; c += 1) {
    const norm = normalizeHeader(row[c]);
    normalized.push(norm);
    if (!norm) continue;
    const field = FIELD_BY_ALIAS.get(norm);
    if (!field) continue;
    // "Trans. Time" should drive the primary date column; "Value Date" becomes backup.
    if (field === 'date' && fields.date != null) {
      backupDateCols.push(c);
      continue;
    }
    if (field === 'time' && norm === 'time') {
      // Plain "Time" next to a date column is a separate time column; otherwise treat as date/time.
      const hasDateLike = (fields.date != null) || normalized.some((n) => n === 'date' || n === 'value date' || n === 'transaction date' || n === 'trans date');
      if (hasDateLike) {
        if (fields.time == null) fields.time = c;
        continue;
      }
    }
    if (fields[field] == null) fields[field] = c;
  }
  const hasDate = fields.date != null;
  const hasDesc = fields.description != null;
  const hasAmount = fields.debit != null || fields.credit != null || fields.amount != null;
  if (!hasDate || !hasDesc || !hasAmount) return null;
  let score = 4;
  if (fields.credit != null || fields.debit != null) score += 3;
  if (fields.amount != null) score += 2;
  if (fields.balance != null) score += 1;
  if (fields.reference != null) score += 1;
  return { rowIndex: -1, fields, backupDateCols, score };
}

function findHeader(rows: unknown[][]): HeaderMapping | null {
  let best: HeaderMapping | null = null;
  const limit = Math.min(rows.length, 40);
  for (let r = 0; r < limit; r += 1) {
    const mapping = scoreHeaderRow(rows[r] ?? []);
    if (!mapping) continue;
    mapping.rowIndex = r;
    if (!best || mapping.score > best.score) best = mapping;
  }
  return best;
}

function extractMeta(rows: unknown[][], headerRow: number): ParseMetaHints {
  const meta: ParseMetaHints = {};
  const scan = Math.min(headerRow, 30);
  for (let r = 0; r < scan; r += 1) {
    const row = rows[r] ?? [];
    for (let c = 0; c < row.length; c += 1) {
      const cell = cleanText(row[c]);
      if (!cell) continue;
      const lower = cell.toLowerCase();
      const nextCell = cleanText(row[c + 1]);
      if (!meta.accountName) {
        let m = cell.match(/^account\s+name\s*[:\-]?\s*(.+)$/i);
        if (m && m[1].trim()) meta.accountName = m[1].trim();
        else if (/^account\s+name$/i.test(lower) && nextCell) meta.accountName = nextCell;
        else if (c === 0 && r === 1 && row.length >= 2 && !/statement|period|generated|account\s+number/i.test(nextCell)) {
          // Many OPay-like exports put the account name alone on the second row.
          if (!/[|]/.test(nextCell) && !/^\d+$/.test(nextCell) && !/period|statement/i.test(lower)) meta.accountName = nextCell;
        }
      }
      if (!meta.accountNumber) {
        const m = cell.match(/^account\s+(?:number|no\.?)\s*[:\-]?\s*(\d{6,})$/i);
        if (m) meta.accountNumber = m[1];
        else if (/^account\s+(?:number|no\.?)$/i.test(lower) && nextCell) meta.accountNumber = nextCell;
      }
      if (!meta.generatedOn) {
        if (/^generated(?:\s+on)?$/i.test(lower) && nextCell) {
          meta.generatedOn = nextCell;
        } else {
          const m = cell.match(/^generated\s+on\s*[:\-]\s*(.+)$/i);
          if (m && m[1].trim()) meta.generatedOn = m[1].trim();
        }
      }
      if (/^period$/i.test(lower) && nextCell && !meta.periodHint) {
        meta.periodHint = nextCell;
      } else {
        const m = cell.match(/^(?:statement\s+)?period\s*[:\-]\s*(.+)$/i);
        if (m && !meta.periodHint) meta.periodHint = m[1].trim();
      }
    }
  }
  return meta;
}

function makeConverter(excelSerial?: SerialConverter): (value: unknown, dayFirst: boolean) => { date: string; time: string | null } | null {
  return (value, dayFirst) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      if (excelSerial) {
        const converted = excelSerial(value);
        if (converted) return { date: converted.date, time: converted.time };
      }
    }
    return parseFlexibleDateTime(value, dayFirst);
  };
}

function timeFromValue(value: unknown, excelSerial?: SerialConverter): string | null {
  if (value == null) return null;
  if (typeof value === 'number' && Number.isFinite(value) && excelSerial) {
    const converted = excelSerial(value);
    if (converted) return converted.timeOnly ?? converted.time;
  }
  const raw = cleanText(value);
  if (!raw) return null;
  const direct = parseTimeString(raw);
  if (direct) return direct;
  const m = raw.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  return m ? parseTimeString(m[0]) : null;
}

const PLACEHOLDER_TYPES = new Set(['', '-', '--', 'n/a', 'na', 'none', 'null']);
const CREDIT_TYPE = /^(?:credit|cr|in|inflow|money\s*in|deposit|received|receive|transfer\s*in|inward|credit\s+alert|incoming|refund|reversal)$/i;
const DEBIT_TYPE = /^(?:debit|dr|out|outflow|money\s*out|withdrawal|payment|purchase|transfer\s*out|outward|debit\s+alert|outgoing|pos|atm)$/i;

function directionFromType(type: string): Direction | null {
  const t = type.trim();
  if (!t) return null;
  if (CREDIT_TYPE.test(t)) return 'in';
  if (DEBIT_TYPE.test(t)) return 'out';
  if (/^cr\b/i.test(t) && !/^credit\s+card/i.test(t)) return 'in';
  if (/^dr\b/i.test(t)) return 'out';
  const lower = t.toLowerCase();
  if (/\bcredit\b|\binflow\b|\bmoney in\b|\bdeposit\b/.test(lower) && !/\bdebit\b/.test(lower)) return 'in';
  if (/\bdebit\b|\boutflow\b|\bmoney out\b|\bwithdrawal\b/.test(lower) && !/\bcredit\b/.test(lower)) return 'out';
  return null;
}

function directionFromDescription(description: string): Direction | null {
  const text = description.toLowerCase();
  if (/^(?:transfer to|sent to|payment to|debit to|pos |atm |withdrawal|cash withdrawal)\b/.test(text)) return 'out';
  if (/^(?:transfer from|received from|credit from|refund|cashback|reversal|salary|payroll|interest earned)\b/.test(text)) return 'in';
  return null;
}

interface PendingRow {
  date: string;
  time: string | null;
  description: string;
  amount: number;
  balance: number | null;
  reference: string;
  channel: string;
  section: string;
  sourceRow: number;
  forceDirection: Direction | null;
  needsInference: boolean;
}

export interface TabularParseOptions {
  excelSerial?: SerialConverter;
  defaultSectionFromSheet?: boolean;
}

/**
 * Parse one or more tabular sheets (CSV rows or spreadsheet rows) into raw transactions.
 * Handles OPay-style Debit/Credit columns as well as signed/typed single-amount exports.
 */
export function parseTabularSheets(sheets: TabularSheet[], options: TabularParseOptions = {}): RawParseResult {
  let totalRead = 0;
  let totalSkipped = 0;
  const skipCounts = new Map<string, number>();
  const notes: string[] = [];
  const rowsOut: RawTransaction[] = [];
  const meta: ParseMetaHints = {};
  const sections: SectionStatementSummary[] = [];
  let anyHeader = false;
  let sawSummarySection = false;

  const addSkip = (reason: string): void => {
    totalSkipped += 1;
    skipCounts.set(reason, (skipCounts.get(reason) ?? 0) + 1);
  };

  for (const sheet of sheets) {
    if (!sheet.rows || sheet.rows.length === 0) continue;
    const header = findHeader(sheet.rows);
    if (!header) continue;
    anyHeader = true;
    const sheetMeta = extractMeta(sheet.rows, header.rowIndex);
    if (!meta.accountName && sheetMeta.accountName) meta.accountName = sheetMeta.accountName;
    if (!meta.accountNumber && sheetMeta.accountNumber) meta.accountNumber = sheetMeta.accountNumber;
    if (!meta.generatedOn && sheetMeta.generatedOn) meta.generatedOn = sheetMeta.generatedOn;
    if (!meta.periodHint && sheetMeta.periodHint) meta.periodHint = sheetMeta.periodHint;
    const namedSection = sectionFromSheetName(sheet.name);
    const fallbackSection = namedSection || cleanText(sheet.name) || 'Statement';
    const summary = extractSheetSummary(sheet.rows, header.rowIndex, namedSection || fallbackSection);
    if (summary) sections.push(summary);

    const fields = header.fields;
    const getCell = (row: unknown[], col: number | undefined): unknown => (col == null ? undefined : row[col]);

    // Collect raw date strings first to choose DD/MM vs MM/DD for the sheet.
    const dateStrings: string[] = [];
    for (let r = header.rowIndex + 1; r < sheet.rows.length; r += 1) {
      const raw = cleanText(getCell(sheet.rows[r], fields.date));
      if (raw) dateStrings.push(raw);
    }
    const dayFirst = detectDayFirst(dateStrings);
    const parseDate = makeConverter(options.excelSerial);
    const sheetDefaultSection = namedSection || fallbackSection;
    let currentSection = sheetDefaultSection;
    let previousBalance: number | null = null;
    const pending: PendingRow[] = [];

    for (let r = header.rowIndex + 1; r < sheet.rows.length; r += 1) {
      const row = sheet.rows[r] ?? [];
      const nonEmpty = row.map((c) => cleanText(c)).filter(Boolean);
      if (nonEmpty.length === 0) continue;

      // Section heading rows inside the data (no account column)
      const singleCell = nonEmpty.length === 1 ? isSectionName(row.find((c) => cleanText(c))) : null;
      if (singleCell) {
        currentSection = normalizeSectionName(singleCell);
        previousBalance = null;
        continue;
      }
      const sectionOnly = isSectionName(row[0]);
      if (sectionOnly && nonEmpty.length <= 2 && !parseDate(row[0], dayFirst)) {
        currentSection = normalizeSectionName(sectionOnly);
        previousBalance = null;
        continue;
      }

      // Repeated table headers and summary/footer rows are not transactions.
      const headerCheck = scoreHeaderRow(row);
      if (headerCheck) continue;
      const rowText = nonEmpty.join(' | ');
      const dateRaw = getCell(row, fields.date);
      const parsedDatePrimary = parseDate(dateRaw, dayFirst);
      const hasDate = Boolean(parsedDatePrimary);
      if (!hasDate && SUMMARY_ROW.test(rowText)) {
        if (nonEmpty.some((cell) => /opening balance|total debit|total credit|debit count|credit count|closing balance/i.test(cell))) {
          sawSummarySection = true;
        }
        if (nonEmpty.length === 1 && /account$/i.test(nonEmpty[0])) {
          currentSection = normalizeSectionName(nonEmpty[0]);
          previousBalance = null;
        }
        continue;
      }
      // Pure labels/title rows without date or amounts are not transaction candidates.
      const anyAmount = parseAmount(getCell(row, fields.debit)) ?? parseAmount(getCell(row, fields.credit)) ?? parseAmount(getCell(row, fields.amount));
      if (!hasDate && anyAmount == null) continue;

      totalRead += 1;
      let parsedBackup: { date: string; time: string | null } | null = null;
      for (const col of header.backupDateCols) {
        const p = parseDate(getCell(row, col), dayFirst);
        if (p) {
          parsedBackup = p;
          break;
        }
      }
      const datePart = parsedDatePrimary ?? parsedBackup;
      if (!datePart) {
        addSkip('an unreadable date');
        continue;
      }

      const description = cleanText(getCell(row, fields.description));
      if (!description) {
        addSkip('no description');
        continue;
      }
      const reference = cleanText(getCell(row, fields.reference)).replace(/\s+/g, '');
      const channel = cleanText(getCell(row, fields.channel));
      const accountCell = normalizeSectionName(getCell(row, fields.account));
      const section = accountCell || currentSection || sheetDefaultSection || '';

      const debitVal = parseAmount(getCell(row, fields.debit));
      const creditVal = parseAmount(getCell(row, fields.credit));
      const amountVal = parseAmount(getCell(row, fields.amount));
      const typeStr = cleanText(getCell(row, fields.type));
      const typeDirection = PLACEHOLDER_TYPES.has(typeStr.toLowerCase()) ? null : directionFromType(typeStr);
      const balanceVal = parseAmount(getCell(row, fields.balance));

      let time: string | null = null;
      if (fields.time != null) {
        time = timeFromValue(getCell(row, fields.time), options.excelSerial);
      }
      if (!time) time = parsedDatePrimary?.time ?? parsedBackup?.time ?? null;

      let amount: number | null = null;
      let direction: Direction | null = null;
      let needsInference = false;

      const hasDebit = debitVal != null && Math.abs(debitVal) > 0;
      const hasCredit = creditVal != null && Math.abs(creditVal) > 0;

      if (fields.debit != null || fields.credit != null) {
        if (hasDebit && hasCredit) {
          // Both columns filled: trust explicit type if available, otherwise skip as ambiguous.
          if (typeDirection === 'in') {
            amount = Math.abs(creditVal as number);
            direction = 'in';
          } else if (typeDirection === 'out') {
            amount = Math.abs(debitVal as number);
            direction = 'out';
          } else {
            addSkip('both debit and credit values');
            continue;
          }
        } else if (hasCredit) {
          amount = Math.abs(creditVal as number);
          direction = 'in';
        } else if (hasDebit) {
          amount = Math.abs(debitVal as number);
          direction = 'out';
        } else if (amountVal != null && Math.abs(amountVal) > 0) {
          if (typeDirection) {
            direction = typeDirection;
            amount = Math.abs(amountVal);
          } else if (amountVal < 0) {
            direction = 'out';
            amount = Math.abs(amountVal);
          } else {
            amount = Math.abs(amountVal);
            needsInference = true;
          }
        }
      } else if (amountVal != null && Math.abs(amountVal) > 0) {
        amount = Math.abs(amountVal);
        if (typeDirection) {
          direction = typeDirection;
        } else if (amountVal < 0) {
          direction = 'out';
        } else {
          needsInference = true;
        }
      }

      if (amount == null || amount <= 0) {
        addSkip('no readable amount');
        continue;
      }
      if (needsInference) {
        // Prefer a running-balance change to infer the direction; otherwise use narration or credit-by-default.
        const inferredByBalance =
          balanceVal != null && previousBalance != null && Math.abs(balanceVal - previousBalance) > 0.001
            ? balanceVal < previousBalance
              ? 'out'
              : 'in'
            : null;
        direction = inferredByBalance ?? directionFromDescription(description) ?? 'in';
        if (!inferredByBalance && !directionFromDescription(description)) {
          notes.push('Some single-amount rows had no debit/credit flag; they were treated as money in unless the narration or balance indicated otherwise.');
        }
      }
      if (balanceVal != null) previousBalance = balanceVal;
      else if (amount != null && direction && previousBalance != null) {
        previousBalance = roundMoney(previousBalance + (direction === 'in' ? amount : -amount));
      }

      pending.push({
        date: datePart.date,
        time,
        description,
        amount: roundMoney(amount),
        balance: balanceVal,
        reference,
        channel,
        section,
        sourceRow: r + 1,
        forceDirection: direction,
        needsInference,
      });
    }

    for (const item of pending) {
      if (!item.forceDirection) continue;
      rowsOut.push({
        date: item.date,
        time: item.time,
        description: item.description,
        direction: item.forceDirection,
        amount: item.amount,
        balance: item.balance,
        reference: item.reference,
        channel: item.channel,
        section: item.section,
        sourceRow: item.sourceRow,
      });
    }
    void sheetDefaultSection;
  }

  if (!anyHeader) {
    const error = new Error('No transaction table was found in this file. Make sure the sheet has headers such as Date, Description, Debit, Credit or Amount.');
    (error as Error & { code?: string }).code = 'NO_TABLE';
    throw error;
  }

  if (sawSummarySection) {
    notes.push('Summary rows such as opening balance and totals were ignored; only transaction rows were counted.');
  }

  const skipReasons = [...skipCounts.entries()].map(
    ([reason, count]) => `${count} row${count === 1 ? '' : 's'} had ${reason}`,
  );

  return {
    rows: rowsOut,
    meta: { ...meta, ...(sections.length > 0 ? { sections } : {}) },
    rowsRead: totalRead,
    rowsSkipped: totalSkipped,
    skipReasons,
    notes: [...new Set(notes)],
  };
}
