import { weekdayHourLabel } from '../analyze';
import { categoryShortLabel } from '../categories';
import {
  activeDayCopy,
  activeDayHeadline,
  biggestCopy,
  biggestHeadline,
  categoriesCopy,
  categoriesHeadline,
  coverLead,
  displayName,
  feesCopy,
  feesHeadline,
  finaleCopy,
  finaleHeadline,
  netCaption,
  overviewCopy,
  overviewHeadline,
  peakCopy,
  peakHeadline,
  peakMonthName,
  recipientsCopy,
  recipientsHeadline,
} from '../copy';
import {
  MONTHS_SHORT,
  addDaysISO,
  dayIndexFromIso,
  formatISOShort,
  monthKeyFromISO,
  parseMonthKey,
  weekdayFromISO,
} from '../dates';
import { formatPercent, MASKED_AMOUNT, safeDivide } from '../money';
import { BRAND_COLORS as C } from '../opay-mark';
import { RENDERS } from '../renders';
import type { Analysis, CategoryBreakdown, DayActivity, Observation, ShareOptions, SlideId, Statement, Transaction } from '../types';
import {
  arcStroke,
  arrow,
  asterisk,
  barcode,
  circle,
  dashedRule,
  drawChromeFooter,
  drawChromeHeader,
  drawFitLine,
  drawImageAt,
  drawText,
  drawTracked,
  drawWrapped,
  ensureShareFonts,
  fillRect,
  fillRounded,
  fitSingleLine,
  loadImage,
  measureWrapped,
  rule,
  setFont,
  strokeCircle,
  strokeRounded,
  type Ctx,
} from './canvas-kit';
import { maskCopy, recipientPlaceholder, shareAmount } from './mask';

export type ShareFormat = 'portrait' | 'square' | 'story';

export const SHARE_FORMATS: Record<ShareFormat, { width: number; height: number; label: string; ratio: string; hint: string }> = {
  portrait: { width: 1080, height: 1350, label: 'Portrait', ratio: '4:5', hint: 'Feed posts' },
  square: { width: 1080, height: 1080, label: 'Square', ratio: '1:1', hint: 'Feed + X' },
  story: { width: 1080, height: 1920, label: 'Story', ratio: '9:16', hint: 'Stories + TikTok' },
};

export const SLIDE_TITLES: Record<SlideId, string> = {
  cover: 'Cover',
  overview: 'The big picture',
  biggest: 'Main character',
  month: 'Peak month',
  recipients: 'Your VIPs',
  categories: 'Where it went',
  'active-day': 'Busiest day',
  fees: 'Fees, honestly',
  personality: 'Money personality',
  observations: 'Things we noticed',
  finale: 'That’s a wrap',
};

interface RenderSet {
  card: HTMLImageElement;
  receipt: HTMLImageElement;
  coins: HTMLImageElement;
  loop: HTMLImageElement;
  thankyou: HTMLImageElement;
}

interface Board {
  ctx: Ctx;
  W: number;
  H: number;
  M: number;
  format: ShareFormat;
  compact: boolean;
  tall: boolean;
  statement: Statement;
  analysis: Analysis;
  options: ShareOptions;
  imgs: RenderSet;
  contentTop: number;
  contentBottom: number;
  mc: (text: string) => string;
  amt: (value: number, cfg?: { sign?: boolean }) => string;
}

function makeBoard(
  ctx: Ctx,
  format: ShareFormat,
  statement: Statement,
  analysis: Analysis,
  options: ShareOptions,
  imgs: RenderSet,
): Board {
  const { width: W, height: H } = SHARE_FORMATS[format];
  const compact = format === 'square';
  const tall = format === 'story';
  const M = 72;
  const contentTop = compact ? 132 : tall ? 184 : 160;
  const contentBottom = H - 114;
  return {
    ctx,
    W,
    H,
    M,
    format,
    compact,
    tall,
    statement,
    analysis,
    options,
    imgs,
    contentTop,
    contentBottom,
    mc: (text) => maskCopy(text, statement, analysis, options),
    amt: (value, cfg) => shareAmount(value, options, cfg),
  };
}

function header(b: Board, rightLabel: string, onDark: boolean) {
  drawChromeHeader(b.ctx, b.W, b.M, b.compact ? 34 : 40, { onDark, rightLabel, periodLabel: b.statement.period.shortLabel });
}

function footer(b: Board, onDark: boolean) {
  drawChromeFooter(b.ctx, b.W, b.H, b.M, onDark);
}

function drawTag(b: Board, text: string, x: number, y: number, opts: { bg: string; fg: string; size?: number; padX?: number; padY?: number; tracking?: number }): void {
  const { ctx } = b;
  const size = opts.size ?? 13;
  const padX = opts.padX ?? 14;
  const padY = opts.padY ?? 9;
  const tracking = opts.tracking ?? 1.6;
  const str = text.toUpperCase();
  setFont(ctx, size, 500, 'mono');
  const tw = [...str].reduce((sum, ch) => sum + ctx.measureText(ch).width, 0) + Math.max(0, str.length - 1) * tracking;
  fillRect(ctx, x, y, tw + padX * 2, size + padY * 2, opts.bg);
  drawTracked(ctx, text, x + padX, y + padY, { size, color: opts.fg, tracking, weight: 500 });
}

function pick(b: Board, portrait: number, square: number, story: number): number {
  return b.format === 'square' ? square : b.format === 'story' ? story : portrait;
}

/* -------------------------------------------------------------------------- */
/* Shared drawing pieces                                                      */
/* -------------------------------------------------------------------------- */

function drawCoverArt(b: Board, cx: number, cy: number, size: number) {
  const { ctx, statement } = b;
  strokeCircle(ctx, cx, cy, size * 0.37, C.mint, Math.max(24, size * 0.085));
  strokeCircle(ctx, cx, cy, size * 0.49, 'rgba(246,242,231,0.2)', 2, [4, 11]);
  drawImageAt(ctx, b.imgs.card, cx, cy, size, -0.045);
  const tagText = `YEAR WITH RECEIPTS · ${statement.period.yearLabel}`;
  setFont(ctx, 13, 500, 'mono');
  const textW = ctx.measureText(tagText).width + tagText.length * 1.4;
  const w = textW + 28;
  const h = 38;
  ctx.save();
  ctx.translate(cx + size * 0.04, cy + size * 0.34);
  ctx.rotate(-0.07);
  fillRect(ctx, -w / 2, -h / 2, w, h, C.gold);
  drawTracked(ctx, tagText, 0, -7, { size: 13, color: C.indigo950, tracking: 1.4, align: 'center' });
  ctx.restore();
}

function drawMoneyBlock(b: Board, y: number, width: number, label: string, amount: string, direction: 'in' | 'out', sub: string, first: boolean): number {
  const { ctx, M } = b;
  rule(ctx, M, y, M + width, C.ink, first ? 2 : 1.5);
  y += pick(b, 16, 16, 24);
  const icon = pick(b, 44, 44, 54);
  fillRect(ctx, M, y, icon, icon, direction === 'in' ? C.mint : C.gold);
  arrow(ctx, M + icon / 2, y + icon / 2, icon * 0.68, direction, C.indigo950);
  drawTracked(ctx, label, M + icon + 14, y + 7, { size: pick(b, 13, 13, 15), color: C.inkSoft, tracking: 1.9, maxWidth: width - icon - 14 });
  drawText(ctx, sub, M + icon + 14, y + 25, { size: pick(b, 16.5, 16.5, 20.5), weight: 500, color: C.muted, maxWidth: width - icon - 14 });
  y += pick(b, 58, 58, 70);
  const maxSize = pick(b, 98, 88, 128);
  const size = fitSingleLine(ctx, amount, { maxWidth: width, maxSize, minSize: 44, weight: 780, family: 'display' });
  drawText(ctx, amount, M, y, { size, weight: 780, family: 'display', color: C.indigo900 });
  return y + size + pick(b, 24, 22, 36);
}

function biggestDisplayName(b: Board, tx: Transaction): string {
  if (!b.options.hideNames) return tx.counterparty;
  if (tx.direction === 'in') return tx.category === 'loans' ? 'A lender' : 'A client';
  if (tx.category === 'shopping') return 'A favourite shop';
  if (tx.category === 'food') return 'A favourite food spot';
  if (tx.category === 'bills') return 'A regular bill';
  return 'A regular spot';
}

function recipientTopName(b: Board, person: Analysis['recipients'][number], index: number, incoming: boolean): string {
  if (!b.options.hideNames) return person.name;
  if (incoming) return person.kind === 'person' ? (index === 0 ? 'A generous sender' : 'A familiar sender') : 'A familiar biller';
  return recipientPlaceholder(person, index);
}

/* -------------------------------------------------------------------------- */
/* 01 — Cover                                                                 */
/* -------------------------------------------------------------------------- */

function paintCover(b: Board) {
  const { ctx, W, H, M, statement, analysis } = b;
  fillRect(ctx, 0, 0, W, H, C.indigo900);
  strokeCircle(ctx, W * 0.86, H * 0.42, W * 0.3, 'rgba(29,207,159,0.16)', W * 0.058);
  strokeCircle(ctx, W * 0.86, H * 0.42, W * 0.36, 'rgba(246,242,231,0.18)', 1.5, [4, 11]);
  strokeCircle(ctx, M * 0.4, H * 0.91, W * 0.22, 'rgba(246,242,231,0.15)', 1.5, [3, 10]);
  header(b, `${statement.period.yearLabel} EDITION · UNOFFICIAL`, true);
  footer(b, true);

  const name = displayName(statement, b.options.hideNames);
  const lines = name ? [`${name}, your`, 'money went', 'places.'] : ['Your money', 'went', 'places.'];
  const maxSize = pick(b, 114, 94, 128);
  let size = maxSize;
  for (const line of lines) {
    size = Math.min(size, fitSingleLine(ctx, line, { maxWidth: W - M * 2, maxSize, minSize: 44, weight: 800, family: 'display' }));
  }
  const lineH = size * 0.94;
  let y = b.contentTop + (b.tall ? 18 : 8);
  lines.forEach((line, index) => {
    const isLast = index === lines.length - 1;
    const color = index === 0 && name ? C.gold : C.onDark;
    if (isLast) {
      setFont(ctx, size, 800, 'display');
      const ww = ctx.measureText(line).width;
      fillRect(ctx, M - 8, y + size * 0.07, ww + 16, size * 0.82, C.mint);
      drawText(ctx, line, M, y, { size, weight: 800, family: 'display', color: C.indigo950 });
    } else {
      drawText(ctx, line, M, y, { size, weight: 800, family: 'display', color });
    }
    y += lineH;
  });
  const titleBottom = y;

  const leadWidth = b.tall ? 690 : b.compact ? 520 : 470;
  const leadSize = pick(b, 26, 23, 30);
  const leadY = titleBottom + pick(b, 20, 18, 26);
  const leadEnd = drawWrapped(ctx, b.mc(coverLead(statement)), M, leadY, leadWidth, {
    size: leadSize,
    weight: 450,
    color: C.onDarkMuted,
    lineHeight: 1.52,
  });
  const metaY = leadEnd + pick(b, 18, 14, 22);
  const metaText = `${analysis.txCount} TRANSACTIONS · ${analysis.persona.name.toUpperCase()} · ${statement.period.label.toUpperCase()}`;
  drawText(ctx, metaText, M, metaY, {
    size: pick(b, 12.5, 11.5, 13.5),
    weight: 500,
    family: 'mono',
    color: C.onDarkMuted,
    maxWidth: b.tall ? W - M * 2 : leadWidth,
  });

  if (b.tall) {
    const artSize = 760;
    const cx = W - M - 292;
    const cy = Math.min(b.contentBottom - 86 - artSize / 2, metaY + 60 + artSize / 2);
    drawCoverArt(b, cx, cy, artSize);
    drawTag(b, 'YEAR WITH RECEIPTS', M, b.contentBottom - 128, { bg: C.gold, fg: C.indigo950, size: 13.5, padX: 14, padY: 9 });
    rule(ctx, M, b.contentBottom - 58, M + 300, 'rgba(246,242,231,0.24)', 1.5);
    drawTracked(ctx, 'Read the receipts', M, b.contentBottom - 42, { size: 11.5, color: C.onDarkMuted, tracking: 1.8 });
  } else {
    const artSize = b.compact ? 420 : 486;
    const cx = W - M - artSize * 0.42;
    const artTop = titleBottom + pick(b, 22, 24, 0);
    const cy = artTop + artSize / 2;
    drawCoverArt(b, cx, cy, artSize);
    if (!b.compact) {
      const noteY = b.contentBottom - 98;
      rule(ctx, M, noteY - 14, M + 260, 'rgba(246,242,231,0.24)', 1.5);
      drawTracked(ctx, 'The year in naira, with receipts', M, noteY, { size: 11.5, color: C.onDarkMuted, tracking: 1.8 });
      drawText(ctx, 'Unofficial · made to share', M, noteY + 24, { size: 15, weight: 500, color: C.onDarkMuted });
    }
  }
}

/* -------------------------------------------------------------------------- */
/* 02 — Overview                                                              */
/* -------------------------------------------------------------------------- */

function paintOverview(b: Board) {
  const { ctx, W, H, M, analysis } = b;
  fillRect(ctx, 0, 0, W, H, C.paper);
  header(b, 'THE BIG PICTURE · 02 / 11', false);
  footer(b, false);

  const topOffset = b.tall ? 118 : 0;
  drawTracked(ctx, 'The big picture', M, b.contentTop + topOffset, { size: pick(b, 13, 13, 15), color: C.indigo900, tracking: 2.1 });
  let y = b.contentTop + topOffset + 26;
  y = drawWrapped(ctx, overviewHeadline(analysis), M, y, W - M * 2, {
    size: pick(b, 78, 64, 90),
    weight: 780,
    family: 'display',
    color: C.indigo950,
    lineHeight: 0.95,
  });
  y += pick(b, 14, 12, 18);
  y = drawWrapped(ctx, b.mc(overviewCopy(analysis)), M, y, pick(b, 820, 760, 900), {
    size: pick(b, 25, 22, 30),
    weight: 450,
    color: C.inkSoft,
    lineHeight: 1.48,
  });
  y += pick(b, 30, 20, 54);

  const blockW = pick(b, 716, 668, 806);
  const artSize = pick(b, 410, 310, 560);
  const artCx = W - M - artSize * 0.38;
  const artCy = b.contentBottom - artSize * 0.4;
  drawImageAt(ctx, b.imgs.coins, artCx, artCy, artSize, -0.03);

  y = drawMoneyBlock(b, y, blockW, 'MONEY IN', b.amt(analysis.totalIn), 'in', `${analysis.inCount} credit${analysis.inCount === 1 ? '' : 's'} · avg ${b.amt(analysis.avgIn)}`, true);
  y = drawMoneyBlock(b, y, blockW, 'MONEY OUT', b.amt(analysis.totalOut), 'out', `${analysis.outCount} debit${analysis.outCount === 1 ? '' : 's'} · avg ${b.amt(analysis.avgOut)}`, false);

  rule(ctx, M, y, M + blockW, C.ink, 1.5);
  y += pick(b, 15, 15, 22);
  drawTracked(ctx, analysis.net >= 0 ? 'Net left over' : 'Net difference', M, y, { size: pick(b, 12.5, 12.5, 14.5), color: C.inkSoft, tracking: 1.8 });
  const netText = b.amt(analysis.net, { sign: true });
  const netSize = fitSingleLine(ctx, netText, { maxWidth: blockW, maxSize: pick(b, 54, 46, 72), minSize: 28, weight: 760, family: 'display' });
  drawText(ctx, netText, M, y + pick(b, 20, 20, 28), { size: netSize, weight: 760, family: 'display', color: analysis.net < 0 ? C.coral : C.indigo950 });
  y += pick(b, 20, 20, 28) + netSize + pick(b, 8, 8, 14);
  drawText(ctx, netCaption(analysis), M, y, { size: pick(b, 20, 18, 24.5), weight: 450, color: C.muted, maxWidth: blockW });

  drawText(ctx, 'Mirrored internal transfers excluded from both totals. Fees included in money out.', M, b.contentBottom - 14, {
    size: 14,
    weight: 450,
    color: C.muted,
    maxWidth: W - M * 2,
  });
}

/* -------------------------------------------------------------------------- */
/* 03 — Main character                                                        */
/* -------------------------------------------------------------------------- */

function paintBiggest(b: Board) {
  const { ctx, W, H, M, analysis } = b;
  const tx = analysis.biggest;
  if (!tx) return;
  fillRect(ctx, 0, 0, W, H, C.indigo950);
  strokeCircle(ctx, M * 0.2, H * 0.16, 260, 'rgba(244,201,93,0.2)', 1.5, [3, 11]);
  header(b, 'THE MAIN CHARACTER · 03 / 11', true);
  footer(b, true);

  const isIn = tx.direction === 'in';
  const showArt = !b.compact;
  const artSize = pick(b, 300, 0, 400);
  const textW = showArt ? W - M * 2 - artSize * 0.74 : W - M * 2;
  const headline = biggestHeadline(tx.direction);
  const copyText = b.mc(biggestCopy(analysis));
  const headSize = pick(b, 96, 76, 114);
  const copySize = pick(b, 26, 23, 32.5);
  const headM = measureWrapped(ctx, headline, textW, { size: headSize, weight: 800, family: 'display', lineHeight: 0.94 });
  const copyM = measureWrapped(ctx, copyText, textW, { size: copySize, weight: 450, family: 'body', lineHeight: 1.48 });

  // Receipt ticket measurements
  const ticketX = M;
  const ticketW = W - M * 2;
  const pad = pick(b, 34, 28, 50);
  const innerW = ticketW - pad * 2;
  const merchant = biggestDisplayName(b, tx);
  const desc = b.mc(tx.description);
  const catLabel = categoryShortLabel(tx.category).toUpperCase();
  const descSize = pick(b, 20.5, 18.5, 27);
  const merchantMax = pick(b, 52, 46, 74);
  setFont(ctx, merchantMax, 780, 'display');
  const merchantSize = fitSingleLine(ctx, merchant, { maxWidth: innerW - 150, maxSize: merchantMax, minSize: 24, weight: 780, family: 'display' });
  const descM = measureWrapped(ctx, desc, innerW - 140, { size: descSize, weight: 450, family: 'body', lineHeight: 1.42 }, 2);
  const amountText = b.amt(tx.amount);
  const amountSize = fitSingleLine(ctx, amountText, { maxWidth: innerW, maxSize: pick(b, 98, 86, 144), minSize: 42, weight: 800, family: 'display' });
  const topRowH = pick(b, 18, 16, 24);
  const dashGap = pick(b, 14, 12, 20);
  const merchantH = merchantSize * 1.08;
  const descGap = pick(b, 14, 14, 16);
  const amountH = amountSize * 0.95;
  const amountGap = pick(b, 16, 14, 24);
  const ruleGap = pick(b, 12, 11, 16);
  const metaH = pick(b, 16, 16, 22);
  const metaGap = pick(b, 14, 14, 20);
  const barcodeH = pick(b, 32, 30, 58);
  const barcodeGap = pick(b, 10, 10, 14);
  const serialH = pick(b, 14, 14, 18);
  const ticketContentH =
    topRowH +
    dashGap * 2 +
    merchantH +
    8 +
    descM.height +
    descGap +
    amountH +
    amountGap +
    ruleGap +
    metaH +
    metaGap +
    barcodeH +
    barcodeGap +
    serialH;
  const ticketH = pad + ticketContentH + pad;

  const gapAfterCopy = pick(b, 32, 26, 46);
  const groupH = 25 + headM.height + 14 + copyM.height + gapAfterCopy + ticketH;
  const slack = Math.max(0, b.contentBottom - b.contentTop - groupH);
  const startY = b.contentTop + slack * (b.tall ? 0.44 : 0.36);

  if (showArt) {
    drawImageAt(ctx, b.imgs.receipt, W - M - artSize * 0.38, startY + artSize * 0.38 + 4, artSize, 0.06);
  }

  drawTracked(ctx, 'The main character', M, startY, { size: 13, color: C.gold, tracking: 2.1 });
  let y = drawWrapped(ctx, headline, M, startY + 25, textW, {
    size: headSize,
    weight: 800,
    family: 'display',
    color: C.onDark,
    lineHeight: 0.94,
  });
  y += 14;
  y = drawWrapped(ctx, copyText, M, y, textW, {
    size: copySize,
    weight: 450,
    family: 'body',
    color: C.onDarkMuted,
    lineHeight: 1.48,
  });
  y += gapAfterCopy;

  // Hard print shadow, then the paper ticket.
  fillRect(ctx, ticketX + 10, y + 10, ticketW, ticketH, isIn ? C.mint : C.gold);
  fillRect(ctx, ticketX, y, ticketW, ticketH, C.paperBright);
  ctx.save();
  ctx.beginPath();
  ctx.rect(ticketX, y, ticketW, ticketH);
  ctx.clip();

  let ty = y + pad;
  drawTracked(ctx, 'Biggest single transaction', ticketX + pad, ty, { size: pick(b, 12, 12, 15), color: C.inkSoft, tracking: 1.8, maxWidth: innerW - 170 });
  drawTracked(ctx, isIn ? 'Money in' : 'Money out', ticketX + ticketW - pad, ty, { size: pick(b, 12, 12, 15), color: C.indigo700, tracking: 1.8, align: 'right' });
  ty += topRowH + dashGap;
  dashedRule(ctx, ticketX + pad, ty, ticketX + ticketW - pad, 'rgba(33,15,96,0.38)', 1.5, [7, 7]);
  ty += dashGap;

  drawText(ctx, merchant, ticketX + pad, ty, { size: merchantSize, weight: 780, family: 'display', color: C.indigo950, maxWidth: innerW - 140 });
  // Category tag on the right
  drawTracked(ctx, catLabel, ticketX + ticketW - pad, ty + pick(b, 8, 8, 12), { size: pick(b, 11.5, 11.5, 14), color: C.indigo950, tracking: 1.6, align: 'right', maxWidth: 150 });
  ty += merchantH + 8;
  ty = drawWrapped(ctx, desc, ticketX + pad, ty, innerW - 140, { size: descSize, weight: 450, color: C.muted, lineHeight: 1.42, maxLines: 2 });
  ty += descGap;
  drawText(ctx, amountText, ticketX + pad, ty, { size: amountSize, weight: 800, family: 'display', color: C.indigo950, maxWidth: innerW });
  ty += amountH + amountGap;
  rule(ctx, ticketX + pad, ty, ticketX + ticketW - pad, C.borderStrong, 1);
  ty += ruleGap;
  const meta = [formatISOShort(tx.date), tx.time ? `at ${tx.time.slice(0, 5)}` : null, tx.channel || 'OPay', categoryShortLabel(tx.category)].filter(Boolean).join('  ·  ');
  drawTracked(ctx, meta, ticketX + pad, ty, { size: pick(b, 11.5, 11.5, 14), color: C.inkSoft, tracking: 1.4, maxWidth: innerW });
  ty += metaH + metaGap;
  barcode(ctx, ticketX + pad, ty, innerW * 0.58, barcodeH, C.indigo950);
  ty += barcodeH + barcodeGap;
  drawTracked(ctx, `KEEP THIS SLIP · ${tx.reference.slice(0, 16) || 'NO REFERENCE'}`, ticketX + pad, ty, { size: pick(b, 10.5, 10.5, 12.5), color: C.muted, tracking: 1.4, maxWidth: innerW });
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* 04 — Peak month                                                            */
/* -------------------------------------------------------------------------- */

function paintMonth(b: Board) {
  const { ctx, W, H, M, analysis, statement } = b;
  const peak = analysis.peakMonth;
  if (!peak) return;
  fillRect(ctx, 0, 0, W, H, C.mint);
  strokeCircle(ctx, W + 30, H * 0.24, 240, 'rgba(17,8,51,0.12)', 42);
  header(b, 'THE MONTH THAT WENT HARDER · 04 / 11', false);
  footer(b, false);

  const badgeSize = pick(b, 196, 146, 218);
  const badgeLabel = peakMonthName(analysis, statement).toUpperCase();
  const badgeW = Math.min(W - M * 2 - 500, 340);
  drawTracked(ctx, 'Top month', W - M, b.contentTop - 6, { size: 12, color: C.indigo950, tracking: 2, align: 'right' });
  drawFitLine(ctx, badgeLabel, W - M, b.contentTop + 8, { size: badgeSize, weight: 800, family: 'display', color: C.indigo950, align: 'right', maxWidth: badgeW, minSize: 92 });
  drawTracked(ctx, `${peak.year} · highest money out`, W - M, b.contentTop + badgeSize * 0.82 + 16, { size: 11, color: 'rgba(17,8,51,0.7)', tracking: 1.5, align: 'right', maxWidth: badgeW });

  const textW = b.compact ? 640 : b.tall ? 552 : 606;
  drawTracked(ctx, 'The month that went harder', M, b.contentTop, { size: 13, color: C.indigo950, tracking: 2.1 });
  let y = b.contentTop + 26;
  y = drawWrapped(ctx, peakHeadline(analysis, statement), M, y, textW, {
    size: pick(b, 82, 68, 92),
    weight: 800,
    family: 'display',
    color: C.indigo950,
    lineHeight: 0.94,
  });
  y += 14;
  y = drawWrapped(ctx, b.mc(peakCopy(analysis, statement)), M, y, textW, {
    size: pick(b, 24, 21.5, 27),
    weight: 450,
    color: C.inkSoft,
    lineHeight: 1.48,
  });

  const shadow = 10;
  const maxChartH = pick(b, 600, 470, 1010);
  const chartY = y + pick(b, 26, 20, 34);
  const chartH = Math.min(b.contentBottom - 40 - chartY, maxChartH);
  if (chartH < 260) return;
  const chartW = W - M * 2;
  fillRect(ctx, M + shadow, chartY + shadow, chartW, chartH, C.indigo950);
  fillRect(ctx, M, chartY, chartW, chartH, C.paperBright);

  const pad = pick(b, 28, 24, 34);
  const insideX = M + pad;
  const insideW = chartW - pad * 2;
  let cy = chartY + pad;
  drawTracked(ctx, 'Money out, month by month', insideX, cy, { size: 12, color: C.inkSoft, tracking: 1.8 });
  drawTracked(ctx, 'Peak in gold', M + chartW - pad, cy, { size: 12, color: C.gold500, tracking: 1.8, align: 'right' });
  cy += 22;
  rule(ctx, insideX, cy, insideX + insideW, C.ink, 1.5);
  cy += 16;

  const footerRowH = 34;
  const plotTop = cy;
  const labelY = chartY + chartH - pad - footerRowH - 12;
  const plotBottom = labelY - 12;
  const plotH = Math.max(80, plotBottom - plotTop);
  const months = analysis.months;
  const maxOut = Math.max(1, ...months.map((m) => m.outflow));
  const n = Math.max(1, months.length);
  const colW = insideW / n;
  const barW = Math.min(pick(b, 44, 30, 40), colW * 0.58);
  const labelEvery = n <= 12 ? 1 : Math.ceil(n / 12);
  const avgPct = Math.min(1, analysis.monthlyAverageOut / maxOut);
  const avgY = plotBottom - plotH * avgPct;
  if (analysis.monthlyAverageOut > 0) {
    dashedRule(ctx, insideX, avgY, insideX + insideW, 'rgba(33,15,96,0.32)', 1.5, [5, 6]);
    drawTracked(ctx, `AVG ${b.amt(analysis.monthlyAverageOut)}`, insideX + insideW, avgY - 18, { size: 10.5, color: C.muted, tracking: 1.2, align: 'right' });
  }
  months.forEach((month, index) => {
    const h = (month.outflow / maxOut) * plotH;
    const x = insideX + index * colW + (colW - barW) / 2;
    const isPeak = month.key === peak.key;
    if (h > 0) {
      fillRect(ctx, x, plotBottom - h, barW, h, isPeak ? C.gold : C.indigo900);
      if (isPeak) fillRect(ctx, x, plotBottom - h, barW, 3, C.ink);
    }
    if (index % labelEvery === 0 || isPeak) {
      drawText(ctx, month.shortLabel.toUpperCase(), insideX + index * colW + colW / 2, labelY, {
        size: n > 12 ? 10 : 12,
        weight: isPeak ? 600 : 500,
        family: 'mono',
        color: isPeak ? C.ink : C.muted,
        align: 'center',
      });
      if (isPeak) fillRect(ctx, insideX + index * colW + colW / 2 - 10, labelY + 17, 20, 2.5, C.gold500);
    }
  });
  rule(ctx, insideX, insideX > 0 ? labelY - 12 : labelY, insideX + insideW, 'rgba(33,15,96,0.2)', 1);

  const footY = chartY + chartH - pad - 22;
  drawText(ctx, `Highest month: ${peak.fullLabel}`, insideX, footY, { size: pick(b, 17.5, 15.5, 20), weight: 550, color: C.inkSoft, maxWidth: insideW * 0.46 });
  drawText(ctx, `${b.amt(peak.outflow)} out · ${formatPercent(analysis.peakMonthShare)} of money out`, insideX + insideW, footY, {
    size: pick(b, 17.5, 15.5, 20),
    weight: 600,
    color: C.indigo950,
    align: 'right',
    maxWidth: insideW * 0.52,
  });
}

/* -------------------------------------------------------------------------- */
/* 05 — Recipients                                                            */
/* -------------------------------------------------------------------------- */

function paintRecipients(b: Board) {
  const { ctx, W, H, M, analysis } = b;
  const top = analysis.recipients[0];
  if (!top) return;
  const incoming = analysis.recipientsDirection === 'in';
  fillRect(ctx, 0, 0, W, H, C.indigo900);
  strokeCircle(ctx, W + 40, H * 0.8, 230, 'rgba(29,207,159,0.12)', 44);
  header(b, `${incoming ? 'YOUR SENDERS' : 'YOUR VIPS'} · 05 / 11`, true);
  footer(b, true);

  drawTracked(ctx, incoming ? 'Your senders' : 'Your VIPs', M, b.contentTop, { size: pick(b, 13, 13, 15), color: C.mint300, tracking: 2.1 });
  let y = b.contentTop + 25;
  y = drawWrapped(ctx, recipientsHeadline(analysis), M, y, W - M * 2, {
    size: pick(b, 82, 64, 94),
    weight: 800,
    family: 'display',
    color: C.onDark,
    lineHeight: 0.94,
  });
  y += pick(b, 14, 12, 18);
  y = drawWrapped(ctx, b.mc(recipientsCopy(analysis)), M, y, W - M * 2 - 10, {
    size: pick(b, 25, 21, 30),
    weight: 450,
    color: C.onDarkMuted,
    lineHeight: 1.46,
  });
  y += pick(b, 22, 18, 60);

  const pad = pick(b, 28, 22, 42);
  const panelW = W - M * 2;
  const topName = recipientTopName(b, top, 0, incoming);
  const nameOffset = pick(b, 58, 54, 80);
  setFont(ctx, 60, 800, 'display');
  const nameSize = fitSingleLine(ctx, topName, { maxWidth: panelW - pad * 2, maxSize: pick(b, 64, 52, 88), minSize: 26, weight: 800, family: 'display' });
  const panelH = pad + (nameOffset - 4) + 10 + nameSize * 1.08 + 14 + 12 + 28 + 10 + pad - 4;
  fillRect(ctx, M + 9, y + 9, panelW, panelH, C.mint);
  fillRect(ctx, M, y, panelW, panelH, C.paperBright);
  drawText(ctx, '01', M + pad, y + pad - 2, { size: pick(b, 56, 46, 68), weight: 800, family: 'display', color: C.gold500 });
  drawTracked(ctx, incoming ? 'Most frequent sender' : 'Most frequent recipient', M + panelW - pad, y + pad + pick(b, 8, 8, 12), { size: pick(b, 11.5, 11.5, 14), color: C.indigo700, tracking: 1.8, align: 'right' });
  drawText(ctx, topName, M + pad, y + pad + nameOffset, { size: nameSize, weight: 800, family: 'display', color: C.indigo950, maxWidth: panelW - pad * 2 });
  const statsY = y + panelH - pad - 24;
  dashedRule(ctx, M + pad, statsY - 18, M + panelW - pad, 'rgba(33,15,96,0.34)', 1.5, [6, 6]);
  drawText(ctx, `${top.count}× transactions`, M + pad, statsY, { size: pick(b, 21, 18, 25), weight: 600, color: C.indigo950 });
  drawText(ctx, `${b.amt(top.total)} moved`, M + pad + panelW * 0.32, statsY, { size: pick(b, 21, 18, 25), weight: 500, color: C.inkSoft, maxWidth: panelW * 0.36 });
  drawText(ctx, `${formatPercent(top.shareOfOut)} of money ${incoming ? 'in' : 'out'}`, M + panelW - pad, statsY, {
    size: pick(b, 21, 18, 25),
    weight: 500,
    color: C.inkSoft,
    align: 'right',
    maxWidth: panelW * 0.32,
  });
  y += panelH + pick(b, 28, 20, 64);

  const rest = analysis.recipients.slice(1, 5);
  if (rest.length === 0) {
    const boxH = pick(b, 120, 100, 170);
    strokeRounded(ctx, M, y, panelW, boxH, 4, 'rgba(246,242,231,0.28)', 1.5);
    drawWrapped(ctx, 'One name. All the appearances. A short list, and a very clear main character.', M + 26, y + (boxH - 62) / 2, panelW - 52, {
      size: pick(b, 27, 23, 30),
      weight: 650,
      family: 'display',
      color: C.onDark,
      lineHeight: 1.18,
      maxLines: 2,
    });
    return;
  }
  drawTracked(ctx, 'Next on the list', M, y, { size: pick(b, 11.5, 11.5, 14), color: C.onDarkMuted, tracking: 1.9 });
  y += pick(b, 24, 24, 30);
  rule(ctx, M, y, W - M, 'rgba(246,242,231,0.24)', 1.5);
  /* Fit every remaining person inside the space left above the footer. */
  const wantedRowH = pick(b, 96, 72, 146);
  const rowSpace = b.contentBottom - y;
  const rowH = Math.min(wantedRowH, Math.floor(rowSpace / rest.length));
  const maxNameSize = pick(b, 36, 28, 46);
  const countSize = pick(b, 24, 19, 30);
  const detailSize = pick(b, 17.5, 14, 22);
  const digitSize = pick(b, 30, 23, 36);
  const barH = pick(b, 5, 4, 6);
  const gapNameBar = pick(b, 9, 6, 13);
  const gapBarDetail = pick(b, 5, 4, 8);
  rest.forEach((person, index) => {
    const name = b.options.hideNames ? recipientPlaceholder(person, index + 1) : person.name;
    setFont(ctx, maxNameSize, 700, 'display');
    const nameSize = fitSingleLine(ctx, name, { maxWidth: panelW - 190, maxSize: maxNameSize, minSize: 18, weight: 700, family: 'display' });
    const contentH = nameSize * 0.98 + gapNameBar + barH + gapBarDetail + detailSize * 1.28;
    const cy = y + Math.max(8, (rowH - contentH) / 2);
    drawFitLine(ctx, String(index + 2).padStart(2, '0'), M, cy + 2, { size: digitSize, weight: 760, family: 'display', color: C.gold, maxWidth: 48, minSize: 18 });
    drawText(ctx, name, M + 52, cy, { size: nameSize, weight: 700, family: 'display', color: C.onDark, maxWidth: panelW - 190 });
    drawText(ctx, `${person.count}×`, W - M, cy + 2, { size: countSize, weight: 500, family: 'mono', color: C.mint300, align: 'right' });
    // Count bar + value line
    const barY = cy + nameSize * 0.98 + gapNameBar;
    const barW = panelW - 60;
    fillRect(ctx, M + 52, barY, barW, barH, 'rgba(246,242,231,0.12)');
    fillRect(ctx, M + 52, barY, barW * Math.max(0.06, safeDivide(person.count, top.count)), barH, C.mint);
    drawText(ctx, `${person.categoryLabel} · ${b.amt(person.total)} · ${formatPercent(person.shareOfOut)} of money ${incoming ? 'in' : 'out'}`, M + 52, barY + barH + gapBarDetail, {
      size: detailSize,
      weight: 500,
      color: C.onDarkMuted,
      maxWidth: barW,
    });
    y += rowH;
    rule(ctx, M, y, W - M, 'rgba(246,242,231,0.16)', 1);
  });
}

/* -------------------------------------------------------------------------- */
/* 06 — Categories                                                            */
/* -------------------------------------------------------------------------- */

interface Slice {
  key: string;
  label: string;
  shortLabel: string;
  amount: number;
  count: number;
  share: number;
  color: string;
}

function buildSlices(categories: CategoryBreakdown[]): Slice[] {
  if (categories.length <= 6) {
    return categories.map((c) => ({
      key: c.key,
      label: c.label,
      shortLabel: categoryShortLabel(c.key),
      amount: c.amount,
      count: c.count,
      share: c.share,
      color: c.color,
    }));
  }
  const top = categories.slice(0, 5);
  const rest = categories.slice(5);
  return [
    ...top.map((c) => ({
      key: c.key,
      label: c.label,
      shortLabel: categoryShortLabel(c.key),
      amount: c.amount,
      count: c.count,
      share: c.share,
      color: c.color,
    })),
    {
      key: 'rest',
      label: 'Everything else',
      shortLabel: 'Other',
      amount: rest.reduce((sum, c) => sum + c.amount, 0),
      count: rest.reduce((sum, c) => sum + c.count, 0),
      share: rest.reduce((sum, c) => sum + c.share, 0),
      color: '#B7B2A6',
    },
  ];
}

function paintCategories(b: Board) {
  const { ctx, W, H, M, analysis } = b;
  fillRect(ctx, 0, 0, W, H, C.paper);
  header(b, 'WHERE IT WENT · 06 / 11', false);
  footer(b, false);

  drawTracked(ctx, 'Where it went', M, b.contentTop, { size: 13, color: C.indigo900, tracking: 2.1 });
  let y = b.contentTop + 25;
  y = drawWrapped(ctx, categoriesHeadline(analysis), M, y, W - M * 2, {
    size: pick(b, 78, 64, 88),
    weight: 800,
    family: 'display',
    color: C.indigo950,
    lineHeight: 0.94,
  });
  y += 14;
  y = drawWrapped(ctx, b.mc(categoriesCopy(analysis)), M, y, W - M * 2 - 20, {
    size: pick(b, 24, 21, 28),
    weight: 450,
    color: C.inkSoft,
    lineHeight: 1.48,
  });

  const slices = buildSlices(analysis.categories);
  if (slices.length === 0) return;
  const gapAngle = 0.024;

  if (b.tall) {
    const D = 590;
    const thick = 88;
    const r = (D - thick) / 2;
    const legendRows = Math.ceil(slices.length / 2);
    const legendH = 44 + legendRows * 68;
    const groupH = D + 54 + legendH;
    const gy = y + 24 + Math.max(0, (b.contentBottom - y - 24 - groupH) * 0.44);
    const cx = W / 2;
    const cy = gy + D / 2;
    strokeCircle(ctx, cx, cy, r, 'rgba(21,18,42,0.08)', thick);
    let angle = -Math.PI / 2;
    for (const slice of slices) {
      const sweep = slice.share * Math.PI * 2;
      arcStroke(ctx, cx, cy, r, angle + gapAngle / 2, angle + Math.max(gapAngle / 2 + 0.01, sweep - gapAngle / 2), slice.color, thick);
      angle += sweep;
    }
    drawWheelCenter(b, cx, cy, slices[0], r - thick / 2 - 28, true);
    drawText(ctx, `Total money out · ${b.amt(analysis.totalOut)}`, cx, cy + D / 2 + 18, { size: 22, weight: 600, color: C.inkSoft, align: 'center' });
    const startY = gy + D + 62;
    const colW = (W - M * 2 - 36) / 2;
    slices.forEach((slice, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const x = M + col * (colW + 36);
      const ry = startY + row * 68;
      drawLegendRow(b, slice, x, ry, colW);
    });
    drawText(ctx, 'Mirrored internal transfers excluded from money out. Categories come from transaction narrations.', M, b.contentBottom - 14, {
      size: 14,
      weight: 450,
      color: C.muted,
      maxWidth: W - M * 2,
    });
    return;
  }

  const D = pick(b, 462, 366, 0);
  const thick = pick(b, 74, 58, 0);
  const r = (D - thick) / 2;
  const rowH = pick(b, 61, 46, 0);
  const legendH = 44 + slices.length * rowH;
  const groupH = Math.max(D, legendH);
  const preferredTop = y + pick(b, 30, 20, 0);
  const gy = Math.min(preferredTop + Math.max(0, b.contentBottom - preferredTop - groupH) * 0.34, b.contentBottom - groupH);
  const cx = M + D / 2 + 6;
  const cy = gy + groupH / 2;

  strokeCircle(ctx, cx, cy, r, 'rgba(21,18,42,0.08)', thick);
  let angle = -Math.PI / 2;
  for (const slice of slices) {
    const sweep = slice.share * Math.PI * 2;
    arcStroke(ctx, cx, cy, r, angle + gapAngle / 2, angle + Math.max(gapAngle / 2 + 0.01, sweep - gapAngle / 2), slice.color, thick);
    angle += sweep;
  }
  const innerR = r - thick / 2;
  drawWheelCenter(b, cx, cy, slices[0], innerR - 16, false);

  const legendX = M + D + pick(b, 44, 32, 0);
  const legendW = W - M - legendX;
  let ly = cy - legendH / 2;
  drawText(ctx, 'Total money out', legendX, ly, { size: pick(b, 17, 15.5, 0), weight: 500, color: C.muted });
  drawText(ctx, b.amt(analysis.totalOut), legendX + legendW, ly - 2, { size: pick(b, 24, 21, 0), weight: 700, family: 'display', color: C.indigo950, align: 'right' });
  ly += 32;
  rule(ctx, legendX, ly, legendX + legendW, C.ink, 1.5);
  ly += 12;
  slices.forEach((slice) => {
    drawLegendRow(b, slice, legendX, ly, legendW);
    ly += rowH;
  });
}

function drawWheelCenter(b: Board, cx: number, cy: number, slice: Slice, innerR: number, tall: boolean) {
  const { ctx } = b;
  const label = slice.label.toUpperCase();
  drawTracked(ctx, label, cx, cy - (tall ? 74 : 62), { size: tall ? 12 : 11, color: C.inkSoft, tracking: 1.5, align: 'center', maxWidth: innerR * 1.5 });
  const amount = b.amt(slice.amount);
  drawFitLine(ctx, amount, cx, cy - (tall ? 38 : 32), {
    size: tall ? 52 : 40,
    weight: 800,
    family: 'display',
    color: C.indigo950,
    align: 'center',
    maxWidth: innerR * 1.48,
    minSize: 22,
  });
  drawText(ctx, `${formatPercent(slice.share)} of money out`, cx, cy + (tall ? 28 : 22), {
    size: tall ? 18 : 15.5,
    weight: 500,
    color: C.muted,
    align: 'center',
    maxWidth: innerR * 1.45,
  });
  drawText(ctx, `${slice.count} transaction${slice.count === 1 ? '' : 's'}`, cx, cy + (tall ? 54 : 46), {
    size: tall ? 16 : 14,
    weight: 500,
    color: C.muted,
    align: 'center',
    maxWidth: innerR * 1.45,
  });
}

function drawLegendRow(b: Board, slice: Slice, x: number, y: number, w: number) {
  const { ctx } = b;
  const rowH = b.tall && w < 440 ? 56 : b.compact ? 46 : 56;
  const dotY = y + rowH / 2 - 4;
  circle(ctx, x + 6, dotY, 6, slice.color);
  drawFitLine(ctx, slice.label, x + 22, y + 8, {
    size: b.compact ? 19.5 : 22,
    weight: 620,
    family: 'body',
    color: C.ink,
    maxWidth: w - 140,
    minSize: 14,
  });
  drawText(ctx, formatPercent(slice.share), x + w, y + 7, { size: b.compact ? 17 : 19, weight: 600, family: 'mono', color: C.inkSoft, align: 'right' });
  drawText(ctx, b.amt(slice.amount), x + w, y + (b.compact ? 27 : 30), { size: b.compact ? 14 : 15.5, weight: 500, family: 'body', color: C.muted, align: 'right' });
  rule(ctx, x, y + rowH - 4, x + w, C.border, 1);
}

/* -------------------------------------------------------------------------- */
/* 07 — Active day                                                            */
/* -------------------------------------------------------------------------- */

interface HeatCell {
  date: string;
  inRange: boolean;
  count: number;
  level: number;
  busiest: boolean;
}

function buildWeeks(b: Board): { weeks: HeatCell[][]; monthCols: Array<{ col: number; label: string }> } {
  const period = b.statement.period;
  const daily: Record<string, DayActivity> = b.analysis.habits.daily;
  const busiestDate = b.analysis.activeDay?.date;
  const start = addDaysISO(period.from, -((weekdayFromISO(period.from) + 6) % 7));
  const end = addDaysISO(period.to, 6 - ((weekdayFromISO(period.to) + 6) % 7));
  const weeks: HeatCell[][] = [];
  let cursor = start;
  let guard = 0;
  while (dayIndexFromIso(cursor) <= dayIndexFromIso(end) && guard < 400) {
    const week: HeatCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const inRange = cursor >= period.from && cursor <= period.to;
      const count = inRange ? daily[cursor]?.count ?? 0 : 0;
      const level = count <= 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
      week.push({ date: cursor, inRange, count, level, busiest: Boolean(inRange && busiestDate === cursor) });
      cursor = addDaysISO(cursor, 1);
    }
    weeks.push(week);
    guard += 1;
  }
  const monthCols: Array<{ col: number; label: string }> = [];
  let prev = '';
  weeks.forEach((week, index) => {
    const first = week.find((cell) => cell.inRange);
    if (!first) return;
    const key = monthKeyFromISO(first.date);
    if (key !== prev) {
      const { month } = parseMonthKey(key);
      monthCols.push({ col: index, label: MONTHS_SHORT[month] });
      prev = key;
    }
  });
  return { weeks, monthCols };
}

const HEAT_DARK = ['rgba(246,242,231,0.08)', 'rgba(29,207,159,0.3)', 'rgba(29,207,159,0.5)', 'rgba(29,207,159,0.76)', '#1DCF9F'];

function paintActiveDay(b: Board) {
  const { ctx, W, H, M, analysis, statement } = b;
  const day = analysis.activeDay;
  if (!day) return;
  fillRect(ctx, 0, 0, W, H, C.indigo950);
  strokeCircle(ctx, W - 40, 60, 190, 'rgba(246,242,231,0.1)', 1.5, [3, 10]);
  header(b, 'YOUR BUSIEST MONEY DAY · 07 / 11', true);
  footer(b, true);

  drawTracked(ctx, 'Your busiest money day', M, b.contentTop, { size: 13, color: C.gold, tracking: 2.1 });
  let y = b.contentTop + 25;
  y = drawWrapped(ctx, activeDayHeadline(analysis), M, y, W - M * 2, {
    size: pick(b, 72, 60, 82),
    weight: 800,
    family: 'display',
    color: C.onDark,
    lineHeight: 0.94,
  });
  y += 14;
  y = drawWrapped(ctx, b.mc(activeDayCopy(analysis)), M, y, W - M * 2 - 10, {
    size: pick(b, 24, 21, 27.5),
    weight: 450,
    color: C.onDarkMuted,
    lineHeight: 1.46,
  });
  const topGap = pick(b, 30, 22, 42);
  y += topGap;

  const { weeks } = buildWeeks(b);
  const labelW = 38;
  const innerW = W - M * 2;
  drawTracked(ctx, 'Every day in your statement', M, y, { size: pick(b, 11.5, 11.5, 13.5), color: C.onDarkMuted, tracking: 1.8 });
  drawTracked(ctx, statement.period.label, W - M, y, { size: pick(b, 11.5, 11.5, 13.5), color: C.onDarkMuted, tracking: 1.6, align: 'right' });
  y += 26;

  /* Year heatmap: one wide grid on square cards; two half-year grids stacked on
     taller 4:5 and 9:16 cards so the cells stay generous and the card fills. */
  const chunks: HeatCell[][][] =
    b.compact || weeks.length <= 30 ? [weeks] : [weeks.slice(0, Math.ceil(weeks.length / 2)), weeks.slice(Math.ceil(weeks.length / 2))];
  const maxCols = Math.max(...chunks.map((chunk) => chunk.length));
  const gap = pick(b, 4, 3, 5);
  const available = W - M * 2 - labelW;
  const cell = Math.max(7, Math.floor((available - (maxCols - 1) * gap) / maxCols));

  let gridBottom = y;
  chunks.forEach((chunk, chunkIndex) => {
    if (chunk.length === 0) return;
    if (chunkIndex > 0) y = gridBottom + pick(b, 30, 30, 46);
    let previousMonth = '';
    chunk.forEach((week, col) => {
      const first = week.find((dayCell) => dayCell.inRange);
      if (!first) return;
      const key = monthKeyFromISO(first.date);
      if (key === previousMonth) return;
      previousMonth = key;
      const { month } = parseMonthKey(key);
      drawTracked(ctx, MONTHS_SHORT[month], M + labelW + col * (cell + gap), y, { size: pick(b, 10.5, 10.5, 12.5), color: C.onDarkMuted, tracking: 1.2 });
    });
    const blockGridY = y + 24;
    ['Mon', 'Wed', 'Fri'].forEach((name, idx) => {
      drawText(ctx, name, M, blockGridY + idx * 2 * (cell + gap) + cell * 0.5 - 6, { size: pick(b, 11, 11, 12.5), weight: 500, color: C.onDarkMuted });
    });
    chunk.forEach((week, col) => {
      week.forEach((dayCell, row) => {
        if (!dayCell.inRange) return;
        const x = M + labelW + col * (cell + gap);
        const yy = blockGridY + row * (cell + gap);
        fillRounded(ctx, x, yy, cell, cell, 2, HEAT_DARK[dayCell.level]);
        if (dayCell.busiest) {
          fillRounded(ctx, x, yy, cell, cell, 2, C.gold);
          strokeRounded(ctx, x - 2, yy - 2, cell + 4, cell + 4, 3, C.gold, 2);
        }
      });
    });
    gridBottom = blockGridY + 7 * cell + 6 * gap;
  });

  // Legend
  let lx = W - M;
  drawText(ctx, 'Busiest day', lx, gridBottom + 16, { size: 12.5, weight: 500, color: C.onDarkMuted, align: 'right' });
  setFont(ctx, 12.5, 500, 'body');
  lx -= ctx.measureText('Busiest day').width + 10;
  fillRounded(ctx, lx - 11, gridBottom + 18, 11, 11, 2, C.gold);
  lx -= 30;
  drawText(ctx, 'More', lx, gridBottom + 16, { size: 12.5, weight: 500, color: C.onDarkMuted, align: 'right' });
  lx -= ctx.measureText('More').width + 8;
  for (let level = 4; level >= 0; level -= 1) {
    fillRounded(ctx, lx - 11, gridBottom + 18, 11, 11, 2, HEAT_DARK[level]);
    lx -= 16;
  }
  drawText(ctx, 'Less', lx, gridBottom + 16, { size: 12.5, weight: 500, color: C.onDarkMuted, align: 'right' });

  // Stats strip
  const statsY = gridBottom + pick(b, 48, 48, 68);
  rule(ctx, M, statsY, W - M, 'rgba(246,242,231,0.24)', 1.5);
  const colW = innerW / 4;
  const stats = [
    { label: 'Busiest weekday', value: analysis.habits.busiestWeekday.label, detail: `${analysis.habits.busiestWeekday.count} transactions · ${formatPercent(analysis.habits.busiestWeekday.share)}` },
    {
      label: 'Busiest hour',
      value: analysis.habits.busiestHour != null ? weekdayHourLabel(analysis.habits.busiestHour) : '–',
      detail: analysis.habits.timedCount > 0 ? `from ${analysis.habits.timedCount} timed rows` : 'no times in file',
    },
    { label: 'Active days', value: `${analysis.habits.activeDays} / ${analysis.habits.daysInPeriod}`, detail: `longest streak ${analysis.habits.longestStreak} day${analysis.habits.longestStreak === 1 ? '' : 's'}` },
    { label: 'Busiest day', value: `${day.count} txn${day.count === 1 ? '' : 's'}`, detail: `${day.weekday} · ${b.amt(day.totalIn + day.totalOut)} moved` },
  ];

  if (b.tall) {
    /* 2 × 2 stat blocks give 9:16 cards a strong, readable finish. */
    const colW2 = (innerW - 44) / 2;
    const blockH = 205;
    stats.forEach((stat, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const x = M + col * (colW2 + 44);
      const sy = statsY + 10 + row * blockH;
      if (row > 0) rule(ctx, M, sy - 12, W - M, 'rgba(246,242,231,0.16)', 1);
      if (col === 1) rule(ctx, x - 22, sy + 8, x - 22, sy + blockH - 42, 'rgba(246,242,231,0.16)', 1);
      const px = col === 1 ? x + 8 : x;
      drawTracked(ctx, stat.label, px, sy + 10, { size: 12.5, color: C.onDarkMuted, tracking: 1.6, maxWidth: colW2 - 22 });
      drawFitLine(ctx, stat.value, px, sy + 36, {
        size: 58,
        weight: 760,
        family: 'display',
        color: C.onDark,
        maxWidth: colW2 - (col === 1 ? 28 : 14),
        minSize: 28,
      });
      drawWrapped(ctx, stat.detail, px, sy + 112, colW2 - (col === 1 ? 28 : 14), {
        size: 22,
        weight: 450,
        color: C.onDarkMuted,
        lineHeight: 1.38,
        maxLines: 2,
      });
    });
    return;
  }

  stats.forEach((stat, index) => {
    const x = M + index * colW;
    if (index > 0) rule(ctx, x - 14, statsY + 22, x - 14, statsY + pick(b, 128, 104, 138), 'rgba(246,242,231,0.16)', 1);
    const px = index === 0 ? x : x + 8;
    drawTracked(ctx, stat.label, px, statsY + 20, { size: pick(b, 11.5, 10, 12), color: C.onDarkMuted, tracking: 1.6, maxWidth: colW - 22 });
    drawFitLine(ctx, stat.value, px, statsY + 42, {
      size: pick(b, 42, 31, 44),
      weight: 760,
      family: 'display',
      color: C.onDark,
      maxWidth: colW - (index === 0 ? 14 : 28),
      minSize: 21,
    });
    drawWrapped(ctx, stat.detail, px, statsY + 98, colW - (index === 0 ? 14 : 28), {
      size: pick(b, 17, 15, 19),
      weight: 450,
      color: C.onDarkMuted,
      lineHeight: 1.38,
      maxLines: 2,
    });
  });
}

/* -------------------------------------------------------------------------- */
/* 08 — Fees                                                                  */
/* -------------------------------------------------------------------------- */

function paintFees(b: Board) {
  const { ctx, W, H, M, analysis } = b;
  const fees = analysis.fees;
  fillRect(ctx, 0, 0, W, H, C.gold100);
  strokeCircle(ctx, W + 30, H * 0.28, 250, 'rgba(226,174,51,0.18)', 56);
  header(b, 'FEES, HONESTLY · 08 / 11', false);
  footer(b, false);

  const artSize = pick(b, 370, 240, 500);
  const textW = W - M * 2 - artSize * 0.72;
  const headSize = pick(b, 88, 66, 108);
  const copySize = pick(b, 25, 21, 30);
  const headline = feesHeadline(analysis);
  const copy = b.mc(feesCopy(analysis));
  const headM = measureWrapped(ctx, headline, textW, { size: headSize, weight: 800, family: 'display', lineHeight: 0.94 });
  const copyM = measureWrapped(ctx, copy, textW, { size: copySize, weight: 450, family: 'body', lineHeight: 1.48 });
  const gapAfterCopy = pick(b, 32, 20, 64);
  const rowH = pick(b, 152, 118, 208);
  const statsGap = pick(b, 30, 16, 54);
  const types = fees.types.slice(0, 4);
  const typeRowH = pick(b, 42, 34, 52);
  const typeExtra = types.length > 0 ? 26 + types.length * typeRowH : 56;
  const totalH = 25 + headM.height + 14 + copyM.height + gapAfterCopy + rowH * 2 + statsGap + typeExtra;
  const startY = b.contentTop + Math.max(0, (b.contentBottom - b.contentTop - totalH) * pick(b, 0.34, 0.22, 0.44));

  drawImageAt(ctx, b.imgs.coins, W - M - artSize * 0.4, startY + artSize * 0.38, artSize, 0.035);
  drawTracked(ctx, 'Fees, honestly', M, startY, { size: pick(b, 13, 13, 15), color: C.indigo900, tracking: 2.1 });
  let y = drawWrapped(ctx, headline, M, startY + 25, textW, {
    size: headSize,
    weight: 800,
    family: 'display',
    color: C.indigo950,
    lineHeight: 0.94,
  });
  y += 14;
  y = drawWrapped(ctx, copy, M, y, textW, {
    size: copySize,
    weight: 450,
    color: C.inkSoft,
    lineHeight: 1.48,
  });
  y += gapAfterCopy;
  const statsY = Math.max(y, startY + artSize * 0.8 + 14);

  const colW = (W - M * 2) / 2;
  const cells = [
    { label: 'Total fees', value: b.amt(fees.total), sub: `${fees.count} fee event${fees.count === 1 ? '' : 's'}` },
    { label: 'Share of money out', value: formatPercent(fees.shareOfOut), sub: `of ${b.amt(analysis.totalOut)}` },
    { label: 'Average per fee', value: fees.total > 0 ? b.amt(fees.avgPerFee) : b.amt(0), sub: 'when a fee applied' },
    {
      label: 'Biggest single fee',
      value: fees.largest ? b.amt(fees.largest.amount) : b.amt(0),
      sub: fees.largest ? `${b.mc(fees.largest.description)} · ${formatISOShort(fees.largest.date)}` : 'no fees found',
    },
  ];
  rule(ctx, M, statsY, W - M, C.ink, 2);
  cells.forEach((cellInfo, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = M + col * colW + (col === 1 ? 26 : 0);
    const cy = statsY + row * rowH;
    if (row > 0) rule(ctx, M, cy, W - M, 'rgba(21,18,42,0.2)', 1);
    if (col === 1) rule(ctx, M + colW, cy + 12, M + colW, cy + rowH - 12, 'rgba(21,18,42,0.2)', 1);
    drawTracked(ctx, cellInfo.label, x, cy + pick(b, 16, 16, 24), { size: pick(b, 12, 10.5, 14.5), color: C.inkSoft, tracking: 1.7, maxWidth: colW - 36 });
    drawFitLine(ctx, cellInfo.value, x, cy + pick(b, 38, 32, 54), {
      size: pick(b, 78, 52, 112),
      weight: 800,
      family: 'display',
      color: C.indigo950,
      maxWidth: colW - 34,
      minSize: 30,
    });
    drawText(ctx, cellInfo.sub, x, cy + rowH - pick(b, 40, 30, 50), { size: pick(b, 20, 17, 25), weight: 500, color: C.muted, maxWidth: colW - 34 });
  });
  const statsBottom = statsY + rowH * 2;
  rule(ctx, M, statsBottom, W - M, C.ink, 1.5);
  y = statsBottom + statsGap;

  if (types.length > 0) {
    drawTracked(ctx, 'What the fees were for', M, y, { size: pick(b, 11.5, 11.5, 14), color: C.inkSoft, tracking: 1.9 });
    y += 26;
    types.forEach((type) => {
      if (y + typeRowH > b.contentBottom + 22) return;
      drawFitLine(ctx, type.label, M, y, { size: pick(b, 23, 19.5, 28), weight: 600, family: 'body', color: C.ink, maxWidth: W - M * 2 - 220, minSize: 15 });
      drawText(ctx, `${type.count}×`, M + W - M * 2 - 160, y + 2, { size: pick(b, 19, 16, 22), weight: 500, family: 'mono', color: C.muted, align: 'right' });
      drawText(ctx, b.amt(type.amount), W - M, y, { size: pick(b, 21, 19, 25), weight: 500, family: 'mono', color: C.indigo950, align: 'right' });
      y += typeRowH - 10;
      rule(ctx, M, y, W - M, 'rgba(21,18,42,0.22)', 1);
      y += 10;
    });
  } else {
    drawWrapped(ctx, 'No fees or charges were found on this statement. A clean sheet and a rare sight.', M, y + 4, W - M * 2, {
      size: pick(b, 24, 21, 29),
      weight: 550,
      color: C.indigo950,
      lineHeight: 1.4,
      maxLines: 2,
    });
  }
}

/* -------------------------------------------------------------------------- */
/* 09 — Money personality                                                     */
/* -------------------------------------------------------------------------- */

function drawTraitGrid(b: Board, y: number, width: number): number {
  const { ctx, analysis } = b;
  const traits = analysis.persona.traits;
  const gap = pick(b, 26, 18, 34);
  const colW = (width - gap * (traits.length - 1)) / traits.length;
  rule(ctx, b.M, y, b.M + width, 'rgba(246,242,231,0.22)', 1.5);
  const colors = [C.mint, C.gold, C.sky];
  traits.forEach((trait, index) => {
    const x = b.M + index * (colW + gap);
    const ty = y + 16;
    drawTracked(ctx, trait.label, x, ty, { size: pick(b, 11.5, 10.5, 13), color: C.onDark, tracking: 1.5, maxWidth: colW - 56 });
    drawText(ctx, String(trait.value), x + colW, ty - 2, { size: pick(b, 17, 15, 20), weight: 500, family: 'mono', color: colors[index % 3], align: 'right' });
    fillRect(ctx, x, ty + 26, colW, 6, 'rgba(246,242,231,0.12)');
    fillRect(ctx, x, ty + 26, colW * Math.min(1, Math.max(0, trait.value / 100)), 6, colors[index % 3]);
    drawWrapped(ctx, b.mc(trait.detail), x, ty + 42, colW, { size: pick(b, 16.5, 15, 19), weight: 450, color: C.onDarkMuted, lineHeight: 1.38, maxLines: 2 });
  });
  return y + pick(b, 112, 100, 128);
}

function paintPersonality(b: Board) {
  const { ctx, W, H, M, analysis, statement } = b;
  const persona = analysis.persona;
  fillRect(ctx, 0, 0, W, H, C.indigo950);
  strokeCircle(ctx, W * 0.82, H * 0.27, 280, 'rgba(29,207,159,0.12)', 46);
  strokeCircle(ctx, M * 0.4, H * 0.86, 200, 'rgba(246,242,231,0.14)', 1.5, [3, 10]);
  header(b, 'MONEY PERSONALITY · 09 / 11', true);
  footer(b, true);

  const artSpace = pick(b, 360, 300, 430);
  const artSize = artSpace * 1.36;
  const artCx = W - M - artSpace * 0.36;
  const artCy = b.contentTop + artSpace * 0.44;
  drawImageAt(ctx, b.imgs.loop, artCx, artCy, artSize, -0.02);
  const textW = W - M * 2 - artSpace * 0.86;

  drawTracked(ctx, 'Your money personality', M, b.contentTop, { size: 13, color: C.mint300, tracking: 2.1 });
  let y = b.contentTop + 24;
  y = drawWrapped(ctx, `${persona.name}.`, M, y, textW, {
    size: pick(b, 96, 80, 104),
    weight: 800,
    family: 'display',
    color: C.onDark,
    lineHeight: 0.93,
  });
  y += 12;
  y = drawWrapped(ctx, persona.tagline, M, y, textW, {
    size: pick(b, 29, 25, 34),
    weight: 600,
    family: 'display',
    color: C.mint300,
    lineHeight: 1.24,
  });
  y += 14;
  y = drawWrapped(ctx, persona.description, M, y, textW, {
    size: pick(b, 23.5, 21, 28.5),
    weight: 450,
    color: C.onDarkMuted,
    lineHeight: 1.5,
  });

  const topEnd = Math.max(y, b.contentTop + artSpace * 0.82);
  let ty = topEnd + pick(b, 24, 16, 36);
  ty = drawTraitGrid(b, ty, W - M * 2);
  ty += pick(b, 20, 12, 30);

  // Evidence plaque, positioned smartly for each format.
  const reasons = persona.reasons.slice(0, b.compact ? 2 : 3);
  const pad = pick(b, 24, 20, 28);
  const reasonSize = pick(b, 19.5, 17, 23);
  const reasonGap = pick(b, 10, 8, 12);
  const measured = reasons.map((r) => measureWrapped(ctx, b.mc(r.text), W - M * 2 - pad * 2, { size: reasonSize, weight: 450, color: C.ink, lineHeight: 1.42 }, 2));
  const reasonsH = measured.reduce((sum, m) => sum + 15 + 4 + m.height + reasonGap, 0);
  const plaqueH = pad + 20 + 12 + reasonsH + pad - reasonGap;
  const plaqueY = Math.min(ty, b.contentBottom - plaqueH);
  fillRect(ctx, M + 8, plaqueY + 8, W - M * 2, plaqueH, C.gold);
  fillRect(ctx, M, plaqueY, W - M * 2, plaqueH, C.paperBright);
  let py = plaqueY + pad;
  drawTracked(ctx, 'Certified by your statement', M + pad + 14, py + 2, { size: 11.5, color: C.indigo700, tracking: 1.8 });
  asterisk(ctx, M + pad + 2, py + 8, 7, C.gold500, 0, 2);
  py += 20 + 12;
  reasons.forEach((reason) => {
    drawTracked(ctx, reason.label, M + pad, py, { size: 10.5, color: C.muted, tracking: 1.6 });
    py += 15 + 4;
    py = drawWrapped(ctx, b.mc(reason.text), M + pad, py, W - M * 2 - pad * 2, {
      size: reasonSize,
      weight: 450,
      color: C.ink,
      lineHeight: 1.42,
      maxLines: 2,
    });
    py += reasonGap;
  });
  // For tall cards, fill the lower margin with a quiet colophon.
  if (b.tall && plaqueY + plaqueH + 70 < b.contentBottom) {
    const noteY = b.contentBottom - 30;
    drawTracked(ctx, `MONEY PERSONALITY · ${statement.period.yearLabel}`, M, noteY, { size: 11.5, color: C.onDarkMuted, tracking: 1.7 });
    drawTracked(ctx, 'One of eight types · unofficial', W - M, noteY, { size: 11.5, color: C.onDarkMuted, tracking: 1.5, align: 'right' });
  }
}

/* -------------------------------------------------------------------------- */
/* 10 — Things we noticed                                                     */
/* -------------------------------------------------------------------------- */

function paintObservations(b: Board) {
  const { ctx, W, H, M, analysis } = b;
  fillRect(ctx, 0, 0, W, H, C.paper);
  strokeCircle(ctx, W + 20, H * 0.16, 230, 'rgba(33,15,96,0.08)', 42);
  header(b, 'THINGS WE NOTICED · 10 / 11', false);
  footer(b, false);

  drawTracked(ctx, 'Things we noticed', M, b.contentTop, { size: 13, color: C.indigo900, tracking: 2.1 });
  let y = b.contentTop + 24;
  const titleText = 'Things we noticed (and couldn’t unsee).';
  y = drawWrapped(ctx, titleText, M, y, W - M * 2, {
    size: pick(b, 78, 60, 88),
    weight: 800,
    family: 'display',
    color: C.indigo950,
    lineHeight: 0.94,
  });
  y += pick(b, 24, 16, 34);

  const topObs: Observation[] = analysis.observations.slice(0, 3);
  if (topObs.length === 0) return;
  const slipThemes = [
    { bg: C.paperBright, fg: C.ink, muted: C.inkSoft, accent: C.indigo900, shadow: C.indigo950, rule: 'rgba(21,18,42,0.24)' },
    { bg: C.indigo950, fg: C.onDark, muted: C.onDarkMuted, accent: C.gold, shadow: C.mint, rule: 'rgba(246,242,231,0.24)' },
    { bg: C.gold100, fg: C.indigo950, muted: C.inkSoft, accent: C.indigo900, shadow: C.indigo950, rule: 'rgba(21,18,42,0.24)' },
  ];
  const slipInset = 12;
  const slipW = W - M * 2 - slipInset * 2;
  const pad = pick(b, 24, 18, 30);
  const innerW = slipW - pad * 2;
  const avail = b.contentBottom - y;
  const gap = pick(b, 18, 12, 24);

  const makeDraft = (bodySize: number, titleSize: number, padY: number, maxBody: number) => {
    return topObs.map((obs, index) => {
      const title = b.mc(obs.title);
      const body = b.mc(obs.body);
      const stat = obs.stat ? b.mc(obs.stat) : null;
      const tm = measureWrapped(ctx, title, innerW - 44, { size: titleSize, weight: 760, family: 'display', color: slipThemes[index % 3].fg, lineHeight: 0.98 }, 2);
      const bm = measureWrapped(ctx, body, innerW, { size: bodySize, weight: 450, family: 'body', color: slipThemes[index % 3].muted, lineHeight: 1.42 }, maxBody);
      const h = padY + 18 + 10 + tm.height + 8 + bm.height + (stat ? 14 + 26 : 0) + padY;
      return { title, body, stat, tm, bm, h };
    });
  };

  let bodySize = pick(b, 23, 19, 26.5);
  let titleSize = pick(b, 35, 29.5, 40);
  let padY = pick(b, 24, 18, 30);
  let maxBody = pick(b, 4, 3, 5);
  let drafts = makeDraft(bodySize, titleSize, padY, maxBody);
  let total = drafts.reduce((sum, d) => sum + d.h, 0) + gap * (drafts.length - 1);
  if (total > avail) {
    maxBody = Math.max(2, maxBody - 1);
    drafts = makeDraft(bodySize, titleSize, padY, maxBody);
    total = drafts.reduce((sum, d) => sum + d.h, 0) + gap * (drafts.length - 1);
  }
  if (total > avail) {
    bodySize -= 1.5;
    titleSize -= 2;
    drafts = makeDraft(bodySize, titleSize, padY, maxBody);
    total = drafts.reduce((sum, d) => sum + d.h, 0) + gap * (drafts.length - 1);
  }
  if (total > avail) {
    padY -= 4;
    drafts = makeDraft(bodySize, titleSize, padY, maxBody);
    total = drafts.reduce((sum, d) => sum + d.h, 0) + gap * (drafts.length - 1);
  }

  // If there is spare room on portrait/story, spread the slips a little.
  const free = Math.max(0, avail - total);
  const extraGap = drafts.length > 1 ? Math.min(b.tall ? 34 : 18, free / (drafts.length + 1)) : 0;
  let sy = y + (b.tall ? Math.min(free * 0.25, 60) : 0);
  const rotations = b.compact ? [0, 0, 0] : [-0.007, 0.006, -0.005];

  if (b.tall && free > 160) {
    const statsY = b.contentBottom - 34;
    rule(ctx, M, statsY - 18, W - M, 'rgba(21,18,42,0.2)', 1.5);
    drawTracked(ctx, `Plus ${analysis.observations.length - topObs.length} more in the full recap`, M, statsY, { size: 11.5, color: C.muted, tracking: 1.7 });
    drawTracked(ctx, 'Every claim is data-backed', W - M, statsY, { size: 11.5, color: C.muted, tracking: 1.5, align: 'right' });
  }

  drafts.forEach((draft, index) => {
    const theme = slipThemes[index % 3];
    const x = M + slipInset;
    const cx = x + slipW / 2;
    const cy = sy + draft.h / 2;
    ctx.save();
    if (rotations[index]) {
      ctx.translate(cx, cy);
      ctx.rotate(rotations[index]);
      ctx.translate(-cx, -cy);
    }
    fillRect(ctx, x + 8, sy + 8, slipW, draft.h, theme.shadow);
    fillRect(ctx, x, sy, slipW, draft.h, theme.bg);
    let ty = sy + padY;
    drawText(ctx, String(index + 1).padStart(2, '0'), x + pad, ty, { size: 14, weight: 500, family: 'mono', color: theme.accent, tracking: 1.4 });
    asterisk(ctx, x + slipW - pad - 8, ty + 8, 9, theme.accent, 0.2, 2.4);
    ty += 18 + 10;
    ty = drawWrapped(ctx, draft.title, x + pad, ty, innerW - 44, {
      size: titleSize,
      weight: 760,
      family: 'display',
      color: theme.fg,
      lineHeight: 0.98,
      maxLines: 2,
    });
    ty += 8;
    ty = drawWrapped(ctx, draft.body, x + pad, ty, innerW, {
      size: bodySize,
      weight: 450,
      color: theme.muted,
      lineHeight: 1.42,
      maxLines: maxBody,
    });
    if (draft.stat) {
      ty += 10;
      dashedRule(ctx, x + pad, ty, x + slipW - pad, theme.rule, 1.3, [5, 5]);
      ty += 10;
      drawTracked(ctx, draft.stat, x + pad, ty, { size: pick(b, 11, 10.5, 12), color: theme.accent, tracking: 1.6, maxWidth: innerW - 28 });
      asterisk(ctx, x + slipW - pad - 5, ty + 5, 5, theme.accent, 0, 1.8);
    }
    ctx.restore();
    sy += draft.h + gap + extraGap;
  });
}

/* -------------------------------------------------------------------------- */
/* 11 — Finale                                                                */
/* -------------------------------------------------------------------------- */

function paintFinale(b: Board) {
  const { ctx, W, H, M, analysis, statement } = b;
  fillRect(ctx, 0, 0, W, H, C.indigo900);
  strokeCircle(ctx, W * 0.84, H * 0.32, W * 0.29, 'rgba(29,207,159,0.14)', W * 0.056);
  strokeCircle(ctx, M * 0.2, H * 0.92, W * 0.2, 'rgba(246,242,231,0.14)', 1.5, [3, 10]);
  header(b, 'THE WRAP · 11 / 11', true);
  footer(b, true);

  const peak = analysis.peakMonth;
  const top = analysis.recipients[0];
  const incoming = analysis.recipientsDirection === 'in';
  const rows: Array<[string, string]> = [
    ['Money in', b.amt(analysis.totalIn)],
    ['Money out', b.amt(analysis.totalOut)],
    ['Biggest month', peak ? peak.fullLabel : '–'],
    [incoming ? 'Top sender' : 'Top recipient', top ? (b.options.hideNames ? recipientTopName(b, top, 0, incoming) : top.name) : '–'],
    ['Money personality', analysis.persona.name],
  ];

  const slipW = pick(b, 438, 414, 500);
  const slidePad = pick(b, 24, 22, 28);
  const rowGap = pick(b, 12, 10, 14);
  const labelH = 14;
  const valueSize = pick(b, 27, 24, 31);
  const rowH = labelH + 4 + valueSize + rowGap;
  const slipH = slidePad + 16 + 14 + 6 + rows.length * rowH + 2 + slidePad;

  if (b.tall) {
    drawTracked(ctx, 'The wrap', M, b.contentTop, { size: 13, color: C.gold, tracking: 2.1 });
    let y = b.contentTop + 26;
    y = drawWrapped(ctx, b.mc(finaleHeadline(statement)), M, y, W - M * 2, {
      size: 116,
      weight: 800,
      family: 'display',
      color: C.onDark,
      lineHeight: 0.94,
      maxLines: 2,
    });
    y += 18;
    y = drawWrapped(ctx, finaleCopy(), M, y, 720, { size: 30, weight: 450, color: C.onDarkMuted, lineHeight: 1.5 });
    y += 40;

    const artSize = 660;
    const artCx = W - M - artSize * 0.4;
    const artCy = Math.min(b.contentBottom - 74 - artSize / 2, y + 30 + artSize / 2);
    drawImageAt(ctx, b.imgs.card, artCx, artCy, artSize, 0.07);
    strokeCircle(ctx, artCx, artCy, artSize * 0.36, 'rgba(29,207,159,0.22)', 30);

    const slipX = M;
    const slipY = Math.min(artCy + artSize / 2 - slipH + 10, b.contentBottom - slipH - 8);
    drawSummarySlip(b, slipX, slipY, slipW, slipH, rows, slidePad, labelH, valueSize, rowGap, statement.period.shortLabel);
    // Bottom-right colophon
    const noteY = b.contentBottom - 26;
    drawTracked(ctx, '11 chapters · 3 share formats · 1 full recap', W - M, noteY, { size: 11.5, color: C.onDarkMuted, tracking: 1.5, align: 'right' });
    return;
  }

  /* Portrait and square: a full-height poster. Type sits on top, then the
     summary slip and the card art share the lower stage instead of leaving a
     dead half-card beneath the copy. */
  const fullSlipW = pick(b, 560, 520, 0);
  const fullSlipPad = pick(b, 26, 24, 0);
  const fullRowGap = pick(b, 12, 10, 0);
  const fullValueSize = pick(b, 31, 28, 0);
  const fullRowH = labelH + 4 + fullValueSize + fullRowGap;
  const fullSlipH = fullSlipPad + 16 + 14 + 6 + rows.length * fullRowH + 2 + fullSlipPad;
  const noteY = b.contentBottom - 26;
  const stageBottom = b.contentBottom - 52;

  drawTracked(ctx, 'The wrap', M, b.contentTop, { size: 13, color: C.gold, tracking: 2.1 });
  let y = b.contentTop + 24;
  y = drawWrapped(ctx, b.mc(finaleHeadline(statement)), M, y, W - M * 2, {
    size: pick(b, 110, 94, 0),
    weight: 800,
    family: 'display',
    color: C.onDark,
    lineHeight: 0.94,
    maxLines: 2,
  });
  y += pick(b, 16, 14, 0);
  y = drawWrapped(ctx, finaleCopy(), M, y, pick(b, 790, 750, 0), {
    size: pick(b, 29, 27, 0),
    weight: 450,
    color: C.onDarkMuted,
    lineHeight: 1.45,
  });

  const artSize = pick(b, 430, 360, 0);
  const artCx = W - M - artSize * 0.38;
  const artCy = stageBottom - artSize * 0.5 - 2;
  strokeCircle(ctx, artCx, artCy, artSize * 0.37, 'rgba(29,207,159,0.2)', pick(b, 26, 22, 0));
  drawImageAt(ctx, b.imgs.card, artCx, artCy, artSize, 0.08);

  const slipY = Math.max(y + pick(b, 26, 20, 0), stageBottom - fullSlipH);
  drawSummarySlip(b, M, slipY, fullSlipW, fullSlipH, rows, fullSlipPad, labelH, fullValueSize, fullRowGap, statement.period.shortLabel);
  drawTracked(ctx, '11 chapters · 3 share formats · 1 full recap', W - M, noteY, {
    size: 11.5,
    color: C.onDarkMuted,
    tracking: 1.5,
    align: 'right',
  });
}

function drawSummarySlip(
  b: Board,
  x: number,
  y: number,
  w: number,
  h: number,
  rows: Array<[string, string]>,
  pad: number,
  labelH: number,
  valueSize: number,
  rowGap: number,
  periodLabel: string,
) {
  const { ctx } = b;
  const angle = 0.024;
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.translate(-cx, -cy);
  fillRect(ctx, x + 9, y + 9, w, h, C.gold);
  fillRect(ctx, x, y, w, h, C.paperBright);
  let ry = y + pad;
  drawTracked(ctx, 'Your wrap in one column', x + pad, ry, { size: 11.5, color: C.inkSoft, tracking: 1.7, maxWidth: w - pad * 2 - 100 });
  drawTracked(ctx, periodLabel, x + w - pad, ry, { size: 11.5, color: C.inkSoft, tracking: 1.5, align: 'right' });
  ry += 16 + 12;
  dashedRule(ctx, x + pad, ry, x + w - pad, 'rgba(33,15,96,0.35)', 1.5, [6, 6]);
  ry += 12;
  rows.forEach(([label, value], index) => {
    drawTracked(ctx, label, x + pad, ry, { size: 10.5, color: C.muted, tracking: 1.6 });
    ry += labelH + 4;
    drawFitLine(ctx, value, x + pad, ry, {
      size: valueSize,
      weight: 720,
      family: 'display',
      color: C.indigo950,
      maxWidth: w - pad * 2,
      minSize: 17,
    });
    ry += valueSize + rowGap;
    if (index < rows.length - 1) {
      rule(ctx, x + pad, ry - rowGap * 0.55, x + w - pad, 'rgba(33,15,96,0.16)', 1);
    }
  });
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* Entry point                                                                */
/* -------------------------------------------------------------------------- */

const PAINTERS: Record<SlideId, (b: Board) => void> = {
  cover: paintCover,
  overview: paintOverview,
  biggest: paintBiggest,
  month: paintMonth,
  recipients: paintRecipients,
  categories: paintCategories,
  'active-day': paintActiveDay,
  fees: paintFees,
  personality: paintPersonality,
  observations: paintObservations,
  finale: paintFinale,
};

let rendersPromise: Promise<RenderSet> | null = null;

/** Warm fonts and image atlases while the story plays so Share Studio opens instantly. */
export function warmShareRenderAssets(): Promise<unknown> {
  return Promise.all([ensureShareFonts(), preloadShareRenders()]);
}

export function preloadShareRenders(): Promise<RenderSet> {
  if (!rendersPromise) {
    rendersPromise = Promise.all([
      loadImage(RENDERS.card),
      loadImage(RENDERS.receipt),
      loadImage(RENDERS.coins),
      loadImage(RENDERS.loop),
      loadImage(RENDERS.thankyou),
    ]).then(([card, receipt, coins, loop, thankyou]) => ({ card, receipt, coins, loop, thankyou }));
  }
  return rendersPromise;
}

export interface RenderCardInput {
  slide: SlideId;
  format: ShareFormat;
  statement: Statement;
  analysis: Analysis;
  options: ShareOptions;
}

export async function renderShareCard(input: RenderCardInput): Promise<HTMLCanvasElement> {
  await ensureShareFonts();
  const imgs = await preloadShareRenders();
  const { width, height } = SHARE_FORMATS[input.format];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const board = makeBoard(ctx, input.format, input.statement, input.analysis, input.options, imgs);
  PAINTERS[input.slide](board);
  return canvas;
}

/* -------------------------------------------------------------------------- */
/* PDF appendix pages (100% recap)                                            */
/* -------------------------------------------------------------------------- */

function paintAppendixOne(ctx: Ctx, W: number, H: number, statement: Statement, analysis: Analysis, options: ShareOptions) {
  const b = makeBoard(ctx, 'story', statement, analysis, options, {
    card: null as unknown as HTMLImageElement,
    receipt: null as unknown as HTMLImageElement,
    coins: null as unknown as HTMLImageElement,
    loop: null as unknown as HTMLImageElement,
    thankyou: null as unknown as HTMLImageElement,
  });
  fillRect(ctx, 0, 0, W, H, C.paper);
  header(b, 'FULL RECAP · 12 / 13', false);
  footer(b, false);
  const M = b.M;
  const innerW = W - M * 2;
  drawTracked(ctx, 'The full recap', M, b.contentTop, { size: 13, color: C.indigo900, tracking: 2.1 });
  let y = b.contentTop + 24;
  y = drawWrapped(ctx, b.mc(`${displayName(statement, options.hideNames) ?? 'Your'} ${displayName(statement, options.hideNames) ? 'Wrapped' : 'year'} , the numbers on paper.`), M, y, innerW, {
    size: 72,
    weight: 800,
    family: 'display',
    color: C.indigo950,
    lineHeight: 0.95,
    maxLines: 2,
  });
  y += 10;
  drawText(ctx, `${statement.period.label} · ${analysis.txCount} external transactions · ${statement.validation.status === 'reconciled' ? 'reconciled to the kobo' : statement.validation.status === 'partial' ? 'partly reconciled' : 'rows validated'}`, M, y, { size: 20, weight: 500, color: C.muted, maxWidth: innerW });
  y += 40;

  // Two key columns
  const colW = (innerW - 48) / 2;
  const block = (x: number, label: string, value: string, sub: string, color: string) => {
    rule(ctx, x, y, x + colW, C.ink, 2);
    drawTracked(ctx, label, x, y + 14, { size: 11.5, color: C.inkSoft, tracking: 1.8 });
    drawFitLine(ctx, value, x, y + 38, { size: 54, weight: 780, family: 'display', color: C.indigo950, maxWidth: colW, minSize: 30 });
    drawText(ctx, sub, x, y + 104, { size: 17, weight: 500, color, maxWidth: colW });
  };
  block(M, 'Total received', b.amt(analysis.totalIn), `${analysis.inCount} credits`, C.muted);
  block(M + colW + 48, 'Total spent', b.amt(analysis.totalOut), `${analysis.outCount} debits · fees included`, C.muted);
  y += 142;
  block(M, 'Net flow', b.amt(analysis.net, { sign: true }), analysis.net >= 0 ? 'Money in minus money out' : 'More went out than came in', C.muted);
  block(M + colW + 48, 'Average monthly spend', b.amt(analysis.monthlyAverageOut), `across ${statement.period.monthCount} calendar month${statement.period.monthCount === 1 ? '' : 's'}`, C.muted);
  y += 152;

  // At a glance rows
  drawTracked(ctx, 'At a glance', M, y, { size: 12, color: C.indigo900, tracking: 1.9 });
  y += 24;
  const peak = analysis.peakMonth;
  const top = analysis.recipients[0];
  const glance: Array<[string, string]> = [
    ['Biggest single transaction', analysis.biggest ? `${b.amt(analysis.biggest.amount)} · ${b.options.hideNames ? biggestDisplayName(b, analysis.biggest) : analysis.biggest.counterparty} · ${formatISOShort(analysis.biggest.date)}` : '–'],
    ['Highest spending month', peak ? `${peak.fullLabel} · ${b.amt(peak.outflow)} out (${formatPercent(analysis.peakMonthShare)})` : '–'],
    ['Most financially active day', analysis.activeDay ? `${analysis.activeDay.label} · ${analysis.activeDay.count} transactions` : '–'],
    [analysis.recipientsDirection === 'in' ? 'Most frequent sender' : 'Most frequent recipient', top ? `${b.options.hideNames ? recipientTopName(b, top, 0, analysis.recipientsDirection === 'in') : top.name} · ${top.count}× · ${b.amt(top.total)}` : '–'],
    ['Money personality', `${analysis.persona.name} · ${analysis.persona.tagline}`],
    ['Transaction charges & fees', `${b.amt(analysis.fees.total)} across ${analysis.fees.count} fee event${analysis.fees.count === 1 ? '' : 's'} (${formatPercent(analysis.fees.shareOfOut)} of money out)`],
  ];
  glance.forEach(([label, value]) => {
    rule(ctx, M, y, W - M, 'rgba(21,18,42,0.18)', 1);
    y += 10;
    drawTracked(ctx, label, M, y, { size: 10.5, color: C.muted, tracking: 1.5, maxWidth: 250 });
    drawWrapped(ctx, value, M + 260, y - 2, innerW - 260, { size: 19, weight: 550, color: C.ink, lineHeight: 1.36, maxLines: 2 });
    y += 45;
  });
  rule(ctx, M, y, W - M, 'rgba(21,18,42,0.18)', 1);
  y += 18;

  // Monthly table
  drawTracked(ctx, 'Month by month', M, y, { size: 12, color: C.indigo900, tracking: 1.9 });
  y += 22;
  const cols = [M, M + 250, M + 430, M + 610, M + 790];
  drawTracked(ctx, 'Month', cols[0], y, { size: 10, color: C.muted, tracking: 1.4 });
  drawTracked(ctx, 'Money in', cols[1], y, { size: 10, color: C.muted, tracking: 1.4, align: 'right' });
  drawTracked(ctx, 'Money out', cols[2], y, { size: 10, color: C.muted, tracking: 1.4, align: 'right' });
  drawTracked(ctx, 'Net', cols[3], y, { size: 10, color: C.muted, tracking: 1.4, align: 'right' });
  drawTracked(ctx, 'Txns', cols[4], y, { size: 10, color: C.muted, tracking: 1.4, align: 'right' });
  y += 20;
  rule(ctx, M, y, W - M, C.ink, 1.5);
  y += 7;
  const monthsToShow = analysis.months.length <= 12 ? analysis.months : [...analysis.months.slice(0, 6), null, ...analysis.months.slice(-5)];
  const mRowH = monthsToShow.length > 12 ? 27 : 38;
  monthsToShow.forEach((m) => {
    if (!m) {
      drawText(ctx, '…', cols[0], y, { size: 16, weight: 500, color: C.muted });
      y += mRowH * 0.6;
      return;
    }
    drawText(ctx, m.fullLabel, cols[0], y, { size: 17, weight: 550, color: C.ink });
    drawText(ctx, b.amt(m.inflow), cols[1], y + 1, { size: 15.5, weight: 500, family: 'mono', color: C.inkSoft, align: 'right' });
    drawText(ctx, b.amt(m.outflow), cols[2], y + 1, { size: 15.5, weight: 500, family: 'mono', color: C.inkSoft, align: 'right' });
    drawText(ctx, b.amt(m.net, { sign: true }), cols[3], y + 1, { size: 15.5, weight: 500, family: 'mono', color: m.net < 0 ? C.error : C.inkSoft, align: 'right' });
    drawText(ctx, String(m.count), cols[4], y + 1, { size: 15.5, weight: 500, family: 'mono', color: C.inkSoft, align: 'right' });
    y += mRowH;
    rule(ctx, M, y - 4, W - M, 'rgba(21,18,42,0.13)', 1);
  });
  y += 4;
  drawText(ctx, 'Total', cols[0], y, { size: 18, weight: 700, color: C.ink });
  drawText(ctx, b.amt(analysis.totalIn), cols[1], y, { size: 16, weight: 600, family: 'mono', color: C.ink, align: 'right' });
  drawText(ctx, b.amt(analysis.totalOut), cols[2], y, { size: 16, weight: 600, family: 'mono', color: C.ink, align: 'right' });
  drawText(ctx, b.amt(analysis.net, { sign: true }), cols[3], y, { size: 16, weight: 600, family: 'mono', color: analysis.net < 0 ? C.error : C.ink, align: 'right' });
  drawText(ctx, String(analysis.txCount), cols[4], y, { size: 16, weight: 600, family: 'mono', color: C.ink, align: 'right' });
  y += 42;
  drawText(ctx, 'Mirrored transfers between your own OPay accounts are excluded from money in and money out. Fees are included in money out.', M, Math.min(y, b.contentBottom - 24), { size: 15, weight: 450, color: C.muted, maxWidth: innerW });
}

function paintAppendixTwo(ctx: Ctx, W: number, H: number, statement: Statement, analysis: Analysis, options: ShareOptions) {
  const b = makeBoard(ctx, 'story', statement, analysis, options, {
    card: null as unknown as HTMLImageElement,
    receipt: null as unknown as HTMLImageElement,
    coins: null as unknown as HTMLImageElement,
    loop: null as unknown as HTMLImageElement,
    thankyou: null as unknown as HTMLImageElement,
  });
  fillRect(ctx, 0, 0, W, H, C.paper);
  header(b, 'FULL RECAP · 13 / 13', false);
  footer(b, false);
  const M = b.M;
  const innerW = W - M * 2;
  drawTracked(ctx, 'The fine print, with receipts', M, b.contentTop, { size: 13, color: C.indigo900, tracking: 2.1 });
  let y = b.contentTop + 24;
  y = drawWrapped(ctx, 'Where it went, who showed up, and how we counted.', M, y, innerW, {
    size: 62,
    weight: 800,
    family: 'display',
    color: C.indigo950,
    lineHeight: 0.96,
    maxLines: 2,
  });
  y += 26;

  // Categories
  drawTracked(ctx, 'Spending by category', M, y, { size: 12, color: C.indigo900, tracking: 1.9 });
  y += 22;
  const catTop = analysis.categories.slice(0, 6);
  const catW = (innerW - 40) / 2;
  catTop.forEach((cat, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = M + col * (catW + 40);
    const cy = y + row * 35;
    fillRounded(ctx, x, cy + 7, 11, 11, 2, cat.color);
    drawFitLine(ctx, cat.label, x + 22, cy, { size: 20.5, weight: 600, family: 'body', color: C.ink, maxWidth: catW - 200, minSize: 15 });
    drawText(ctx, `${formatPercent(cat.share)} · ${b.amt(cat.amount)}`, x + catW, cy + 1, { size: 16.5, weight: 500, family: 'mono', color: C.inkSoft, align: 'right' });
    rule(ctx, x, cy + 29, x + catW, 'rgba(21,18,42,0.14)', 1);
  });
  y += Math.ceil(catTop.length / 2) * 35 + 26;

  // Recipients top 5
  drawTracked(ctx, analysis.recipientsDirection === 'in' ? 'Most frequent senders' : 'Most frequent recipients', M, y, { size: 12, color: C.indigo900, tracking: 1.9 });
  y += 24;
  rule(ctx, M, y, W - M, C.ink, 1.5);
  y += 8;
  analysis.recipients.slice(0, 5).forEach((person, index) => {
    const name = options.hideNames ? recipientTopName(b, person, index, analysis.recipientsDirection === 'in') : person.name;
    drawText(ctx, String(index + 1).padStart(2, '0'), M, y + 2, { size: 16, weight: 600, family: 'mono', color: C.gold500 });
    drawFitLine(ctx, name, M + 46, y, { size: 22, weight: 650, family: 'body', color: C.ink, maxWidth: innerW * 0.42, minSize: 15 });
    drawText(ctx, person.categoryLabel, M + 470, y + 2, { size: 16.5, weight: 500, color: C.muted, maxWidth: 230 });
    drawText(ctx, `${person.count}×`, M + 760, y + 2, { size: 16.5, weight: 500, family: 'mono', color: C.inkSoft, align: 'right' });
    drawText(ctx, b.amt(person.total), W - M, y + 1, { size: 18, weight: 500, family: 'mono', color: C.indigo950, align: 'right' });
    y += 34;
    rule(ctx, M, y - 5, W - M, 'rgba(21,18,42,0.14)', 1);
  });
  y += 24;

  // Habits, fees, savings in 3 columns
  const colW = (innerW - 56) / 3;
  rule(ctx, M, y, W - M, C.ink, 2);
  const defs: Array<{ title: string; lines: string[] }> = [
    {
      title: 'Habits',
      lines: [
        `Active days: ${analysis.habits.activeDays} of ${analysis.habits.daysInPeriod}`,
        `Busiest weekday: ${analysis.habits.busiestWeekday.label} (${analysis.habits.busiestWeekday.count})`,
        `Busiest hour: ${analysis.habits.busiestHour != null ? weekdayHourLabel(analysis.habits.busiestHour) : 'not in file'}`,
        `Longest streak: ${analysis.habits.longestStreak} days`,
        `After-hours share: ${analysis.habits.timedCount > 0 ? formatPercent(analysis.habits.nightShare) : '–'}`,
      ],
    },
    {
      title: 'Fees',
      lines: [
        `Total fees: ${b.amt(analysis.fees.total)}`,
        `Fee events: ${analysis.fees.count}`,
        `Share of money out: ${formatPercent(analysis.fees.shareOfOut)}`,
        `Average per fee: ${analysis.fees.total > 0 ? b.amt(analysis.fees.avgPerFee) : b.amt(0)}`,
        `Biggest fee: ${analysis.fees.largest ? `${b.amt(analysis.fees.largest.amount)} (${b.mc(analysis.fees.largest.description)})` : 'none'}`,
      ],
    },
    {
      title: 'Savings',
      lines: [
        `Net kept in OWealth: ${b.amt(analysis.savings.netSaved)}`,
        `Auto-saved in: ${b.amt(analysis.savings.autoSaved)}`,
        `Withdrawn: ${b.amt(analysis.savings.withdrawn)}`,
        `Interest earned: ${b.amt(analysis.savings.interestEarned)}`,
        `Share of money in: ${formatPercent(Math.max(0, analysis.savings.rate))}`,
      ],
    },
  ];
  defs.forEach((def, index) => {
    const x = M + index * (colW + 28);
    if (index > 0) rule(ctx, x - 14, y + 18, x - 14, y + 212, 'rgba(21,18,42,0.16)', 1);
    const px = index === 0 ? x : x + 8;
    drawTracked(ctx, def.title, px, y + 16, { size: 11.5, color: C.indigo900, tracking: 1.7 });
    let ly = y + 42;
    def.lines.forEach((line) => {
      ly = drawWrapped(ctx, line, px, ly, colW - (index === 0 ? 14 : 26), { size: 16.5, weight: 500, color: C.inkSoft, lineHeight: 1.38, maxLines: 2 }) + 8;
    });
  });
  y += 234;

  // Observations (remaining)
  const restObs = analysis.observations.slice(3);
  if (restObs.length > 0) {
    drawTracked(ctx, 'Also noticed', M, y, { size: 12, color: C.indigo900, tracking: 1.9 });
    y += 24;
    restObs.slice(0, 2).forEach((obs) => {
      const title = b.mc(obs.title);
      const body = b.mc(obs.body);
      drawFitLine(ctx, title, M, y, { size: 23, weight: 700, family: 'display', color: C.indigo950, maxWidth: innerW, minSize: 17 });
      y += 28;
      y = drawWrapped(ctx, body, M, y, innerW, { size: 18, weight: 450, color: C.inkSoft, lineHeight: 1.4, maxLines: 2 });
      y += 14;
    });
  }
  y += 8;

  // How we counted — compact two-column notes so the statement check always fits below.
  drawTracked(ctx, 'How we counted', M, y, { size: 12, color: C.indigo900, tracking: 1.9 });
  y += 22;
  rule(ctx, M, y, W - M, C.ink, 1.5);
  y += 14;
  const methodColW = (innerW - 40) / 2;
  const methods: Array<[string, string]> = [
    [
      'Money in, money out & internal transfers',
      'Money in is external credits; money out is external debits. Mirrored transfers between your own OPay accounts (matched by opposite direction, time, amount and reference) are removed from both. Savings habits read the savings-side row.',
    ],
    [
      'Monthly average, peak month & biggest',
      'Average monthly spend is external money out divided by calendar months in range, including partial months. Peak month is the highest money-out month (earlier wins ties). Biggest is the largest external row, in or out.',
    ],
    [
      'Recipients, categories, fees & busiest day',
      'Recipients come from narrations, ranked by count, minus fees, internal transfers, cash and your own name. Categories use keyword rules; fees match fee, charge, levy, commission, VAT or stamp-duty terms. Busiest day = most external rows; ties go to value moved, then date.',
    ],
    [
      'Personality & observations',
      'Personality is a deterministic score across spending mix, pace, timing, ticket size and savings habits. Observations appear only when their data thresholds are met. Categories and observations are for fun and reflection, not financial advice.',
    ],
  ];
  const drawMethod = (x: number, top: number, title: string, body: string): number => {
    drawFitLine(ctx, title, x, top, { size: 17.5, weight: 700, family: 'body', color: C.indigo950, maxWidth: methodColW, minSize: 14 });
    const bottom = drawWrapped(ctx, body, x, top + 23, methodColW, { size: 15, weight: 450, color: C.inkSoft, lineHeight: 1.4, maxLines: 6 });
    return bottom;
  };
  for (let row = 0; row < 2; row += 1) {
    const left = methods[row * 2];
    const right = methods[row * 2 + 1];
    const leftBottom = drawMethod(M, y, left[0], left[1]);
    const rightBottom = drawMethod(M + methodColW + 40, y, right[0], right[1]);
    y = Math.max(leftBottom, rightBottom) + 14;
  }

  // Statement check + disclaimer: always present, anchored above the footer.
  const boxH = 318;
  const boxY = b.contentBottom - boxH;
  fillRect(ctx, M, boxY, innerW, boxH, C.indigo950);
  const bx = M + 28;
  const bw = innerW - 56;
  drawTracked(ctx, 'Statement check', bx, boxY + 22, { size: 11.5, color: C.gold, tracking: 1.9 });
  const v = statement.validation;
  const statusLabel = v.status === 'reconciled' ? 'Reconciled to the kobo' : v.status === 'partial' ? 'Partly reconciled: check warnings' : 'Rows validated';
  const countLine = `${v.rowsRead} rows read · ${v.rowsParsed} parsed · ${v.internalPairs} internal pair${v.internalPairs === 1 ? '' : 's'} matched · ${v.duplicatesRemoved} duplicates removed · ${v.rowsSkipped} skipped · ${v.warnings.length} warning${v.warnings.length === 1 ? '' : 's'}.`;
  drawText(ctx, countLine, bx, boxY + 46, { size: 16, weight: 450, color: C.onDark, maxWidth: bw });
  let by = boxY + 76;
  if (v.openingBalance != null && v.closingBalance != null) {
    const computed = v.openingBalance + analysis.totalIn - analysis.totalOut;
    by =
      drawWrapped(
        ctx,
        `Opening ${b.amt(v.openingBalance)} + money in ${b.amt(analysis.totalIn)} − money out ${b.amt(analysis.totalOut)} = ${b.amt(computed)} vs closing ${b.amt(v.closingBalance)} · difference ${formatNairaSigned(analysis, b, v.balanceDelta ?? 0)}. Status: ${statusLabel}.`,
        bx,
        by,
        bw,
        { size: 16, weight: 450, color: C.onDark, lineHeight: 1.44, maxLines: 2 },
      );
  } else {
    by =
      drawWrapped(ctx, `Status: ${statusLabel}. This export has no opening or closing balance, so totals are checked against the transaction rows only.`, bx, by, bw, {
        size: 16,
        weight: 450,
        color: C.onDark,
        lineHeight: 1.44,
        maxLines: 2,
      });
  }
  rule(ctx, bx, boxY + boxH - 94, bx + bw, 'rgba(246,242,231,0.22)', 1.5);
  drawWrapped(
    ctx,
    'Opay Wrapped is an independent unofficial project. Not affiliated with, endorsed by or connected to OPay or its affiliates. OPay and the OPay logo are trademarks of their respective owner. Generated on this device; your statement was never uploaded. Built by Selim Abdulsalam.',
    bx,
    boxY + boxH - 78,
    bw,
    { size: 14.5, weight: 450, color: C.onDarkMuted, lineHeight: 1.48, maxLines: 3 },
  );
}

function formatNairaSigned(_analysis: Analysis, b: Board, value: number): string {
  return b.amt(value, { sign: true });
}

export async function renderRecapAppendix(
  statement: Statement,
  analysis: Analysis,
  options: ShareOptions,
): Promise<HTMLCanvasElement[]> {
  await ensureShareFonts();
  const { width: W, height: H } = SHARE_FORMATS.story;
  return [paintAppendixOne, paintAppendixTwo].map((paint) => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available in this browser.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    paint(ctx, W, H, statement, analysis, options);
    return canvas;
  });
}

export { MASKED_AMOUNT, drawImageAt };
