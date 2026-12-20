import { buildChapters } from '../analyze';
import { BRAND } from '../brand';
import { netCaption } from '../copy';
import { formatNaira, formatPercent } from '../money';
import type { Analysis, ShareOptions, SlideId, Statement } from '../types';
import { renderRecapAppendix, renderShareCard, SLIDE_TITLES } from './cards';
import { maskCopy } from './mask';

export type ShareOutcome = 'shared' | 'cancelled' | 'unsupported';

export type RecapProgressHandler = (progress: { current: number; total: number; label: string }) => void;

/** Turn a canvas into a PNG blob. */
export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('The image could not be created in this browser.'));
      },
      type,
      quality,
    );
  });
}

export function safeFileSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function shareFileName(statement: Statement, slide: SlideId, format: string, options: ShareOptions): string {
  const period = safeFileSlug(statement.period.yearLabel) || 'statement';
  const suffix = [options.hideAmounts ? 'no-amounts' : null, options.hideNames ? 'no-names' : null].filter(Boolean).join('-');
  return `opay-wrapped-${period}-${slide}-${format}${suffix ? `-${suffix}` : ''}.png`;
}

export function recapFileName(statement: Statement, options: ShareOptions): string {
  const period = safeFileSlug(statement.period.yearLabel) || 'statement';
  const suffix = [options.hideAmounts ? 'no-amounts' : null, options.hideNames ? 'no-names' : null].filter(Boolean).join('-');
  return `opay-wrapped-${period}-recap${suffix ? `-${suffix}` : ''}.pdf`;
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Give Safari a beat to start the download before revoking.
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadCanvas(canvas: HTMLCanvasElement, fileName: string): Promise<void> {
  const blob = await canvasToBlob(canvas);
  downloadBlob(blob, fileName);
}

/* -------------------------------------------------------------------------- */
/* Captions                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Platform-neutral caption for a share card. Amounts and names are masked in line
 * with the current ShareOptions, and the credit always links to the creator.
 */
export function buildCaption(statement: Statement, analysis: Analysis, slide: SlideId, options: ShareOptions): string {
  const period = statement.period.label;
  const demo = statement.meta.isDemo ? ' (sample demo)' : '';
  const opener = `My ${period} OPay Wrapped${demo}:`;
  const credit = `Made with ${BRAND.fullName} — unofficial. ${BRAND.creatorUrl}`;
  let hook = '';

  if (slide === 'cover') {
    hook = `${analysis.txCount} transactions, one very main-character year, and receipts for everything. Money went places — I have proof.`;
  } else if (slide === 'overview') {
    hook = `Money came. Money left. A whole economy happened: ${formatNaira(analysis.totalIn)} in and ${formatNaira(analysis.totalOut)} out across ${analysis.txCount} transactions. ${netCaption(analysis)}`;
  } else if (slide === 'biggest' && analysis.biggest) {
    const amount = formatNaira(analysis.biggest.amount);
    hook =
      analysis.biggest.direction === 'in'
        ? `One transaction stole the show: ${amount} landed in one go. The main character of my statement.`
        : `One transaction wore a suit: ${amount} left in a single move. The main character of my statement.`;
  } else if (slide === 'month' && analysis.peakMonth) {
    hook = `${analysis.peakMonth.fullLabel} had me moving differently: ${formatNaira(analysis.peakMonth.outflow)} went out — ${formatPercent(analysis.peakMonthShare)} of my money out for the year. The graph never lies.`;
  } else if (slide === 'recipients' && analysis.recipients[0]) {
    const top = analysis.recipients[0];
    const role = analysis.recipientsDirection === 'in' ? 'sender' : 'recipient';
    hook = `${top.name} showed up ${top.count} times on my statement this year — my most frequent ${role}. At this point it’s a relationship with a transaction history.`;
  } else if (slide === 'categories' && analysis.topCategory) {
    const top = analysis.topCategory;
    const second = analysis.categories[1];
    hook = `${top.label} took ${formatPercent(top.share)} of my money out this year${second ? `, with ${second.label} close behind at ${formatPercent(second.share)}` : ''}. Follow the money.`;
  } else if (slide === 'active-day' && analysis.activeDay) {
    const day = analysis.activeDay;
    hook = `${day.label} was my busiest money day: ${day.count} transaction${day.count === 1 ? '' : 's'} and ${formatNaira(day.totalIn + day.totalOut)} moved. The calendar knows what I did.`;
  } else if (slide === 'fees') {
    hook =
      analysis.fees.total === 0
        ? 'Not a single naira in fees this year. A clean sheet and a rare sight.'
        : `A moment of silence for fees: ${formatNaira(analysis.fees.total)} across ${analysis.fees.count} charge${analysis.fees.count === 1 ? '' : 's'} — ${formatPercent(analysis.fees.shareOfOut)} of my money out. Convenience had a price tag.`;
  } else if (slide === 'personality') {
    hook = `My money personality is ${analysis.persona.name}: ${analysis.persona.tagline} Eight types, one mirror — and it read me.`;
  } else if (slide === 'observations') {
    const first = analysis.observations[0];
    hook = first
      ? `Things my statement noticed about me: ${first.title}. ${(first.body.split(/(?<=[.!?])\s/)[0] ?? first.body).trim()}`
      : 'A few things the receipts noticed about me.';
  } else if (slide === 'finale') {
    hook = `That’s a wrap: ${analysis.txCount} transactions, money in, money out, and a money personality I can’t argue with (${analysis.persona.name}).`;
  }

  const body = hook ? `${opener} ${hook}` : `${opener} ${SLIDE_TITLES[slide]} — a year in money, with receipts.`;
  return maskCopy(`${body} ${credit}`, statement, analysis, options).replace(/\s+/g, ' ').trim();
}

/* -------------------------------------------------------------------------- */
/* Clipboard, native share & platform intents                                 */
/* -------------------------------------------------------------------------- */

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function canNativeShareFiles(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
  try {
    const probe = new File([new Blob(['x'], { type: 'text/plain' })], 'probe.txt', { type: 'text/plain' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

/** Share the rendered card as a real image file where the browser/device supports it. */
export async function shareCanvasFile(canvas: HTMLCanvasElement, fileName: string, text: string): Promise<ShareOutcome> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return 'unsupported';
  try {
    const blob = await canvasToBlob(canvas);
    const file = new File([blob], fileName, { type: 'image/png' });
    const payload: ShareData = { files: [file], text, title: BRAND.fullName };
    if (!navigator.canShare(payload)) return 'unsupported';
    await navigator.share(payload);
    return 'shared';
  } catch (error) {
    if ((error as DOMException | null)?.name === 'AbortError') return 'cancelled';
    return 'unsupported';
  }
}

export function xIntentUrl(text: string): string {
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
}

export function whatsappIntentUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function openIntent(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}

/* -------------------------------------------------------------------------- */
/* Complete recap PDF                                                         */
/* -------------------------------------------------------------------------- */

export interface RecapPdfInput {
  statement: Statement;
  analysis: Analysis;
  options: ShareOptions;
  onProgress?: RecapProgressHandler;
}

export interface RecapPdfResult {
  blob: Blob;
  fileName: string;
  pages: number;
}

const PDF_W = 1080;
const PDF_H = 1920;

/**
 * Build the complete 13-page recap PDF: every story chapter as a 9:16 page,
 * followed by the two full-recap appendix pages. Credit links point to Selim Abdulsalam.
 */
export async function buildRecapPdf({ statement, analysis, options, onProgress }: RecapPdfInput): Promise<RecapPdfResult> {
  const { jsPDF } = await import('jspdf');
  const chapters = buildChapters(analysis);
  const total = chapters.length + 2;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'px',
    format: [PDF_W, PDF_H],
    compress: true,
  });
  doc.setProperties({
    title: `${BRAND.fullName} — ${statement.period.label}`,
    subject: `Year-in-review recap for ${statement.period.label}${statement.meta.isDemo ? ' (sample demo statement)' : ''}`,
    author: BRAND.creatorName,
    creator: BRAND.fullName,
    keywords: 'OPay Wrapped, Selim Abdulsalam, year in review, unofficial',
  });

  let pageIndex = 0;
  const placePage = (canvas: HTMLCanvasElement, label: string) => {
    if (pageIndex > 0) doc.addPage([PDF_W, PDF_H], 'portrait');
    const image = canvas.toDataURL('image/jpeg', 0.92);
    doc.addImage(image, 'JPEG', 0, 0, PDF_W, PDF_H, `page-${pageIndex + 1}`, 'FAST');
    // Clickable author credit in the footer (and the header credit on every page).
    doc.link(0, PDF_H - 84, PDF_W, 64, { url: BRAND.creatorUrl });
    doc.link(318, 20, 96, 58, { url: BRAND.creatorUrl });
    pageIndex += 1;
    onProgress?.({ current: pageIndex, total, label });
  };

  for (const chapter of chapters) {
    onProgress?.({ current: pageIndex, total, label: `Rendering “${SLIDE_TITLES[chapter.id]}”` });
    const canvas = await renderShareCard({
      slide: chapter.id,
      format: 'story',
      statement,
      analysis,
      options,
    });
    placePage(canvas, `Page ${pageIndex + 1} · ${SLIDE_TITLES[chapter.id]}`);
    // Let the UI paint the progress between pages.
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
  }

  const appendices = await renderRecapAppendix(statement, analysis, options);
  appendices.forEach((canvas, index) => {
    placePage(canvas, `Page ${pageIndex + 1} · Full recap ${index + 1}/2`);
  });

  const blob = doc.output('blob');
  return { blob, fileName: recapFileName(statement, options), pages: pageIndex };
}
