import { parseTabularSheets } from './tabular-core';
import type { RawParseResult } from '../types';

function decodeText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }
  const text = new TextDecoder('utf-8').decode(bytes);
  return text.replace(/^\uFEFF/, '');
}

export async function parseCsvText(text: string): Promise<RawParseResult> {
  const clean = text.replace(/^\uFEFF/, '');
  if (!clean.trim()) {
    const error = new Error('This CSV file is empty.');
    (error as Error & { code?: string }).code = 'EMPTY_FILE';
    throw error;
  }
  const mod = await import('papaparse');
  const Papa = ((mod as unknown as { default?: typeof mod }).default ?? mod) as typeof mod;
  const parsed = Papa.parse<string[]>(clean, {
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', ';', '\t', '|'],
  });
  const rows = parsed.data.map((row) => (Array.isArray(row) ? row : []));
  if (rows.length === 0) {
    const error = new Error('This CSV file is empty.');
    (error as Error & { code?: string }).code = 'EMPTY_FILE';
    throw error;
  }
  return parseTabularSheets([{ name: 'CSV', rows }]);
}

export async function parseCsvBuffer(buffer: ArrayBuffer): Promise<RawParseResult> {
  return parseCsvText(decodeText(buffer));
}
