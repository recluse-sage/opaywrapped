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
  const date = parts.y && parts.m && parts.d ? isoFromParts(parts.y, parts.m, parts.d) ?? '' : '';
  return { date, time, timeOnly: time };
};

/* -------------------------------------------------------------------------- */
/* WPS/OPay XLSX compatibility                                                 */
/* -------------------------------------------------------------------------- */

let crcTable: Uint32Array | null = null;
function crc32(data: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
      let c = i;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[i] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) crc = crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

async function transformRaw(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const source = new Blob([copy.buffer]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(source).arrayBuffer());
}

function colName(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/**
 * OPay's WPS-generated workbooks often declare a truncated `<dimension>` (for
 * example `A10:H4625` even though the summary and header rows live in rows
 * 1–9). SheetJS trusts that tag and drops the header, so rewrite it to cover
 * every row/cell actually present in the sheet.
 */
function repairWorksheetDimension(xml: string): string {
  if (!/<dimension\b[^>]*\/>/.test(xml)) return xml;
  let maxRow = 1;
  let maxCol = 0;
  for (const match of xml.matchAll(/<row\b[^>]*\br="(\d+)"/g)) {
    const row = Number(match[1]);
    if (row > maxRow) maxRow = row;
  }
  for (const match of xml.matchAll(/<c\b[^>]*\br="([A-Z]+)\d+"/g)) {
    let col = 0;
    for (const ch of match[1]) col = col * 26 + (ch.charCodeAt(0) - 64);
    if (col > maxCol) maxCol = col;
  }
  if (maxCol === 0) return xml;
  return xml.replace(/<dimension\b[^>]*\/>/, `<dimension ref="A1:${colName(maxCol - 1)}${maxRow}"/>`);
}

interface ZipEntry {
  name: Uint8Array;
  nameText: string;
  flags: number;
  method: number;
  time: number;
  date: number;
  crc: number;
  compressedSize: number;
  uncompressedSize: number;
  externalAttr: number;
  compressed: Uint8Array;
}

/** Read every entry straight from the central directory (handles data descriptors). */
function readZipEntries(bytes: Uint8Array): ZipEntry[] | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const len = bytes.length;
  let eocd = -1;
  for (let i = len - 22; i >= Math.max(0, len - 65557); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = view.getUint16(eocd + 10, true);
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  if (count === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) return null;
  if (centralOffset + centralSize > len) return null;
  const decoder = new TextDecoder();
  const entries: ZipEntry[] = [];
  let cursor = centralOffset;
  for (let i = 0; i < count; i += 1) {
    if (cursor + 46 > len || view.getUint32(cursor, true) !== 0x02014b50) return null;
    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const time = view.getUint16(cursor + 12, true);
    const date = view.getUint16(cursor + 14, true);
    const crc = view.getUint32(cursor + 16, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const externalAttr = view.getUint32(cursor + 38, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = bytes.slice(cursor + 46, cursor + 46 + nameLen);
    const nameText = decoder.decode(name);
    if (localOffset + 30 > len || view.getUint32(localOffset, true) !== 0x04034b50) return null;
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    if (dataStart + compressedSize > len) return null;
    entries.push({
      name,
      nameText,
      flags,
      method,
      time,
      date,
      crc,
      compressedSize,
      uncompressedSize,
      externalAttr,
      compressed: bytes.slice(dataStart, dataStart + compressedSize),
    });
    cursor += 46 + nameLen + extraLen + commentLen;
  }
  return entries.length > 0 ? entries : null;
}

function writeZipEntries(entries: ZipEntry[]): Uint8Array {
  let localTotal = 0;
  for (const entry of entries) localTotal += 30 + entry.name.length + entry.compressed.length;
  let centralTotal = 0;
  for (const entry of entries) centralTotal += 46 + entry.name.length;
  const out = new Uint8Array(localTotal + centralTotal + 22);
  const view = new DataView(out.buffer);
  const offsets: number[] = [];
  let o = 0;
  for (const entry of entries) {
    offsets.push(o);
    view.setUint32(o, 0x04034b50, true);
    view.setUint16(o + 4, 20, true);
    view.setUint16(o + 6, entry.flags & ~0x0008, true);
    view.setUint16(o + 8, entry.method, true);
    view.setUint16(o + 10, entry.time, true);
    view.setUint16(o + 12, entry.date, true);
    view.setUint32(o + 14, entry.crc, true);
    view.setUint32(o + 18, entry.compressed.length, true);
    view.setUint32(o + 22, entry.uncompressedSize, true);
    view.setUint16(o + 26, entry.name.length, true);
    view.setUint16(o + 28, 0, true);
    out.set(entry.name, o + 30);
    out.set(entry.compressed, o + 30 + entry.name.length);
    o += 30 + entry.name.length + entry.compressed.length;
  }
  const centralStart = o;
  entries.forEach((entry, index) => {
    view.setUint32(o, 0x02014b50, true);
    view.setUint16(o + 4, 20, true);
    view.setUint16(o + 6, 20, true);
    view.setUint16(o + 8, entry.flags & ~0x0008, true);
    view.setUint16(o + 10, entry.method, true);
    view.setUint16(o + 12, entry.time, true);
    view.setUint16(o + 14, entry.date, true);
    view.setUint32(o + 16, entry.crc, true);
    view.setUint32(o + 20, entry.compressed.length, true);
    view.setUint32(o + 24, entry.uncompressedSize, true);
    view.setUint16(o + 28, entry.name.length, true);
    view.setUint16(o + 30, 0, true);
    view.setUint16(o + 32, 0, true);
    view.setUint16(o + 34, 0, true);
    view.setUint16(o + 36, 0, true);
    view.setUint32(o + 38, entry.externalAttr, true);
    view.setUint32(o + 42, offsets[index], true);
    out.set(entry.name, o + 46);
    o += 46 + entry.name.length;
  });
  view.setUint32(o, 0x06054b50, true);
  view.setUint16(o + 4, 0, true);
  view.setUint16(o + 6, 0, true);
  view.setUint16(o + 8, entries.length, true);
  view.setUint16(o + 10, entries.length, true);
  view.setUint32(o + 12, o - centralStart, true);
  view.setUint32(o + 16, centralStart, true);
  view.setUint16(o + 20, 0, true);
  return out;
}

export async function normalizeXlsxForSheetJs(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return null;
  if (typeof DecompressionStream === 'undefined') return null;
  const entries = readZipEntries(bytes);
  if (!entries) return null;
  try {
    for (const entry of entries) {
      if (!/^xl\/worksheets\/sheet\d+\.xml$/i.test(entry.nameText)) continue;
      let xmlBytes: Uint8Array;
      if (entry.method === 0) xmlBytes = entry.compressed;
      else if (entry.method === 8) xmlBytes = await transformRaw(entry.compressed, new DecompressionStream('deflate-raw'));
      else continue;
      const xml = new TextDecoder().decode(xmlBytes);
      const repaired = repairWorksheetDimension(xml);
      if (repaired === xml) continue;
      const outBytes = new TextEncoder().encode(repaired);
      let compressed: Uint8Array;
      let method: number;
      if (typeof CompressionStream !== 'undefined') {
        compressed = await transformRaw(outBytes, new CompressionStream('deflate-raw'));
        method = 8;
      } else {
        compressed = outBytes;
        method = 0;
      }
      entry.compressed = compressed;
      entry.method = method;
      entry.uncompressedSize = outBytes.length;
      entry.crc = crc32(outBytes);
    }
  } catch {
    return null;
  }
  /* Always repack: this also clears data-descriptor flags/local sizes that
     SheetJS's unzip mishandles, even when no worksheet XML needed changes. */
  return writeZipEntries(entries);
}

export async function parseExcelBuffer(buffer: ArrayBuffer): Promise<RawParseResult> {
  let workbook: XLSX.WorkBook;
  try {
    const bytes = new Uint8Array(buffer);
    const repaired = await normalizeXlsxForSheetJs(bytes).catch(() => null);
    workbook = XLSX.read(repaired ?? bytes, {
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
