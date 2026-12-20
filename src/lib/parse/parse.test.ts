import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as legacyPdf from 'pdfjs-dist/legacy/build/pdf.mjs';
import { parseCsvText } from './csv';
import { parseTabularSheets } from './tabular-core';
import { parseExcelBuffer } from './excel';
import { validateFileBasics, ParseFailure, formatFromFileName } from './index';
import { parsePdfLayout, type PdfPageInput } from './pdf-layout';
import { finalizeStatement } from '../statement';
import { buildDemoStatement } from './index';
import { analyzeStatement } from '../analyze';
import type { RawParseResult } from '../types';

const root = process.cwd();
const fixture = (name: string) => fs.readFileSync(path.join(root, 'fixtures', name));

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
}

function csvRows(rows: string[][]): string {
  return rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');
}

describe('amount & date parsing', () => {
  it('parses naira amounts, placeholders, parentheses and trailing signs', async () => {
    const { parseAmount } = await import('./amounts');
    expect(parseAmount('--')).toBeNull();
    expect(parseAmount('₦1,234.50')).toBe(1234.5);
    expect(parseAmount('NGN 2,000')).toBe(2000);
    expect(parseAmount('(2,000.50)')).toBe(-2000.5);
    expect(parseAmount('1,000.00-')).toBe(-1000);
    expect(parseAmount('--200.00')).toBeNull();
    expect(parseAmount('')).toBeNull();
    expect(parseAmount(0)).toBe(0);
  });

  it('parses OPay and common spreadsheet date formats', async () => {
    const { parseFlexibleDateTime, detectDayFirst } = await import('../dates');
    expect(parseFlexibleDateTime('17 Aug 2026 00:30:26')).toEqual({ date: '2026-08-17', time: '00:30:26' });
    expect(parseFlexibleDateTime('17/08/2026')).toEqual({ date: '2026-08-17', time: null });
    expect(parseFlexibleDateTime('08/17/2026 14:05')).toEqual({ date: '2026-08-17', time: '14:05:00' });
    expect(parseFlexibleDateTime('2026-12-28T18:42:10')).toEqual({ date: '2026-12-28', time: '18:42:10' });
    expect(parseFlexibleDateTime('03/04/2026', true)).toEqual({ date: '2026-04-03', time: null });
    expect(parseFlexibleDateTime('03/04/2026', false)).toEqual({ date: '2026-03-04', time: null });
    expect(parseFlexibleDateTime('31/02/2026')).toBeNull();
    expect(detectDayFirst(['17/08/2026', '03/04/2026'])).toBe(true);
    expect(detectDayFirst(['08/17/2026', '03/04/2026'])).toBe(false);
  });
});

describe('file basics', () => {
  it('accepts only supported extensions and reasonable sizes', () => {
    expect(formatFromFileName('Statement.PDF')).toBe('pdf');
    expect(formatFromFileName('statement.xlsx')).toBe('xlsx');
    expect(formatFromFileName('statement.xls')).toBe('xls');
    expect(formatFromFileName('statement.csv')).toBe('csv');
    expect(formatFromFileName('statement.png')).toBeNull();
    expect(() => validateFileBasics({ name: 'statement.png', size: 12 })).toThrowError(ParseFailure);
    expect(() => validateFileBasics({ name: 'statement.csv', size: 0 })).toThrowError(/empty/i);
    expect(() => validateFileBasics({ name: 'statement.csv', size: 30 * 1024 * 1024 })).toThrowError(/25 MB/);
    expect(validateFileBasics({ name: 'statement.csv', size: 4000 })).toBe('csv');
  });
});

describe('synthetic demo fixtures', () => {
  const demo = buildDemoStatement();
  const demoAnalysis = analyzeStatement(demo);

  it('demo statement reconciles with zero balance delta', () => {
    expect(demo.validation.status).toBe('reconciled');
    expect(demo.validation.balanceDelta).toBe(0);
    expect(demo.validation.internalPairs).toBe(14);
    expect(demo.transactions).toHaveLength(368);
    expect(demo.external).toHaveLength(340);
    expect(demo.period.label).toBe('Jan – Dec 2026');
    expect(demo.meta.accountName).toBe('Adaeze Okonkwo');
    expect(demo.meta.firstName).toBe('Adaeze');
    expect(demoAnalysis.persona.id).toBe('community-bank');
    expect(demoAnalysis.peakMonth?.label).toBe('Dec 2026');
    expect(demoAnalysis.activeDay?.date).toBe('2026-12-19');
    expect(demoAnalysis.biggest?.description).toContain('Slot Systems');
    expect(demoAnalysis.savings.interestEarned).toBeCloseTo(10468, 2);
  });

  it('parses the OPay-style CSV export identically after internal-transfer matching', async () => {
    const text = fixture('opay-wrapped-demo-2026.csv').toString('utf8');
    const parsed = await parseCsvText(text);
    const statement = finalizeStatement(parsed, { fileName: 'demo.csv', format: 'csv' });
    expect(statement.transactions).toHaveLength(368);
    expect(statement.external).toHaveLength(340);
    expect(statement.validation.internalPairs).toBe(14);
    expect(statement.validation.duplicatesRemoved).toBe(0);
    expect(statement.validation.status).toBe('unverified'); // CSV has no statement balance block
    const analysis = analyzeStatement(statement);
    expect(analysis.totalIn).toBe(demoAnalysis.totalIn);
    expect(analysis.totalOut).toBe(demoAnalysis.totalOut);
    expect(analysis.txCount).toBe(demoAnalysis.txCount);
    expect(analysis.persona.id).toBe(demoAnalysis.persona.id);
    // Header-only CSV exports do not carry the account holder's name; that is fine.
    expect(statement.meta.accountName).toBeNull();
  });

  it('parses the XLSX export with preamble metadata', async () => {
    const parsed = await parseExcelBuffer(toArrayBuffer(fixture('opay-wrapped-demo-2026.xlsx')));
    const statement = finalizeStatement(parsed, { fileName: 'demo.xlsx', format: 'xlsx' });
    expect(statement.transactions).toHaveLength(368);
    expect(statement.external).toHaveLength(340);
    expect(statement.validation.internalPairs).toBe(14);
    expect(statement.meta.accountName).toBe('Adaeze Okonkwo');
    expect(statement.meta.accountNumberLast4).toBe('5678');
    const analysis = analyzeStatement(statement);
    expect(analysis.totalIn).toBe(demoAnalysis.totalIn);
    expect(analysis.totalOut).toBe(demoAnalysis.totalOut);
  });

  it('parses the OPay-style two-section PDF including wrapped lines and summaries', async () => {
    const data = new Uint8Array(fixture('opay-wrapped-demo-2026.pdf'));
    const doc = await legacyPdf.getDocument({ data, useSystemFonts: true }).promise;
    const pages: PdfPageInput[] = [];
    for (let p = 1; p <= doc.numPages; p += 1) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items: PdfPageInput['items'] = [];
      for (const raw of content.items) {
        if (!('str' in raw) || !raw.str.trim()) continue;
        const transform = raw.transform;
        items.push({
          str: raw.str,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
          width: typeof raw.width === 'number' ? raw.width : 0,
          height: typeof raw.height === 'number' && raw.height > 0 ? raw.height : 8,
        });
      }
      pages.push({ width: viewport.width, height: viewport.height, items });
    }
    const parsed = parsePdfLayout(pages);
    const statement = finalizeStatement(parsed, { fileName: 'demo.pdf', format: 'pdf' });
    expect(parsed.rowsRead).toBe(368);
    expect(statement.transactions).toHaveLength(368);
    expect(statement.external).toHaveLength(340);
    expect(statement.validation.internalPairs).toBe(14);
    expect(statement.validation.status).toBe('reconciled');
    expect(statement.validation.balanceDelta).toBe(0);
    expect(statement.meta.accountName).toBe('Adaeze Okonkwo');
    expect(statement.meta.accountNumberLast4).toBe('5678');
    const analysis = analyzeStatement(statement);
    expect(analysis.totalIn).toBe(demoAnalysis.totalIn);
    expect(analysis.totalOut).toBe(demoAnalysis.totalOut);
    expect(analysis.topPerson?.name).toBe('Chinedu Okafor');
    expect(analysis.topPerson?.count).toBe(41);
    expect(analysis.fees.total).toBe(demoAnalysis.fees.total);
  });
});

describe('flexible CSV / spreadsheet layouts', () => {
  it('handles single Amount + Type columns, parentheses and signs', async () => {
    const text = csvRows([
      ['Date', 'Description', 'Amount', 'Type'],
      ['15/01/2026', 'Transfer from ADA | GTBank', '₦20,000.00', 'Credit'],
      ['16/01/2026', 'Transfer to BOLA | GTBank', '(5,000.00)', 'Debit'],
      ['17/01/2026', 'Refund from Shoprite', '1,250.50', 'CR'],
      ['18/01/2026', 'USSD Charge', '10.00', 'DR'],
    ]);
    const parsed = await parseCsvText(text);
    const rows = parsed.rows;
    expect(rows.map((r) => [r.date, r.direction, r.amount])).toEqual([
      ['2026-01-15', 'in', 20000],
      ['2026-01-16', 'out', 5000],
      ['2026-01-17', 'in', 1250.5],
      ['2026-01-18', 'out', 10],
    ]);
  });

  it('handles signed amount columns and skips summary rows', async () => {
    const text = csvRows([
      ['Account Statement'],
      ['Account Name', 'Test User'],
      ['Period', '01/02/2026 - 28/02/2026'],
      [],
      ['Date', 'Narration', 'Amount', 'Balance', 'Reference'],
      ['2026-02-01', 'Salary', '500,000.00', '500,000.00', 'REF001'],
      ['2026-02-02', 'Transfer to ADA | GTBank', '-20,000.00', '480,000.00', 'REF002'],
      ['', 'Opening Balance', '0.00', '', ''],
      ['', 'Total Debit', '20,000.00', '', ''],
      ['', 'Closing Balance', '480,000.00', '', ''],
    ]);
    const parsed = await parseCsvText(text);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toMatchObject({ date: '2026-02-01', direction: 'in', amount: 500000, balance: 500000 });
    expect(parsed.rows[1]).toMatchObject({ date: '2026-02-02', direction: 'out', amount: 20000, balance: 480000 });
    expect(parsed.rowsSkipped).toBe(0);
    expect(parsed.meta.accountName).toBe('Test User');
  });

  it('infers direction from running balances when an Amount column has no sign or type', async () => {
    const text = csvRows([
      ['Date', 'Description', 'Amount', 'Balance'],
      ['01/03/2026', 'Transfer to ADA | GTBank', '5,000.00', '95,000.00'],
      ['02/03/2026', 'Transfer from ADA | GTBank', '10,000.00', '105,000.00'],
    ]);
    const parsed = await parseCsvText(text);
    expect(parsed.rows.map((r) => [r.date, r.direction, r.amount])).toEqual([
      ['2026-03-01', 'out', 5000],
      ['2026-03-02', 'in', 10000],
    ]);
  });

  it('detects month-first numeric dates when the sheet gives that evidence', async () => {
    const text = csvRows([
      ['Date', 'Description', 'Debit', 'Credit'],
      ['08/17/2026', 'Transfer to ADA', '1,000.00', ''],
      ['03/04/2026', 'Transfer from BOLA', '', '2,000.00'],
    ]);
    const parsed = await parseCsvText(text);
    expect(parsed.rows.map((r) => r.date)).toEqual(['2026-08-17', '2026-03-04']);
  });

  it('supports debit/credit columns where one side uses placeholders', async () => {
    const text = csvRows([
      ['Trans. Time', 'Value Date', 'Description', 'Debit(₦)', 'Credit(₦)', 'Balance After(₦)', 'Channel', 'Transaction Reference'],
      ['2026-04-01 09:00:00', '2026-04-01', 'Transfer to ADA | GTBank', '2,500.00', '--', '7,500.00', 'Mobile', 'REF100'],
      ['2026-04-02 10:00:00', '2026-04-02', 'Transfer from BOLA | GTBank', '--', '10,000.00', '17,500.00', 'Mobile', 'REF101'],
    ]);
    const parsed = await parseCsvText(text);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toMatchObject({ direction: 'out', amount: 2500, balance: 7500 });
    expect(parsed.rows[1]).toMatchObject({ direction: 'in', amount: 10000, balance: 17500, time: '10:00:00' });
  });

  it('handles semicolon-separated exports and detects day-first dates', async () => {
    const text = ['Date;Description;Debit;Credit', '17/08/2026;Transfer to ADA;1,000.00;', '03/04/2026;Transfer from BOLA;;2,000.00'].join('\n');
    const parsed = await parseCsvText(text);
    expect(parsed.rows.map((r) => r.date)).toEqual(['2026-08-17', '2026-04-03']);
  });

  it('keeps repeated identical-looking rows unless the reference proves a duplicate', async () => {
    const text = csvRows([
      ['Date', 'Description', 'Debit', 'Reference'],
      ['2026-05-01', 'Airtime Purchase | MTN', '1,000.00', 'REF200'],
      ['2026-05-01', 'Airtime Purchase | MTN', '1,000.00', 'REF200'],
      ['2026-05-01', 'Airtime Purchase | MTN', '1,000.00', ''],
      ['2026-05-01', 'Airtime Purchase | MTN', '1,000.00', ''],
    ]);
    const parsed = await parseCsvText(text);
    const statement = finalizeStatement(parsed, { fileName: 'dupes.csv', format: 'csv' });
    expect(statement.transactions).toHaveLength(3);
    expect(statement.validation.duplicatesRemoved).toBe(1);
  });

  it('reports empty and unstructured files with helpful error codes', async () => {
    await expect(parseCsvText('   ')).rejects.toMatchObject({ code: 'EMPTY_FILE' });
    await expect(parseCsvText('hello,world\n1,2')).rejects.toMatchObject({ code: 'NO_TABLE' });
  });
});

describe('validation reports', () => {
  const baseRow = (overrides: Partial<RawParseResult['rows'][number]>): RawParseResult['rows'][number] => ({
    date: '2026-01-10',
    time: '10:00:00',
    description: 'Transfer to ADA | GTBank',
    direction: 'out',
    amount: 1000,
    balance: 9000,
    reference: 'REF1',
    channel: 'Mobile',
    section: 'Wallet Account',
    ...overrides,
  });

  it('flags a mismatched closing balance as partial with the exact delta', () => {
    const raw: RawParseResult = {
      rows: [baseRow({})],
      meta: {
        sections: [
          {
            name: 'Wallet Account',
            kind: 'wallet',
            openingBalance: 10000,
            closingBalance: 9500, // should be 9000
            totalDebit: 1000,
            totalCredit: 0,
            debitCount: 1,
            creditCount: 0,
          },
        ],
      },
      rowsRead: 1,
      rowsSkipped: 0,
      skipReasons: [],
      notes: [],
    };
    const statement = finalizeStatement(raw, { fileName: 'bad.csv', format: 'csv' });
    expect(statement.validation.status).toBe('partial');
    expect(statement.validation.balanceDelta).toBe(-500);
    expect(statement.validation.warnings.length).toBeGreaterThan(0);
    expect(statement.validation.checks.some((c) => c.status === 'warn')).toBe(true);
  });

  it('matches mirrored internal transfers only across different sections', () => {
    const raw: RawParseResult = {
      rows: [
        baseRow({
          date: '2026-01-11',
          description: 'Auto-save to OWealth Balance',
          direction: 'out',
          amount: 5000,
          balance: 5000,
          reference: 'PAIR1',
          section: 'Wallet Account',
        }),
        baseRow({
          date: '2026-01-11',
          description: 'Auto-save to OWealth Balance',
          direction: 'in',
          amount: 5000,
          balance: 15000,
          reference: 'PAIR1',
          section: 'Savings Account',
        }),
        baseRow({
          date: '2026-01-12',
          description: 'Transfer Fee',
          direction: 'out',
          amount: 25,
          balance: 4975,
          reference: 'REF3',
          section: 'Wallet Account',
        }),
      ],
      meta: {},
      rowsRead: 3,
      rowsSkipped: 0,
      skipReasons: [],
      notes: [],
    };
    const statement = finalizeStatement(raw, { fileName: 'internal.csv', format: 'csv' });
    expect(statement.validation.internalPairs).toBe(1);
    expect(statement.external).toHaveLength(1);
    expect(statement.external[0].description).toBe('Transfer Fee');
    expect(statement.external[0].isInternalTransfer).toBe(false);
  });

  it('treats statements with only internal transfers as having no external story', async () => {
    const text = csvRows([
      ['Date', 'Description', 'Debit', 'Credit', 'Account', 'Transaction Reference'],
      ['2026-01-11', 'Auto-save to OWealth Balance', '5,000.00', '--', 'Wallet Account', 'PAIRX'],
      ['2026-01-11', 'Auto-save to OWealth Balance', '--', '5,000.00', 'Savings Account', 'PAIRX'],
    ]);
    const parsed = await parseCsvText(text);
    const statement = finalizeStatement(parsed, { fileName: 'only-internal.csv', format: 'csv' });
    expect(statement.external).toHaveLength(0);
    expect(statement.validation.internalPairs).toBe(1);
  });

  it('reconciles OPay-style summary blocks and balance-neutral memo rows', () => {
    const parsed = parseTabularSheets([
      {
        name: 'Savings Account Transactions',
        rows: [
          ['Account Name', 'Test Saver', 'Account Number', '0123456789'],
          ['Opening Balance', '₦0.00', 'Total Debit', '₦80.00', 'Debit Count', '3.0'],
          ['Closing Balance', '₦90.00', 'Total Credit', '₦120.00', 'Credit Count', '2.0'],
          [],
          ['Trans. Date', 'Value Date', 'Description', 'Debit(₦)', 'Credit(₦)', 'Balance After(₦)', 'Channel', 'Transaction Reference'],
          ['01 Jan 2026 10:00:00', '01 Jan 2026', 'Spend & Save Withdrawal', '50.00', '--', '--', 'Mobile', 'MEMO1'],
          ['01 Jan 2026 10:00:01', '01 Jan 2026', 'OWealth Deposit(from Spend & Save)', '--', '50.00', '50.00', 'Mobile', 'DEP1'],
          ['02 Jan 2026 10:00:00', '02 Jan 2026', 'Transfer to Shop', '20.00', '--', '30.00', 'Mobile', 'OUT1'],
          ['03 Jan 2026 10:00:00', '03 Jan 2026', 'Transfer from Client', '--', '70.00', '100.00', 'Mobile', 'IN1'],
          ['04 Jan 2026 10:00:00', '04 Jan 2026', 'Transfer to Shop', '10.00', '--', '90.00', 'Mobile', 'OUT2'],
        ],
      },
    ]);
    const statement = finalizeStatement(parsed, { fileName: 'summary.xlsx', format: 'xlsx' });
    expect(parsed.meta.sections).toHaveLength(1);
    expect(parsed.meta.sections?.[0]).toMatchObject({ name: 'Savings Account', openingBalance: 0, closingBalance: 90, totalDebit: 80, totalCredit: 120, debitCount: 3, creditCount: 2 });
    expect(statement.validation.status).toBe('reconciled');
    expect(statement.validation.balanceDelta).toBe(0);
    expect(statement.validation.computedNet).toBe(90);
    expect(statement.external).toHaveLength(3);
    const externalDescriptions = statement.external.map((tx) => tx.description);
    expect(externalDescriptions).not.toContain('Spend & Save Withdrawal');
    expect(externalDescriptions).not.toContain('OWealth Deposit(from Spend & Save)');
    expect(statement.transactions.find((tx) => tx.description.startsWith('OWealth Deposit'))?.isInternalTransfer).toBe(true);
  });
});
