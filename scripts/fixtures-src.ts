import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { generateDemoParseResult } from '../src/lib/demo-data';
import { formatISOShort } from '../src/lib/dates';
import type { RawTransaction } from '../src/lib/types';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.FIXTURE_ROOT || path.resolve(here, '..');
const fixturesDir = path.join(root, 'fixtures');
const samplesDir = path.join(root, 'public', 'samples');
fs.mkdirSync(fixturesDir, { recursive: true });
fs.mkdirSync(samplesDir, { recursive: true });

const raw = generateDemoParseResult();

function money(value: number): string {
  return value.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

// ---------- CSV ----------
const csvHeaders = [
  'Trans. Time',
  'Value Date',
  'Description',
  'Debit(₦)',
  'Credit(₦)',
  'Balance After(₦)',
  'Channel',
  'Transaction Reference',
  'Account',
];
const csvRows = raw.rows.map((row) => [
  `${row.date} ${row.time ?? '00:00:00'}`,
  row.date,
  row.description,
  row.direction === 'out' ? money(row.amount) : '--',
  row.direction === 'in' ? money(row.amount) : '--',
  row.balance != null ? money(row.balance) : '',
  row.channel,
  row.reference,
  row.section,
]);
const csv = '\uFEFF' + [csvHeaders, ...csvRows].map((r) => r.map((c) => csvCell(String(c))).join(',')).join('\r\n') + '\r\n';
fs.writeFileSync(path.join(fixturesDir, 'opay-wrapped-demo-2026.csv'), csv, 'utf8');
fs.writeFileSync(path.join(samplesDir, 'opay-wrapped-demo-2026.csv'), csv, 'utf8');

// ---------- XLSX ----------
const workbook = XLSX.utils.book_new();
const metaRows = [
  ['Account Statement'],
  ['Account Name', raw.meta.accountName ?? ''],
  ['Account Number', raw.meta.accountNumber ?? ''],
  ['Period', '02 Jan 2026 - 28 Dec 2026'],
  ['Generated on', raw.meta.generatedOn ?? ''],
  [],
];
const sheetData = [...metaRows, csvHeaders, ...csvRows];
const sheet = XLSX.utils.aoa_to_sheet(sheetData);
sheet['!cols'] = [
  { wch: 22 },
  { wch: 12 },
  { wch: 62 },
  { wch: 14 },
  { wch: 14 },
  { wch: 16 },
  { wch: 10 },
  { wch: 30 },
  { wch: 16 },
];
XLSX.utils.book_append_sheet(workbook, sheet, 'Transactions');
const xlsxBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
fs.writeFileSync(path.join(fixturesDir, 'opay-wrapped-demo-2026.xlsx'), xlsxBuffer);

// ---------- OPay-style PDF ----------
function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += maxChars) lines.push(word.slice(i, i + maxChars));
      continue;
    }
    if (!current) current = word;
    else if (current.length + 1 + word.length <= maxChars) current += ` ${word}`;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function chunkExact(text: string, size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out.length > 0 ? out : [''];
}

const pageW = 595.28;
const pageH = 841.89;
const cols = [32, 100, 146, 278, 324, 370, 418, 456];
const tableTopMargin = 44;
const tableBottomLimit = pageH - 66;
const doc = new jsPDF({ unit: 'pt', format: [pageW, pageH], orientation: 'portrait' });
let cursorY = tableTopMargin;

const setFont = (size: number, style: 'normal' | 'bold' = 'normal') => {
  doc.setFont('helvetica', style);
  doc.setFontSize(size);
};

function drawTableHeader(): void {
  setFont(6.5, 'bold');
  const headers = ['Trans. Time', 'Value Date', 'Description', 'Debit', 'Credit', 'Balance After', 'Channel', 'Transaction Reference'];
  headers.forEach((h, i) => doc.text(h, cols[i], cursorY));
  cursorY += 6;
  doc.setLineWidth(0.5);
  doc.line(44, cursorY, pageW - 44, cursorY);
  cursorY += 11;
}

function ensureSpace(needed: number, repeatHeader: boolean): void {
  if (cursorY + needed <= tableBottomLimit) return;
  doc.addPage();
  cursorY = tableTopMargin;
  if (repeatHeader) drawTableHeader();
}

// Page 1 masthead + account details
setFont(15, 'bold');
doc.text('Account Statement', pageW / 2, cursorY + 8, { align: 'center' });
cursorY += 20;
setFont(8, 'normal');
doc.text(`Generated on ${(raw.meta.generatedOn ?? '').replace('T', ' ')}`, pageW / 2, cursorY, { align: 'center' });
cursorY += 26;
setFont(8, 'bold');
doc.text('Account Name', 44, cursorY);
doc.text('Account Number', 250, cursorY);
doc.text('Address', 390, cursorY);
cursorY += 12;
setFont(8, 'normal');
doc.text(raw.meta.accountName ?? '', 44, cursorY);
doc.text(raw.meta.accountNumber ?? '', 250, cursorY);
doc.text('Lagos, Nigeria', 390, cursorY);
cursorY += 20;
doc.text('Period: 02 Jan 2026 - 28 Dec 2026', 250, cursorY);
cursorY += 22;

function drawSummary(sectionName: string): void {
  const summary = raw.meta.sections?.find((s) => s.name === sectionName);
  if (!summary) return;
  ensureSpace(110, false);
  setFont(10.5, 'bold');
  doc.text(sectionName, 44, cursorY);
  cursorY += 18;
  const x = [44, 200, 356];
  setFont(7.8, 'bold');
  doc.text('Opening Balance', x[0], cursorY);
  doc.text('Total Debit', x[1], cursorY);
  doc.text('Debit Count', x[2], cursorY);
  cursorY += 12;
  setFont(8, 'normal');
  doc.text(money(summary.openingBalance ?? 0), x[0], cursorY);
  doc.text(money(summary.totalDebit ?? 0), x[1], cursorY);
  doc.text(String(summary.debitCount ?? 0), x[2], cursorY);
  cursorY += 18;
  setFont(7.8, 'bold');
  doc.text('Closing Balance', x[0], cursorY);
  doc.text('Total Credit', x[1], cursorY);
  doc.text('Credit Count', x[2], cursorY);
  cursorY += 12;
  setFont(8, 'normal');
  doc.text(money(summary.closingBalance ?? 0), x[0], cursorY);
  doc.text(money(summary.totalCredit ?? 0), x[1], cursorY);
  doc.text(String(summary.creditCount ?? 0), x[2], cursorY);
  cursorY += 24;
  drawTableHeader();
}

function drawRow(row: RawTransaction): void {
  const descLines = wrapText(row.description, 38);
  const refLines = chunkExact(row.reference, 16);
  const nLines = Math.max(descLines.length, refLines.length, 1);
  const lineH = 8;
  const rowH = nLines * lineH + 9;
  ensureSpace(rowH, true);
  const centerY = cursorY + rowH / 2 + 2.2;
  setFont(6.3, 'normal');
  const dateTime = `${formatISOShort(row.date)} ${row.time ?? ''}`.trim();
  doc.text(dateTime, cols[0], centerY);
  doc.text(formatISOShort(row.date), cols[1], centerY);
  // Vertically centre wrapped cells on the date baseline, like the OPay PDF.
  const drawCentredLines = (lines: string[], x: number) => {
    const start = centerY - ((lines.length - 1) * lineH) / 2;
    lines.forEach((line, index) => doc.text(line, x, start + index * lineH));
  };
  drawCentredLines(descLines, cols[2]);
  doc.text(row.direction === 'out' ? money(row.amount) : '--', cols[3], centerY);
  doc.text(row.direction === 'in' ? money(row.amount) : '--', cols[4], centerY);
  doc.text(row.balance != null ? money(row.balance) : '--', cols[5], centerY);
  doc.text(row.channel || '--', cols[6], centerY);
  drawCentredLines(refLines, cols[7]);
  cursorY += rowH;
}

for (const sectionName of ['Wallet Account', 'Savings Account']) {
  drawSummary(sectionName);
  const sectionRows = raw.rows.filter((r) => r.section === sectionName);
  for (const row of sectionRows) drawRow(row);
  cursorY += 18;
}

const pageCount = doc.getNumberOfPages();
for (let p = 1; p <= pageCount; p += 1) {
  doc.setPage(p);
  setFont(7.5, 'normal');
  doc.text(`Page ${p} of ${pageCount}`, pageW - 44, pageH - 28, { align: 'right' });
  doc.text('Synthetic demo statement generated for OPay Wrapped by Selim Abdulsalam. Not a real OPay document.', 44, pageH - 28);
}
const pdfBytes = doc.output('arraybuffer');
fs.writeFileSync(path.join(fixturesDir, 'opay-wrapped-demo-2026.pdf'), Buffer.from(pdfBytes));

console.log(
  JSON.stringify(
    {
      rows: raw.rows.length,
      csv: path.join('fixtures', 'opay-wrapped-demo-2026.csv'),
      xlsx: path.join('fixtures', 'opay-wrapped-demo-2026.xlsx'),
      pdf: path.join('fixtures', 'opay-wrapped-demo-2026.pdf'),
      pdfPages: pageCount,
    },
    null,
    2,
  ),
);
