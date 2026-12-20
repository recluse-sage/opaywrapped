import { finalizeStatement } from '../statement';
import { generateDemoParseResult, DEMO_FILE_NAME } from '../demo-data';
import type { FileFormat, RawParseResult, Statement } from '../types';

export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export type ParseErrorCode =
  | 'UNSUPPORTED_FORMAT'
  | 'EMPTY_FILE'
  | 'TOO_LARGE'
  | 'UNREADABLE'
  | 'INVALID_PDF'
  | 'PASSWORD_PDF'
  | 'NO_TEXT_PDF'
  | 'INVALID_FILE'
  | 'NO_TABLE'
  | 'NO_TRANSACTIONS'
  | 'NO_EXTERNAL';

export class ParseFailure extends Error {
  code: ParseErrorCode;
  constructor(code: ParseErrorCode, message: string) {
    super(message);
    this.name = 'ParseFailure';
    this.code = code;
  }
}

const KNOWN_CODES = new Set<ParseErrorCode>([
  'UNSUPPORTED_FORMAT',
  'EMPTY_FILE',
  'TOO_LARGE',
  'UNREADABLE',
  'INVALID_PDF',
  'PASSWORD_PDF',
  'NO_TEXT_PDF',
  'INVALID_FILE',
  'NO_TABLE',
  'NO_TRANSACTIONS',
  'NO_EXTERNAL',
]);

export function formatFromFileName(name: string): FileFormat | null {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.csv')) return 'csv';
  if (lower.endsWith('.xlsx')) return 'xlsx';
  if (lower.endsWith('.xls')) return 'xls';
  return null;
}

export function validateFileBasics(file: { name: string; size: number }): FileFormat {
  const format = formatFromFileName(file.name);
  if (!format) {
    throw new ParseFailure(
      'UNSUPPORTED_FORMAT',
      'That file type is not supported. Upload your OPay statement as PDF, XLSX or CSV.',
    );
  }
  if (file.size <= 0) {
    throw new ParseFailure('EMPTY_FILE', 'That file is empty. Pick the statement you downloaded from OPay and try again.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new ParseFailure('TOO_LARGE', 'That file is larger than 25 MB. Try exporting a shorter date range from OPay.');
  }
  return format;
}

export function parseErrorCode(error: unknown): ParseErrorCode {
  const code = (error as { code?: string } | null)?.code;
  if (code && KNOWN_CODES.has(code as ParseErrorCode)) return code as ParseErrorCode;
  return 'UNREADABLE';
}

async function dispatchParse(
  buffer: ArrayBuffer,
  format: FileFormat,
  onProgress?: (fraction: number) => void,
  password?: string,
): Promise<RawParseResult> {
  onProgress?.(0.06);
  if (format === 'csv') {
    const { parseCsvBuffer } = await import('./csv');
    const result = await parseCsvBuffer(buffer);
    onProgress?.(0.78);
    return result;
  }
  if (format === 'xlsx' || format === 'xls') {
    const { parseExcelBuffer } = await import('./excel');
    const result = await parseExcelBuffer(buffer);
    onProgress?.(0.78);
    return result;
  }
  const { parsePdfBuffer } = await import('./pdf');
  return parsePdfBuffer(buffer, (fraction) => onProgress?.(0.06 + fraction * 0.88), password);
}

export async function parseStatementFile(
  file: File,
  onProgress?: (fraction: number) => void,
  options: { password?: string } = {},
): Promise<Statement> {
  let format: FileFormat;
  try {
    format = validateFileBasics(file);
  } catch (error) {
    if (error instanceof ParseFailure) throw error;
    throw new ParseFailure('UNREADABLE', 'We could not read that file.');
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    throw new ParseFailure('UNREADABLE', 'We could not open that file. Try downloading it again.');
  }

  let raw: RawParseResult;
  try {
    raw = await dispatchParse(buffer, format, onProgress, options.password);
  } catch (error) {
    if (error instanceof ParseFailure) throw error;
    const code = parseErrorCode(error);
    if (code === 'UNREADABLE') {
      // Preserve helpful messages thrown by parsers that carry a code we already mapped.
      const message = (error as { message?: string } | null)?.message;
      throw new ParseFailure('UNREADABLE', message && message.length < 220 ? message : 'We could not read this statement. Check that it is the file downloaded from OPay.');
    }
    throw new ParseFailure(code, (error as { message?: string } | null)?.message ?? 'We could not read this statement.');
  }

  onProgress?.(0.9);
  const statement = finalizeStatement(raw, {
    fileName: file.name,
    format,
    isDemo: false,
  });

  if (statement.transactions.length === 0) {
    throw new ParseFailure(
      'NO_TRANSACTIONS',
      'We read the file but could not find any transactions. Make sure the date range you exported includes activity, then try again.',
    );
  }
  if (statement.external.length === 0) {
    throw new ParseFailure(
      'NO_EXTERNAL',
      'This statement only contains transfers between your own OPay accounts, so there is no money-in or money-out story to wrap yet.',
    );
  }
  onProgress?.(0.94);
  return statement;
}

/** Build the sample demo statement used by "Try the demo". */
export function buildDemoStatement(): Statement {
  return finalizeStatement(generateDemoParseResult(), {
    fileName: DEMO_FILE_NAME,
    format: 'demo',
    isDemo: true,
  });
}

export interface FriendlyError {
  code: ParseErrorCode;
  title: string;
  message: string;
  hints: string[];
}

export function friendlyParseError(error: unknown): FriendlyError {
  const code: ParseErrorCode = error instanceof ParseFailure ? error.code : parseErrorCode(error);
  const customMessage = error instanceof Error ? error.message : '';
  switch (code) {
    case 'UNSUPPORTED_FORMAT':
      return {
        code,
        title: 'That file is not a statement we can read',
        message: 'OPay Wrapped reads PDF, XLSX and CSV statements.',
        hints: ['Export your statement from the OPay app as PDF or Excel.', 'If you renamed a file, make sure it ends in .pdf, .xlsx or .csv.'],
      };
    case 'EMPTY_FILE':
      return {
        code,
        title: 'That file is empty',
        message: 'There is nothing inside it to read.',
        hints: ['Download the statement again from OPay.', 'Check that the file finished downloading before uploading it.'],
      };
    case 'TOO_LARGE':
      return {
        code,
        title: 'That statement is a little too heavy',
        message: 'Files need to be 25 MB or smaller.',
        hints: ['Export a shorter date range, such as one year or six months.', 'Try the Excel or CSV export, which is usually smaller than a PDF.'],
      };
    case 'PASSWORD_PDF':
      return {
        code,
        title: 'This PDF is locked',
        message: 'It asks for a password before it can be opened. OPay Wrapped will never ask for your OPay password or PIN.',
        hints: ['Export the statement again from the OPay app as Excel or CSV.', 'Or upload a PDF that opens without a password.'],
      };
    case 'NO_TEXT_PDF':
    case 'NO_TABLE':
      return {
        code,
        title: 'We could not read a table in this PDF',
        message: 'It may be a scanned image, a screenshot saved as PDF, or a layout from a different app.',
        hints: ['In the OPay app, choose Excel or CSV when downloading your statement.', 'If you only have PDF, open the original file from OPay support rather than a photo or scan.'],
      };
    case 'INVALID_PDF':
    case 'INVALID_FILE':
      return {
        code,
        title: 'This file looks damaged',
        message: 'We could not open it as a valid statement file.',
        hints: ['Download the statement again from OPay.', 'Make sure the file is the original, not a forwarded preview.'],
      };
    case 'NO_TRANSACTIONS':
      return {
        code,
        title: 'No transactions found',
        message: customMessage || 'We read the file, but there were no transaction rows to turn into a Wrapped.',
        hints: ['Pick a date range in OPay that includes at least a few transactions.', 'If you exported Excel, upload the sheet with transaction history, not a summary sheet.'],
      };
    case 'NO_EXTERNAL':
      return {
        code,
        title: 'Only internal transfers found',
        message: customMessage,
        hints: ['Export a date range that includes spending or income, not just OWealth transfers.'],
      };
    case 'UNREADABLE':
    default:
      return {
        code,
        title: 'We could not read this statement',
        message: customMessage || 'Something about the file stopped us before we could find your transactions.',
        hints: ['Make sure it is the statement file downloaded from OPay.', 'Try exporting as PDF, XLSX or CSV and upload again.'],
      };
  }
}
