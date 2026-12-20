import * as XLSX from 'xlsx';
import { isoFromParts, pad2 } from '../dates';
import { parseTabularSheets, type SerialConverter, type TabularSheet } from './tabular-core';
import type { RawParseResult } from '../types';

const serialConverter: SerialConverter = (value) => {
  const parts = XLSX.SSF.parse_date_code(value);
  if (!parts) return null;
  const second = Math.min(59, Math.round(parts.S ?? 0));
  const hasTime = Boolean(parts.H || parts.M || second);
  const time = hasTime
    ? `${pad2(Math.min(23, parts.H ?? 0))}:${pad2(Math.min(59, parts.M ?? 0))}:${pad2(second)}`
    : null;
  const date =
    parts.y && parts.m && parts.d ? isoFromParts(parts.y, parts.m, parts.d) ?? '' : '';
  return { date, time, timeOnly: time };
};

export async function parseExcelBuffer(buffer: ArrayBuffer): Promise<RawParseResult> {
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(new Uint8Array(buffer), {
      type: 'array',
      cellDates: false,
      cellNF: false,
      cellText: false,
      dense: false,
    });
  } catch {
    const error = new Error('This spreadsheet could not be opened. It may be damaged or password-protected.');
    (error as Error & { code?: string }).code = 'INVALID_FILE';
    throw error;
  }
  const sheets: TabularSheet[] = [];
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: true,
      defval: '',
      blankrows: false,
    });
    if (rows.length > 0) sheets.push({ name, rows });
  }
  return parseTabularSheets(sheets, { excelSerial: serialConverter });
}
