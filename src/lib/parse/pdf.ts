import './pdf-polyfills';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerSrc from './pdf-worker?worker&url';
import { parsePdfLayout, type PdfPageInput } from './pdf-layout';
import type { RawParseResult } from '../types';

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

function codedError(code: string, message: string): Error {
  const error = new Error(message) as Error & { code?: string };
  error.code = code;
  return error;
}

export async function parsePdfBuffer(
  buffer: ArrayBuffer,
  onProgress?: (fraction: number) => void,
  password?: string,
): Promise<RawParseResult> {
  const data = new Uint8Array(buffer);
  let passwordRequested = false;
  let document: pdfjs.PDFDocumentProxy | null = null;

  try {
    const loadingTask = pdfjs.getDocument({
      data,
      useWorkerFetch: false,
      ...(password ? { password } : {}),
    });
    loadingTask.onPassword = () => {
      passwordRequested = true;
      void loadingTask.destroy();
    };
    try {
      document = await loadingTask.promise;
    } catch (error) {
      if (passwordRequested || (error as { name?: string })?.name === 'PasswordException') {
        throw codedError(
          'PASSWORD_PDF',
          password ? 'That password did not open this PDF.' : 'This PDF is password-protected.',
        );
      }
      throw codedError('INVALID_PDF', 'This PDF could not be opened. It may be damaged or not a real PDF.');
    }

    const pages: PdfPageInput[] = [];
    const pageCount = document.numPages;
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();
      const items: PdfPageInput['items'] = [];
      for (const raw of textContent.items) {
        if (!('str' in raw)) continue;
        const str = raw.str;
        if (!str || !str.trim()) continue;
        const transform = raw.transform;
        items.push({
          str,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
          width: typeof raw.width === 'number' ? raw.width : 0,
          height: typeof raw.height === 'number' && raw.height > 0 ? raw.height : Math.hypot(transform[2] ?? 0, transform[3] ?? 10),
        });
      }
      pages.push({ width: viewport.width, height: viewport.height, items });
      onProgress?.(0.1 + (pageNumber / Math.max(1, pageCount)) * 0.78);
    }

    if (pages.every((page) => page.items.length === 0)) {
      throw codedError('NO_TEXT_PDF', 'This PDF has no readable text.');
    }

    const result = parsePdfLayout(pages);
    onProgress?.(0.95);
    return result;
  } finally {
    if (document) {
      try {
        await (document as unknown as { destroy?: () => Promise<void> }).destroy?.();
      } catch {
        // Document cleanup is best-effort.
      }
    }
  }
}
