import { parseFlexibleDateTime } from '../dates';
import { roundMoney } from '../money';
import { cleanText, parseAmount } from './amounts';
import {
  fieldForHeaderNormalized,
  normalizeHeader,
  normalizeSectionName,
  type TabularField,
} from './tabular-core';
import type {
  AccountKind,
  Direction,
  ParseMetaHints,
  RawParseResult,
  RawTransaction,
  SectionStatementSummary,
} from '../types';

export interface PdfTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfPageInput {
  width: number;
  height: number;
  items: PdfTextItem[];
}

interface Line {
  y: number;
  items: PdfTextItem[];
  text: string;
}

type ColumnKey = 'date' | 'date2' | 'description' | 'debit' | 'credit' | 'amount' | 'type' | 'balance' | 'channel' | 'reference';

interface HeaderToken {
  item: PdfTextItem;
  field: TabularField;
}

interface PdfColumn {
  key: ColumnKey;
  x: number;
}

interface HeaderDraft {
  pageIndex: number;
  anchorY: number;
  topBoundary: number;
  maxTokenY: number;
  bottomBoundary: number;
  columns: PdfColumn[];
  tokens: HeaderToken[];
}

interface HeaderRegion extends HeaderDraft {
  section: string;
  lines: Line[];
}

const SECTION_HEADING = /^(?:wallet|savings|business|owealth|current|primary|personal|fixed|target|flex|deposit|main)\b[^|]{0,40}\baccount$|^(?:wallet|savings|owealth|target savings|fixed savings|flex savings)$/i;
const BOUNDARY_PATTERN = /^(?:opening balance|closing balance|total debit|total credit|debit count|credit count|period\b|statement period|generated\b|statement generated|page \d+\b|account statement\b)/i;

const SUMMARY_LABELS: Record<string, keyof SummaryDraft> = {
  'opening balance': 'openingBalance',
  'closing balance': 'closingBalance',
  'total debit': 'totalDebit',
  'total credit': 'totalCredit',
  'debit count': 'debitCount',
  'credit count': 'creditCount',
};

interface SummaryDraft {
  openingBalance?: number;
  closingBalance?: number;
  totalDebit?: number;
  totalCredit?: number;
  debitCount?: number;
  creditCount?: number;
}

function kindOfSection(name: string): AccountKind {
  const lower = (name || '').toLowerCase();
  if (!lower.trim()) return 'other';
  if (/(savings|owealth|target|fixed|flex|vault|deposit)/.test(lower)) return 'savings';
  if (/(wallet|current|business|main|primary|personal|spend)/.test(lower)) return 'wallet';
  return 'other';
}

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

export function buildLines(items: PdfTextItem[], pageHeight: number): Line[] {
  const tolerance = Math.max(2.2, pageHeight * 0.0032);
  const cleaned = items
    .map((it) => ({ ...it, str: it.str.replace(/\u00a0/g, ' ') }))
    .filter((it) => it.str.trim().length > 0)
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const groups: Array<{ ySum: number; count: number; items: PdfTextItem[] }> = [];
  for (const item of cleaned) {
    let found: (typeof groups)[number] | null = null;
    for (let g = groups.length - 1; g >= 0 && g >= groups.length - 4; g -= 1) {
      const meanY = groups[g].ySum / groups[g].count;
      if (Math.abs(meanY - item.y) <= tolerance) {
        found = groups[g];
        break;
      }
    }
    if (!found) {
      found = { ySum: 0, count: 0, items: [] };
      groups.push(found);
    }
    found.ySum += item.y;
    found.count += 1;
    found.items.push(item);
  }
  return groups
    .map((g) => {
      const sorted = [...g.items].sort((a, b) => a.x - b.x);
      return {
        y: roundCoord(g.ySum / g.count),
        items: sorted,
        text: cleanText(sorted.map((i) => i.str).join(' ')),
      };
    })
    .sort((a, b) => b.y - a.y);
}

function headerTokensOnLine(line: Line): HeaderToken[] {
  const tokens: HeaderToken[] = [];
  for (const item of line.items) {
    const norm = normalizeHeader(item.str);
    if (!norm) continue;
    const field = fieldForHeaderNormalized(norm);
    if (field) tokens.push({ item, field });
  }
  return tokens;
}

function safeLabelKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’:]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function sectionHeadingFromLine(line: Line, descX: number): string | null {
  for (const item of line.items) {
    const text = cleanText(item.str);
    if (!SECTION_HEADING.test(text)) continue;
    // A wrapped description in the description column is not a section heading.
    if (Number.isFinite(descX) && item.x >= descX - 25) continue;
    return normalizeSectionName(text);
  }
  return null;
}

export function isSectionHeading(line: Line): boolean {
  return sectionHeadingFromLine(line, Infinity) !== null;
}

function isBoundaryLine(line: Line, header: HeaderDraft, pageWidth: number): boolean {
  // A real transaction row starts with a date in the primary date column.
  const dateCol = header.columns.find((c) => c.key === 'date');
  if (dateCol && line.items.some((it) => Math.abs(it.x - dateCol.x) <= 28 && parseFlexibleDateTime(it.str, true) != null)) {
    return false;
  }
  const descX = header.columns.find((c) => c.key === 'description')?.x ?? Infinity;
  if (sectionHeadingFromLine(line, descX)) return true;
  for (const item of line.items) {
    const txt = cleanText(item.str);
    if (!txt) continue;
    if (SUMMARY_LABELS[safeLabelKey(txt)]) return true;
    if (BOUNDARY_PATTERN.test(txt)) return true;
    if (/^page\s+\d+\s+of\s+\d+$/i.test(txt)) return true;
    // A date-only footer line sits on the right side below the table.
    if (/^\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}$/.test(txt) && item.x > pageWidth * 0.5) return true;
  }
  return false;
}

interface DetectedHeader extends HeaderDraft {
  anchorLine: Line;
}

export function detectHeaders(lines: Line[], pageWidth: number, pageHeight: number, pageIndex: number): DetectedHeader[] {
  const band = Math.max(13, pageHeight * 0.025);
  const candidates: Array<{ line: Line; ownCount: number; ownFields: Set<TabularField> }> = [];
  for (const line of lines) {
    const own = headerTokensOnLine(line);
    if (own.length < 2) continue;
    candidates.push({ line, ownCount: own.length, ownFields: new Set(own.map((t) => t.field)) });
  }
  candidates.sort((a, b) => b.line.y - a.line.y);

  const accepted: DetectedHeader[] = [];
  for (const candidate of candidates) {
    // Skip candidate lines belonging to a header already identified nearby.
    if (accepted.some((h) => Math.abs(h.anchorY - candidate.line.y) <= band * 1.6)) continue;
    const anchorY = candidate.line.y;
    const tokens: HeaderToken[] = [];
    for (const line of lines) {
      if (Math.abs(line.y - anchorY) > band) continue;
      for (const token of headerTokensOnLine(line)) tokens.push(token);
    }
    const fields = new Set(tokens.map((t) => t.field));
    const hasDate = fields.has('date') || fields.has('time');
    const hasDesc = fields.has('description');
    const hasAmount = fields.has('debit') || fields.has('credit') || fields.has('amount');
    if (!hasDate || !hasDesc || !hasAmount) continue;

    // One anchor per field, preferring the token closest to the anchor line.
    const byField = new Map<TabularField, HeaderToken>();
    const dateTokens: HeaderToken[] = [];
    for (const token of tokens) {
      if (token.field === 'date' || token.field === 'time') {
        dateTokens.push(token);
        continue;
      }
      const existing = byField.get(token.field);
      if (
        !existing ||
        Math.abs(token.item.y - anchorY) < Math.abs(existing.item.y - anchorY) - 0.01 ||
        (Math.abs(Math.abs(token.item.y - anchorY) - Math.abs(existing.item.y - anchorY)) <= 0.01 && token.item.x < existing.item.x)
      ) {
        byField.set(token.field, token);
      }
    }
    dateTokens.sort((a, b) => a.item.x - b.item.x);
    const columns: PdfColumn[] = [];
    const seenDateX: number[] = [];
    dateTokens.forEach((token, index) => {
      if (seenDateX.some((x) => Math.abs(x - token.item.x) < 5)) return;
      seenDateX.push(token.item.x);
      columns.push({ key: index === 0 || columns.every((c) => c.key !== 'date') ? 'date' : 'date2', x: token.item.x });
    });
    for (const [field, token] of byField) {
      const key = field as ColumnKey;
      if (columns.some((c) => c.key === key)) continue;
      columns.push({ key, x: token.item.x });
    }
    columns.sort((a, b) => a.x - b.x);
    if (!columns.some((c) => c.key === 'date')) continue;
    const minY = Math.min(...tokens.map((t) => t.item.y));
    const maxY = Math.max(...tokens.map((t) => t.item.y));
    const topBoundary = minY - Math.max(4, pageHeight * 0.006);

    accepted.push({
      pageIndex,
      anchorY,
      anchorLine: candidate.line,
      topBoundary,
      maxTokenY: maxY,
      bottomBoundary: 4,
      columns,
      tokens,
    });
  }
  accepted.sort((a, b) => b.anchorY - a.anchorY);

  // Work out where each table region ends: next table header or the first summary/section/footer line.
  for (let i = 0; i < accepted.length; i += 1) {
    const header = accepted[i];
    const next = accepted[i + 1];
    let bottom = next ? next.maxTokenY + 4 : 4;
    const scanBottom = bottom;
    for (const line of lines) {
      if (line.y >= header.topBoundary) continue;
      if (line.y <= scanBottom) continue;
      if (isBoundaryLine(line, header, pageWidth)) {
        bottom = line.y + 2;
        break;
      }
    }
    header.bottomBoundary = bottom;
  }
  return accepted;
}

function assignColumn(x: number, columns: PdfColumn[]): PdfColumn | null {
  if (columns.length === 0) return null;
  if (columns.length === 1) return columns[0];
  // Boundaries sit at the midpoints between column anchors.
  for (let i = 0; i < columns.length - 1; i += 1) {
    const mid = (columns[i].x + columns[i + 1].x) / 2;
    if (x < mid) return columns[i];
  }
  return columns[columns.length - 1];
}

function joinColumnText(items: PdfTextItem[], reference: boolean): string {
  if (items.length === 0) return '';
  if (reference) return items.map((it) => it.str.replace(/\s+/g, '')).join('');
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const parts: string[] = [];
  let index = 0;
  while (index < sorted.length) {
    const y = sorted[index].y;
    const sameLine: PdfTextItem[] = [];
    while (index < sorted.length && Math.abs(sorted[index].y - y) <= 2.5) {
      sameLine.push(sorted[index]);
      index += 1;
    }
    sameLine.sort((a, b) => a.x - b.x);
    let lineText = '';
    for (const item of sameLine) {
      const piece = item.str.trim();
      if (!piece) continue;
      if (!lineText) lineText = piece;
      else if (/^[,.;:)\]}]/.test(piece)) lineText += piece;
      else if (/[-/]$/.test(lineText)) lineText += piece;
      else lineText += ` ${piece}`;
    }
    if (lineText) parts.push(lineText);
  }
  return cleanText(parts.join(' '));
}

function parseDateColumnRows(items: PdfTextItem[], dateCol: PdfColumn, columns: PdfColumn[], lineTol: number): Array<{ y: number; date: string; time: string | null }> {
  const dateItems = items.filter((it) => assignColumn(it.x, columns)?.key === dateCol.key);
  const sorted = [...dateItems].sort((a, b) => b.y - a.y || a.x - b.x);
  const result: Array<{ y: number; date: string; time: string | null }> = [];
  let i = 0;
  while (i < sorted.length) {
    const group = [sorted[i]];
    let j = i + 1;
    while (j < sorted.length && Math.abs(sorted[j].y - group[0].y) <= lineTol) {
      group.push(sorted[j]);
      j += 1;
    }
    const text = group
      .sort((a, b) => a.x - b.x)
      .map((g) => g.str.trim())
      .filter(Boolean)
      .join(' ');
    const parsed = parseFlexibleDateTime(text, true);
    if (parsed) {
      result.push({ y: roundCoord(group.reduce((sum, g) => sum + g.y, 0) / group.length), date: parsed.date, time: parsed.time });
    }
    i = j;
  }
  result.sort((a, b) => b.y - a.y);
  return result;
}

function symmetryCost(items: PdfTextItem[], centerY: number): number {
  if (items.length === 0) return 0;
  let sum = 0;
  for (const item of items) sum += item.y;
  const mean = sum / items.length;
  return Math.abs(mean - centerY);
}

/**
 * Split a column's text lines into transaction rows.
 *
 * OPay PDFs vertically centre wrapped cells on the transaction's date line. Lines
 * between two date rows are therefore either the trailing wrap of the earlier
 * transaction or the leading wrap of the next one. A small dynamic program finds
 * the split that keeps every row's cell closest to symmetric around its date.
 */
function assignColumnItems(rows: Array<{ y: number }>, items: PdfTextItem[], lineTol: number): PdfTextItem[][] {
  const n = rows.length;
  if (n === 0) return [];
  const on: PdfTextItem[][] = Array.from({ length: n }, () => []);
  const remaining: PdfTextItem[] = [];
  for (const item of items) {
    let matched = -1;
    for (let r = 0; r < n; r += 1) {
      if (Math.abs(item.y - rows[r].y) <= lineTol) {
        matched = r;
        break;
      }
    }
    if (matched >= 0) on[matched].push(item);
    else remaining.push(item);
  }
  const above: PdfTextItem[] = [];
  const below: PdfTextItem[] = [];
  const gaps: PdfTextItem[][] = Array.from({ length: Math.max(0, n - 1) }, () => []);
  for (const item of remaining) {
    if (item.y > rows[0].y) {
      above.push(item);
      continue;
    }
    if (item.y < rows[n - 1].y) {
      below.push(item);
      continue;
    }
    for (let g = 0; g < n - 1; g += 1) {
      if (item.y < rows[g].y && item.y > rows[g + 1].y) {
        gaps[g].push(item);
        break;
      }
    }
  }
  for (const gap of gaps) gap.sort((a, b) => b.y - a.y || a.x - b.x);

  if (n === 1) {
    return [[...above, ...on[0], ...below]];
  }

  const gapCount = n - 1;
  const optionCounts = gaps.map((g) => g.length + 1);
  // dp[g][t] = best cost up to row g, where t items of gap g trail row g.
  const dp: number[][] = Array.from({ length: gapCount }, (_, g) => new Array<number>(optionCounts[g]).fill(Infinity));
  const parent: number[][] = Array.from({ length: gapCount }, (_, g) => new Array<number>(optionCounts[g]).fill(-1));

  for (let t = 0; t < optionCounts[0]; t += 1) {
    const rowItems = [...above, ...on[0], ...gaps[0].slice(0, t)];
    dp[0][t] = symmetryCost(rowItems, rows[0].y);
  }
  for (let g = 1; g < gapCount; g += 1) {
    for (let t = 0; t < optionCounts[g]; t += 1) {
      let best = Infinity;
      let bestPrev = -1;
      for (let prev = 0; prev < optionCounts[g - 1]; prev += 1) {
        const base = dp[g - 1][prev];
        if (!Number.isFinite(base)) continue;
        const rowItems = [...gaps[g - 1].slice(prev), ...on[g], ...gaps[g].slice(0, t)];
        const cost = base + symmetryCost(rowItems, rows[g].y);
        if (cost < best) {
          best = cost;
          bestPrev = prev;
        }
      }
      dp[g][t] = best;
      parent[g][t] = bestPrev;
    }
  }
  // Final row has no following gap: its trailing lines are everything below the last date row.
  let bestTotal = Infinity;
  let bestLast = 0;
  for (let t = 0; t < optionCounts[gapCount - 1]; t += 1) {
    const base = dp[gapCount - 1][t];
    if (!Number.isFinite(base)) continue;
    const rowItems = [...gaps[gapCount - 1].slice(t), ...on[n - 1], ...below];
    const total = base + symmetryCost(rowItems, rows[n - 1].y);
    if (total < bestTotal) {
      bestTotal = total;
      bestLast = t;
    }
  }
  const choices = new Array<number>(gapCount).fill(0);
  choices[gapCount - 1] = bestLast;
  for (let g = gapCount - 1; g > 0; g -= 1) {
    choices[g - 1] = parent[g][choices[g]];
  }
  const assigned: PdfTextItem[][] = Array.from({ length: n }, () => []);
  assigned[0].push(...above, ...on[0], ...gaps[0].slice(0, choices[0]));
  for (let g = 1; g < gapCount; g += 1) {
    assigned[g].push(...gaps[g - 1].slice(choices[g - 1]), ...on[g], ...gaps[g].slice(0, choices[g]));
  }
  assigned[n - 1].push(...gaps[gapCount - 1].slice(choices[gapCount - 1]), ...on[n - 1], ...below);
  return assigned;
}

const CREDIT_TYPE = /^(?:credit|cr|in|inflow|money\s*in|deposit|received|receive|transfer\s*in|inward|incoming|refund|reversal)$/i;
const DEBIT_TYPE = /^(?:debit|dr|out|outflow|money\s*out|withdrawal|payment|purchase|transfer\s*out|outward|outgoing|pos|atm)$/i;

function typeDirection(type: string): Direction | null {
  const t = type.trim();
  if (!t) return null;
  if (CREDIT_TYPE.test(t)) return 'in';
  if (DEBIT_TYPE.test(t)) return 'out';
  const lower = t.toLowerCase();
  if (/\bcredit\b|\binflow\b|\bmoney in\b|\bdeposit\b/.test(lower) && !/\bdebit\b/.test(lower)) return 'in';
  if (/\bdebit\b|\boutflow\b|\bmoney out\b|\bwithdrawal\b/.test(lower) && !/\bcredit\b/.test(lower)) return 'out';
  return null;
}

function descriptionDirection(description: string): Direction | null {
  const text = description.toLowerCase();
  if (/^(?:transfer to|sent to|payment to|debit to|pos |atm |withdrawal|cash withdrawal)\b/.test(text)) return 'out';
  if (/^(?:transfer from|received from|credit from|refund|cashback|reversal|salary|payroll|interest earned)\b/.test(text)) return 'in';
  return null;
}

function parseHeaderRegion(
  header: HeaderRegion,
  pageHeight: number,
): { rows: RawTransaction[]; rowsRead: number; skipped: Map<string, number>; sourceCounter: { value: number } } {
  const lineTol = Math.max(2.2, pageHeight * 0.0032);
  const regionItems = header.lines
    .filter((line) => line.y < header.topBoundary && line.y > header.bottomBoundary)
    .flatMap((line) => line.items)
    .filter((it) => cleanText(it.str));

  const textColumns = header.columns.filter((c) => c.key !== 'date' && c.key !== 'date2');
  const dateColumns = header.columns.filter((c) => c.key === 'date' || c.key === 'date2');
  const itemsByColumn = new Map<ColumnKey, PdfTextItem[]>();
  for (const col of textColumns) itemsByColumn.set(col.key, []);

  // Determine the date rows from the primary date column (or the alternate one if needed).
  let dateRows: Array<{ y: number; date: string; time: string | null }> = [];
  const primaryDateCol = dateColumns.find((c) => c.key === 'date');
  if (primaryDateCol) {
    dateRows = parseDateColumnRows(regionItems, primaryDateCol, header.columns, lineTol);
  }
  if (dateRows.length === 0) {
    for (const col of dateColumns) {
      if (col === primaryDateCol) continue;
      const rows = parseDateColumnRows(regionItems, col, header.columns, lineTol);
      if (rows.length > 0) {
        dateRows = rows;
        break;
      }
    }
  }

  const skipped = new Map<string, number>();
  const rows: RawTransaction[] = [];
  const sourceCounter = { value: 0 };
  if (dateRows.length === 0) return { rows, rowsRead: 0, skipped, sourceCounter };

  // Assign text-column items to columns by x, then split wrapped lines into rows.
  for (const item of regionItems) {
    const col = assignColumn(item.x, header.columns);
    if (!col || col.key === 'date' || col.key === 'date2') continue;
    const bucket = itemsByColumn.get(col.key);
    if (bucket) bucket.push(item);
  }
  const cellsByColumn = new Map<ColumnKey, PdfTextItem[][]>();
  for (const col of textColumns) {
    const assigned = assignColumnItems(dateRows, itemsByColumn.get(col.key) ?? [], lineTol);
    cellsByColumn.set(col.key, assigned);
  }

  let rowsRead = 0;
  for (let r = 0; r < dateRows.length; r += 1) {
    rowsRead += 1;
    const cells: Partial<Record<ColumnKey, string>> = {};
    for (const col of textColumns) {
      const rawItems = cellsByColumn.get(col.key)?.[r] ?? [];
      cells[col.key] = joinColumnText(rawItems, col.key === 'reference');
    }
    const description = cleanText(cells.description ?? '');
    if (!description) {
      skipped.set('no description', (skipped.get('no description') ?? 0) + 1);
      continue;
    }
    const hasDebitCreditCols = header.columns.some((c) => c.key === 'debit' || c.key === 'credit');
    const debitVal = parseAmount(cells.debit);
    const creditVal = parseAmount(cells.credit);
    const amountVal = parseAmount(cells.amount);
    const typeText = cleanText(cells.type ?? '');
    const explicitType = typeText ? typeDirection(typeText) : null;
    const hasDebit = debitVal != null && Math.abs(debitVal) > 0;
    const hasCredit = creditVal != null && Math.abs(creditVal) > 0;
    let amount: number | null = null;
    let direction: Direction | null = null;

    if (hasDebitCreditCols) {
      if (hasDebit && hasCredit) {
        if (explicitType === 'in') {
          amount = Math.abs(creditVal as number);
          direction = 'in';
        } else if (explicitType === 'out') {
          amount = Math.abs(debitVal as number);
          direction = 'out';
        } else {
          skipped.set('both debit and credit values', (skipped.get('both debit and credit values') ?? 0) + 1);
          continue;
        }
      } else if (hasCredit) {
        amount = Math.abs(creditVal as number);
        direction = 'in';
      } else if (hasDebit) {
        amount = Math.abs(debitVal as number);
        direction = 'out';
      } else if (amountVal != null && Math.abs(amountVal) > 0) {
        amount = Math.abs(amountVal);
        direction = explicitType ?? (amountVal < 0 ? 'out' : descriptionDirection(description) ?? 'in');
      }
    } else if (amountVal != null && Math.abs(amountVal) > 0) {
      amount = Math.abs(amountVal);
      direction = explicitType ?? (amountVal < 0 ? 'out' : descriptionDirection(description) ?? 'in');
    }
    if (amount == null || amount <= 0 || !direction) {
      skipped.set('no readable amount', (skipped.get('no readable amount') ?? 0) + 1);
      continue;
    }
    const balanceVal = parseAmount(cells.balance);
    sourceCounter.value += 1;
    rows.push({
      date: dateRows[r].date,
      time: dateRows[r].time,
      description,
      direction,
      amount: roundMoney(amount),
      balance: balanceVal != null ? roundMoney(balanceVal) : null,
      reference: cleanText(cells.reference ?? '').replace(/\s+/g, ''),
      channel: cleanText(cells.channel ?? ''),
      section: header.section,
      sourceRow: sourceCounter.value,
    });
  }
  return { rows, rowsRead, skipped, sourceCounter };
}

interface MetaExtraction {
  meta: ParseMetaHints;
}

function findValueNear(lines: Line[], lineIndex: number, x: number, pageHeight: number, maxDx = 40): string {
  const baseY = lines[lineIndex].y;
  const maxGap = Math.max(14, pageHeight * 0.04);
  for (let i = lineIndex + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.y >= baseY) continue;
    if (baseY - line.y > maxGap) break;
    const candidates = line.items.filter((it) => cleanText(it.str) && Math.abs(it.x - x) <= maxDx);
    if (candidates.length > 0) {
      return cleanText(candidates.sort((a, b) => a.x - b.x).map((c) => c.str).join(' '));
    }
  }
  return '';
}

function extractPdfMeta(pagesLines: Line[][], pages: PdfPageInput[]): MetaExtraction {
  const meta: ParseMetaHints = {};
  const maxPages = Math.min(pagesLines.length, 2);
  for (let p = 0; p < maxPages; p += 1) {
    const lines = pagesLines[p];
    const pageHeight = pages[p].height;
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const full = line.text;
      if (!meta.accountName) {
        const m = full.match(/^account\s+name\s*[:\-]\s*(.+)$/i);
        if (m && m[1].trim()) meta.accountName = m[1].trim();
      }
      if (!meta.accountNumber) {
        const m = full.match(/^account\s+(?:number|no\.?)\s*[:\-]\s*(\d[\d\s-]{5,})$/i);
        if (m) meta.accountNumber = m[1].trim();
      }
      if (!meta.generatedOn) {
        const m = full.match(/^generated(?:\s+on)?\s*[:\-]?\s*(.+)$/i);
        if (m && m[1].trim()) meta.generatedOn = m[1].trim();
      }
      if (!meta.periodHint) {
        const m = full.match(/^(?:statement\s+)?period\s*[:\-]?\s*(.+)$/i);
        if (m && m[1].trim()) meta.periodHint = m[1].trim();
      }
      for (const item of line.items) {
        const key = safeLabelKey(item.str);
        if (key === 'account name' && !meta.accountName) {
          // Avoid grabbing the "Account Name" column header itself: next line values sit under the same x.
          const value = findValueNear(lines, i, item.x, pageHeight, 45);
          if (value && safeLabelKey(value) !== 'account number' && !/^address$/i.test(value)) meta.accountName = value;
        }
        if ((key === 'account number' || key === 'account no') && !meta.accountNumber) {
          const value = findValueNear(lines, i, item.x, pageHeight, 45);
          const digits = value.replace(/\D/g, '');
          if (digits.length >= 6) meta.accountNumber = digits;
        }
      }
    }
  }
  return { meta };
}

function extractSummaryFromLines(
  lines: Line[],
  lineIndex: number,
  currentSection: string,
  summaryMap: Map<string, SummaryDraft>,
  pageHeight: number,
): void {
  const line = lines[lineIndex];
  for (const item of line.items) {
    const key = safeLabelKey(item.str);
    let field = SUMMARY_LABELS[key];
    let inlineValue: number | null = null;
    if (!field) {
      // e.g. "Opening Balance: ₦1,000.00" in one text item
      const match = cleanText(item.str).match(/^(opening balance|closing balance|total debit|total credit|debit count|credit count)\s*[:\-]?\s*(.+)$/i);
      if (!match) continue;
      field = SUMMARY_LABELS[safeLabelKey(match[1])];
      inlineValue = parseAmount(match[2]);
      if (!field) continue;
    }
    let value = inlineValue;
    if (value == null) {
      // Try tokens to the right on the same line first.
      const sameLine = line.items.filter((it) => it.x > item.x + Math.max(item.width, 1) + 1 && it.x - item.x < 130);
      for (const candidate of sameLine.sort((a, b) => a.x - b.x)) {
        const parsed = parseAmount(candidate.str);
        if (parsed != null) {
          value = parsed;
          break;
        }
      }
    }
    if (value == null) {
      // Values are normally on the next line, aligned under their labels.
      const nextYLimit = line.y - Math.max(10, pageHeight * 0.035);
      for (let i = lineIndex + 1; i < lines.length; i += 1) {
        const next = lines[i];
        if (next.y >= line.y) continue;
        if (next.y < nextYLimit) break;
        let best: { score: number; val: number } | null = null;
        for (const it of next.items) {
          const dx = Math.abs(it.x - item.x);
          if (it.x < item.x - 6 || dx > 120) continue;
          const parsed = parseAmount(it.str);
          if (parsed == null) continue;
          if (!best || dx < best.score) best = { score: dx, val: parsed };
        }
        if (best) {
          value = best.val;
          break;
        }
      }
    }
    if (value == null) continue;
    const sectionName = currentSection || '';
    let draft = summaryMap.get(sectionName);
    if (!draft) {
      draft = {};
      summaryMap.set(sectionName, draft);
    }
    if (field === 'debitCount' || field === 'creditCount') {
      draft[field] = Math.round(value);
    } else {
      draft[field] = roundMoney(value);
    }
  }
}

/**
 * Pure layout parser: takes positioned text items from each PDF page and returns
 * raw transactions plus any statement metadata and section summaries it can find.
 */
export function parsePdfLayout(pages: PdfPageInput[]): RawParseResult {
  const pagesLines: Line[][] = pages.map((p) => buildLines(p.items, p.height));
  const totalTextItems = pages.reduce((sum, p) => sum + p.items.filter((it) => cleanText(it.str)).length, 0);
  if (totalTextItems === 0) {
    const error = new Error('This PDF has no readable text. It may be a scanned image; export Excel or CSV from OPay instead.');
    (error as Error & { code?: string }).code = 'NO_TEXT_PDF';
    throw error;
  }

  const metaResult = extractPdfMeta(pagesLines, pages);
  const summaryMap = new Map<string, SummaryDraft>();
  const outputRows: RawTransaction[] = [];
  const skipCounts = new Map<string, number>();
  let rowsRead = 0;
  let anyHeader = false;
  let currentSection = '';

  for (let p = 0; p < pages.length; p += 1) {
    const page = pages[p];
    const lines = pagesLines[p];
    const detected = detectHeaders(lines, page.width, page.height, p);
    const headers: HeaderRegion[] = detected.map((h) => ({ ...h, section: '', lines }));
    const headerByY = new Map<number, HeaderRegion>();
    for (const h of headers) headerByY.set(h.anchorY, h);
    const descAnchors = headers
      .map((h) => h.columns.find((c) => c.key === 'description')?.x)
      .filter((x): x is number => typeof x === 'number');
    const pageDescX = descAnchors.length > 0 ? Math.min(...descAnchors) : Infinity;

    for (let li = 0; li < lines.length; li += 1) {
      const line = lines[li];
      const header = headerByY.get(line.y);
      if (header) {
        header.section = currentSection;
        anyHeader = true;
        const parsed = parseHeaderRegion(header, page.height);
        rowsRead += parsed.rowsRead;
        outputRows.push(...parsed.rows);
        for (const [reason, count] of parsed.skipped) {
          skipCounts.set(reason, (skipCounts.get(reason) ?? 0) + count);
        }
        continue;
      }
      const sectionHeading = sectionHeadingFromLine(line, pageDescX);
      if (sectionHeading) {
        currentSection = sectionHeading;
        if (!summaryMap.has(currentSection)) summaryMap.set(currentSection, {});
      }
      extractSummaryFromLines(lines, li, currentSection, summaryMap, page.height);
    }
  }

  if (!anyHeader) {
    const error = new Error('We could not find a transaction table in this PDF. Try the Excel or CSV version of your OPay statement.');
    (error as Error & { code?: string }).code = 'NO_TABLE';
    throw error;
  }

  const sections: SectionStatementSummary[] = [];
  for (const [name, draft] of summaryMap) {
    if (Object.keys(draft).length === 0) continue;
    sections.push({
      name: name || 'Statement',
      kind: kindOfSection(name),
      ...draft,
    });
  }

  // Some PDFs only show a summary block without a section heading; keep row sections aligned with it.
  const finalRows = outputRows.map((row) => ({
    ...row,
    section: row.section || (sections.length === 1 && !row.section ? '' : row.section),
  }));

  const skipReasons = [...skipCounts.entries()].map(
    ([reason, count]) => `${count} row${count === 1 ? '' : 's'} had ${reason}`,
  );

  return {
    rows: finalRows,
    meta: { ...metaResult.meta, sections },
    rowsRead,
    rowsSkipped: [...skipCounts.values()].reduce((sum, n) => sum + n, 0),
    skipReasons,
    notes: [],
  };
}
