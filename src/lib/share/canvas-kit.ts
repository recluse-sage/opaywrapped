import { BRAND_COLORS, OPAY_BAR_PATH, OPAY_LETTER_PATHS, OPAY_LOOP_PATH, type BRAND_COLORS as ColorsType } from '../opay-mark';

export const C = BRAND_COLORS;
export type Color = string;

const FONT_FAMILY = {
  display: '"Bricolage Grotesque Variable", "Bricolage Grotesque", sans-serif',
  body: '"Instrument Sans Variable", "Instrument Sans", sans-serif',
  mono: '"DM Mono", monospace',
} as const;

export type FontFamily = keyof typeof FONT_FAMILY;
export type Ctx = CanvasRenderingContext2D;

export interface TextOpts {
  size: number;
  weight?: number;
  family?: FontFamily;
  color?: string;
  align?: CanvasTextAlign;
  maxWidth?: number;
  tracking?: number;
}

export function setFont(ctx: Ctx, size: number, weight = 500, family: FontFamily = 'body'): void {
  ctx.font = `${weight} ${Math.max(1, size)}px ${FONT_FAMILY[family]}`;
}

export function drawText(ctx: Ctx, text: string, x: number, y: number, opts: TextOpts): number {
  const { size, weight = 500, family = 'body', color = C.ink, align = 'left', maxWidth, tracking } = opts;
  let fontSize = size;
  setFont(ctx, fontSize, weight, family);
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  if (maxWidth != null) {
    fontSize = fitSingleLine(ctx, text, { maxWidth, maxSize: fontSize, minSize: Math.max(10, fontSize * 0.55), weight, family });
    setFont(ctx, fontSize, weight, family);
  }
  if (tracking) {
    const chars = [...text];
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const total = widths.reduce((sum, w) => sum + w, 0) + Math.max(0, chars.length - 1) * tracking;
    let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
    ctx.textAlign = 'left';
    for (let i = 0; i < chars.length; i += 1) {
      ctx.fillText(chars[i], cursor, y);
      cursor += widths[i] + tracking;
    }
    return y + fontSize;
  }
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
  return y + fontSize;
}

/** Mono uppercase label with manual tracking (reliable across browsers). */
export function drawTracked(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  opts: { size?: number; color?: string; weight?: number; tracking?: number; align?: CanvasTextAlign; maxWidth?: number } = {},
): number {
  const { size = 12, color = C.inkSoft, weight = 500, tracking = 2, align = 'left', maxWidth } = opts;
  const str = text.toUpperCase();
  let fontSize = size;
  let widths: number[] = [];
  const measureAll = () => {
    setFont(ctx, fontSize, weight, 'mono');
    widths = [...str].map((ch) => ctx.measureText(ch).width);
    return widths.reduce((a, b) => a + b, 0) + Math.max(0, str.length - 1) * tracking;
  };
  let total = measureAll();
  if (maxWidth != null) {
    while (total > maxWidth && fontSize > 8) {
      fontSize -= 0.5;
      total = measureAll();
    }
  }
  let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  setFont(ctx, fontSize, weight, 'mono');
  for (let i = 0; i < str.length; i += 1) {
    ctx.fillText(str[i], cursor, y);
    cursor += widths[i] + tracking;
  }
  return total;
}

export function wrapLines(ctx: Ctx, text: string, maxWidth: number): string[] {
  const paragraphs = String(text).replace(/\r/g, '').split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        line = test;
        continue;
      }
      if (line) {
        lines.push(line);
        line = '';
      }
      if (ctx.measureText(word).width <= maxWidth) {
        line = word;
        continue;
      }
      // Break an over-long token (URL, reference, long name) by characters.
      let chunk = '';
      for (const ch of word) {
        if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      line = chunk;
    }
    if (line) lines.push(line);
  }
  return lines.length > 0 ? lines : [''];
}

export interface ParagraphOpts {
  size: number;
  weight?: number;
  family?: FontFamily;
  color?: string;
  lineHeight?: number;
  align?: CanvasTextAlign;
  maxLines?: number;
}

export function drawWrapped(ctx: Ctx, text: string, x: number, y: number, maxWidth: number, opts: ParagraphOpts): number {
  const { size, weight = 450, family = 'body', color = C.ink, lineHeight = 1.45, align = 'left', maxLines } = opts;
  setFont(ctx, size, weight, family);
  let lines = wrapLines(ctx, text, maxWidth);
  if (maxLines && lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[lines.length - 1] ?? '';
    while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 1) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last.trimEnd()}…`;
  }
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  const anchorX = align === 'center' ? x + maxWidth / 2 : align === 'right' ? x + maxWidth : x;
  lines.forEach((line, index) => {
    ctx.fillText(line, anchorX, y + index * size * lineHeight);
  });
  return y + lines.length * size * lineHeight;
}

export function measureWrapped(ctx: Ctx, text: string, maxWidth: number, opts: ParagraphOpts, maxLines?: number): { height: number; lines: string[] } {
  const { size, weight = 450, family = 'body', lineHeight = 1.45 } = opts;
  setFont(ctx, size, weight, family);
  let lines = wrapLines(ctx, text, maxWidth);
  if (maxLines && lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[lines.length - 1] ?? '';
    while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 1) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last.trimEnd()}…`;
  }
  return { height: lines.length * size * lineHeight, lines };
}

export function fitSingleLine(
  ctx: Ctx,
  text: string,
  opts: { maxWidth: number; maxSize: number; minSize: number; weight: number; family: FontFamily },
): number {
  let size = opts.maxSize;
  while (size > opts.minSize) {
    setFont(ctx, size, opts.weight, opts.family);
    if (ctx.measureText(text).width <= opts.maxWidth) break;
    size -= 1;
  }
  return Math.max(opts.minSize, size);
}

export function drawFitLine(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  opts: TextOpts & { minSize?: number },
): number {
  const size = fitSingleLine(ctx, text, {
    maxWidth: opts.maxWidth ?? 900,
    maxSize: opts.size,
    minSize: opts.minSize ?? Math.max(12, opts.size * 0.5),
    weight: opts.weight ?? 700,
    family: opts.family ?? 'display',
  });
  drawText(ctx, text, x, y, { ...opts, size });
  return size;
}

export function rule(ctx: Ctx, x1: number, y: number, x2: number, y2OrColor: number | string, colorOrWidth?: string | number, maybeWidth?: number): void {
  // Accepts both (ctx, x1, y, x2, color, width) and (ctx, x1, y1, x2, y2, color, width).
  let toY: number;
  let color: string;
  let width: number;
  if (typeof y2OrColor === 'string') {
    toY = y;
    color = y2OrColor;
    width = typeof colorOrWidth === 'number' ? colorOrWidth : 1.5;
  } else {
    toY = y2OrColor;
    color = typeof colorOrWidth === 'string' ? colorOrWidth : C.ink;
    width = maybeWidth ?? 1;
  }
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, toY);
  ctx.stroke();
  ctx.restore();
}

export function dashedRule(ctx: Ctx, x1: number, y: number, x2: number, color: string, width = 1.5, dash: [number, number] = [8, 8]): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

export function fillRect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

export function roundedRectPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function fillRounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, color: string): void {
  roundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
}

export function strokeRounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, color: string, width = 1.5): void {
  roundedRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function circle(ctx: Ctx, cx: number, cy: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

export function strokeCircle(ctx: Ctx, cx: number, cy: number, r: number, color: string, width = 1.5, dash?: number[]): void {
  ctx.save();
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

export function arcStroke(ctx: Ctx, cx: number, cy: number, r: number, start: number, end: number, color: string, width: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, r, start, end);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'butt';
  ctx.stroke();
}

export function arrow(ctx: Ctx, cx: number, cy: number, size: number, direction: 'in' | 'out', color: string): void {
  const s = size;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.5, s * 0.12);
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  if (direction === 'in') {
    ctx.moveTo(cx + s * 0.3, cy - s * 0.3);
    ctx.lineTo(cx - s * 0.3, cy + s * 0.3);
    ctx.moveTo(cx - s * 0.3 + s * 0.26, cy + s * 0.3);
    ctx.lineTo(cx - s * 0.3, cy + s * 0.3);
    ctx.lineTo(cx - s * 0.3, cy + s * 0.3 - s * 0.26);
  } else {
    ctx.moveTo(cx - s * 0.3, cy + s * 0.3);
    ctx.lineTo(cx + s * 0.3, cy - s * 0.3);
    ctx.moveTo(cx + s * 0.3 - s * 0.26, cy - s * 0.3);
    ctx.lineTo(cx + s * 0.3, cy - s * 0.3);
    ctx.lineTo(cx + s * 0.3, cy - s * 0.3 + s * 0.26);
  }
  ctx.stroke();
  ctx.restore();
}

export function asterisk(ctx: Ctx, cx: number, cy: number, radius: number, color: string, widthOrRotation: number | string = 2.4, barWidth?: number): void {
  const rotation = typeof widthOrRotation === 'number' ? widthOrRotation : 0;
  const width = typeof widthOrRotation === 'string' ? 2.4 : barWidth ?? 2.4;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'square';
  for (let i = 0; i < 4; i += 1) {
    const angle = (Math.PI / 4) * i;
    ctx.beginPath();
    ctx.moveTo(-Math.cos(angle) * radius, -Math.sin(angle) * radius);
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    ctx.stroke();
  }
  ctx.restore();
}
export function barcode(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  const unit = Math.max(2, w / 74);
  const pattern = [2, 1, 3, 1, 1.5, 2.5, 1, 2, 1, 3, 1.5, 1, 2.5, 1.5, 1, 2, 3, 1, 1, 2, 1.5, 2, 1, 3, 2, 1, 1.5, 2.5];
  let cursor = x;
  let i = 0;
  while (cursor < x + w - unit) {
    const width = pattern[i % pattern.length] * unit;
    if (i % 2 === 0) {
      ctx.fillStyle = color;
      ctx.fillRect(cursor, y, Math.min(width, x + w - cursor), h);
    }
    cursor += width;
    i += 1;
  }
}

/* -------------------------------------------------------------------------- */
/* Images                                                                      */
/* -------------------------------------------------------------------------- */

const imageCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(src: string): Promise<HTMLImageElement> {
  let promise = imageCache.get(src);
  if (!promise) {
    promise = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`Could not load share-card image: ${src}`));
      image.src = src;
    });
    imageCache.set(src, promise);
  }
  return promise;
}

export function drawImageAt(ctx: Ctx, image: HTMLImageElement, cx: number, cy: number, size: number, rotation = 0, opacity = 1): void {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.drawImage(image, -size / 2, -size / 2, size, size);
  ctx.restore();
}

let fontsPromise: Promise<void> | null = null;

export async function ensureShareFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  if (!fontsPromise) {
    fontsPromise = (async () => {
      const loads = [
        '500 24px "DM Mono"',
        '600 24px "DM Mono"',
        '600 30px "Instrument Sans Variable"',
        '800 80px "Bricolage Grotesque Variable"',
        '700 40px "Bricolage Grotesque Variable"',
      ];
      await Promise.all(loads.map((font) => document.fonts.load(font).catch(() => undefined)));
      await document.fonts.ready;
    })();
  }
  await fontsPromise;
}

/* -------------------------------------------------------------------------- */
/* Brand marks                                                                 */
/* -------------------------------------------------------------------------- */

const letterPaths = typeof Path2D !== 'undefined' ? OPAY_LETTER_PATHS.map((d) => new Path2D(d)) : [];
const loopPath = typeof Path2D !== 'undefined' ? new Path2D(OPAY_LOOP_PATH) : null;
const barPath = typeof Path2D !== 'undefined' ? new Path2D(OPAY_BAR_PATH) : null;

/** Official OPay logo geometry. `light` draws the paper version for indigo fields. */
export function drawOPayLogo(ctx: Ctx, x: number, y: number, height: number, light = false): number {
  const scale = height / 40;
  const ink = light ? C.onDark : C.indigo900;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = ink;
  for (const path of letterPaths) ctx.fill(path);
  if (loopPath) {
    ctx.fillStyle = C.mint;
    ctx.fill(loopPath);
  }
  if (barPath) {
    ctx.fillStyle = ink;
    ctx.fill(barPath);
  }
  ctx.restore();
  return 85 * scale;
}

export interface ChromeOpts {
  onDark: boolean;
  rightLabel: string;
  periodLabel: string;
}

/* Seasonal festive accent drawn on the Wrapped wordmark in card / PDF / video chrome. Fixed
   palette so the hat stays recognisably Santa on every edition background (matches SantaHat.tsx). */
const SANTA = {
  red: '#D74332',
  redDeep: '#B32E25',
  redLight: '#EE6450',
  cream: '#FFF9EE',
  ink: '#15122A',
} as const;

let santaCrownPath: Path2D | null = null;

function drawChromeSantaHat(ctx: Ctx, anchorX: number, anchorY: number, width: number): void {
  if (typeof Path2D === 'undefined') return;
  if (!santaCrownPath) {
    santaCrownPath = new Path2D(
      'M8.1 26.7C7.9 16.4 12.9 6.2 22.8 4.7C29.2 3.7 34.8 6 38 10.2C36.5 14.3 32.9 16.1 30.5 18.3C32.7 20.1 34.7 23.5 35.7 26.7Z',
    );
  }
  const crown = santaCrownPath;
  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.rotate(0.15);
  const k = width / 46;
  ctx.scale(k, k);
  ctx.translate(-23, -33.2);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = SANTA.ink;

  ctx.fillStyle = SANTA.red;
  ctx.fill(crown);
  ctx.fillStyle = SANTA.redDeep;
  ctx.beginPath();
  ctx.moveTo(30.5, 18.8);
  ctx.bezierCurveTo(32.6, 20.6, 34.6, 23.6, 35.4, 26.7);
  ctx.lineTo(33.4, 26.7);
  ctx.bezierCurveTo(32.6, 23.9, 31.4, 21.3, 29.8, 18.8);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(24.6, 6.3);
  ctx.bezierCurveTo(26.7, 9.4, 28, 12.8, 28.4, 16.8);
  ctx.strokeStyle = SANTA.redDeep;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = SANTA.redLight;
  ctx.beginPath();
  ctx.moveTo(12.2, 21.2);
  ctx.bezierCurveTo(13.1, 13.6, 17, 8.4, 22.4, 6.5);
  ctx.bezierCurveTo(18.5, 9.4, 15.8, 14, 14.5, 21.6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = SANTA.ink;
  ctx.lineWidth = 2.2;
  ctx.stroke(crown);

  ctx.beginPath();
  ctx.roundRect(3.4, 26, 39.2, 7.2, 3.5);
  ctx.fillStyle = SANTA.cream;
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(12.6, 29.7);
  ctx.lineTo(14.8, 29.7);
  ctx.moveTo(31.2, 29.7);
  ctx.lineTo(33.4, 29.7);
  ctx.strokeStyle = 'rgba(21, 18, 42, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(39.3, 13.3, 4.1, 0, Math.PI * 2);
  ctx.fillStyle = SANTA.cream;
  ctx.fill();
  ctx.strokeStyle = SANTA.ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
}

/** Top bar: official OPay logo + Wrapped + by Selim Abdulsalam, with a right-hand section label. */
export function drawChromeHeader(ctx: Ctx, W: number, M: number, y: number, opts: ChromeOpts): void {
  const { onDark, rightLabel } = opts;
  const ink = onDark ? C.onDark : C.indigo900;
  const muted = onDark ? C.onDarkMuted : C.muted;
  const logoH = 31;
  const logoW = drawOPayLogo(ctx, M, y, logoH, onDark);
  let x = M + logoW + 12;
  drawText(ctx, '/', x, y + 1, { size: 28, weight: 500, family: 'mono', color: muted });
  x += 22;
  drawText(ctx, 'Wrapped', x, y + 1, { size: 28, weight: 800, family: 'display', color: ink });
  setFont(ctx, 28, 800, 'display');
  const wrappedW = ctx.measureText('Wrapped').width;
  drawChromeSantaHat(ctx, x + wrappedW * 0.72, y + 2.6, 24);
  x += wrappedW + 14;
  drawText(ctx, 'by', x, y + 10, { size: 15, weight: 500, family: 'body', color: muted });
  setFont(ctx, 15, 500, 'body');
  x += ctx.measureText('by').width + 6;
  drawText(ctx, 'Selim Abdulsalam', x, y + 10, { size: 15, weight: 650, family: 'body', color: ink });
  setFont(ctx, 15, 650, 'body');
  const authorW = ctx.measureText('Selim Abdulsalam').width;
  fillRect(ctx, x, y + 27, authorW, 1.6, C.mint);
  drawTracked(ctx, rightLabel, W - M, y + 9, { size: 12, tracking: 1.9, color: muted, align: 'right', maxWidth: Math.max(180, W - M - (x + authorW + 26)) });
}

/** Bottom brand strip. Product name + author credit URL match the website's credit link. */
export function drawChromeFooter(ctx: Ctx, W: number, H: number, M: number, onDark: boolean): void {
  const ink = onDark ? C.onDarkMuted : C.muted;
  const strong = onDark ? C.onDark : C.ink;
  const footerLineY = H - (onDark ? 86 : 86);
  const textY = H - 60;
  rule(ctx, M, footerLineY, W - M, footerLineY, onDark ? 'rgba(246,242,231,0.22)' : 'rgba(21,18,42,0.22)', 1.5);
  drawText(ctx, 'OPay Wrapped by', M, textY, { size: 18, weight: 600, family: 'body', color: strong });
  setFont(ctx, 18, 600, 'body');
  const byW = ctx.measureText('OPay Wrapped by').width;
  const authorX = M + byW + 7;
  drawText(ctx, 'Selim Abdulsalam', authorX, textY, { size: 18, weight: 700, family: 'body', color: strong });
  setFont(ctx, 18, 700, 'body');
  const authorW = ctx.measureText('Selim Abdulsalam').width;
  fillRect(ctx, authorX, textY + 21, authorW, 2, onDark ? C.mint : C.mint500);
  drawTracked(ctx, 'selimabdulsalam.com · unofficial', W - M, textY + 4, {
    size: 11.5,
    tracking: 1.6,
    color: ink,
    align: 'right',
    maxWidth: W - M - (authorX + authorW + 26),
  });
}

export function drawCornerTicks(ctx: Ctx, W: number, H: number, M: number, color: string): void {
  const len = 18;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  const tick = (x: number, y: number, dx: number, dy: number) => {
    ctx.beginPath();
    ctx.moveTo(x + dx * len, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy * len);
    ctx.stroke();
  };
  tick(M * 0.45, M * 0.45, 1, 1);
  tick(W - M * 0.45, M * 0.45, -1, 1);
  tick(M * 0.45, H - M * 0.45, 1, -1);
  tick(W - M * 0.45, H - M * 0.45, -1, -1);
  ctx.restore();
}

export type PaletteName = keyof typeof BRAND_COLORS;
export type PaletteColor = (typeof ColorsType)[PaletteName];

/* -------------------------------------------------------------------------- */
/* Class-style compatibility surface used by the card painters                 */
/* -------------------------------------------------------------------------- */

export const COLORS = C;
export const FONT_FAMILIES = FONT_FAMILY;

export interface CardPalette {
  bg: string;
  fg: string;
  muted: string;
  rule: string;
  accent: string;
  accentText: string;
  accent2: string;
  logoLight: boolean;
  isDark: boolean;
}

export const PALETTES: Record<'indigo' | 'deep' | 'paper' | 'mint' | 'gold', CardPalette> = {
  indigo: { bg: C.indigo900, fg: C.onDark, muted: C.onDarkMuted, rule: 'rgba(246,242,231,0.22)', accent: C.mint, accentText: C.mint300, accent2: C.gold, logoLight: true, isDark: true },
  deep: { bg: C.indigo950, fg: C.onDark, muted: C.onDarkMuted, rule: 'rgba(246,242,231,0.22)', accent: C.mint, accentText: C.mint300, accent2: C.gold, logoLight: true, isDark: true },
  paper: { bg: C.paper, fg: C.ink, muted: C.muted, rule: 'rgba(21,18,42,0.18)', accent: C.indigo900, accentText: C.indigo900, accent2: C.mint, logoLight: false, isDark: false },
  mint: { bg: C.mint, fg: C.indigo950, muted: 'rgba(17,8,51,0.72)', rule: 'rgba(17,8,51,0.22)', accent: C.indigo950, accentText: C.indigo950, accent2: C.paperBright, logoLight: false, isDark: false },
  gold: { bg: C.gold100, fg: C.indigo950, muted: 'rgba(17,8,51,0.68)', rule: 'rgba(17,8,51,0.2)', accent: C.indigo950, accentText: C.indigo900, accent2: C.gold, logoLight: false, isDark: false },
};

function spacedWidth(ctx: Ctx, text: string, tracking: number): number {
  const base = ctx.measureText(text).width;
  return base + Math.max(0, text.length - 1) * tracking;
}

function drawSpaced(ctx: Ctx, text: string, x: number, y: number, font: string, weight: number, size: number, family: FontFamily, color: string, align: CanvasTextAlign, tracking: number): number {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (!tracking) {
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    ctx.textAlign = 'left';
    return ctx.measureText(text).width;
  }
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((sum, w) => sum + w, 0) + tracking * Math.max(0, chars.length - 1);
  let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursor, y);
    cursor += widths[i] + tracking;
  }
  void font;
  void weight;
  void size;
  void family;
  return total;
}

/** Function-backed helper object with a convenient method surface. */
export class CanvasKit {
  ctx: Ctx;
  W: number;
  H: number;
  M = 72;
  palette: CardPalette;
  compact: boolean;
  tall: boolean;
  footerY: number;
  contentTop: number;

  constructor(ctx: Ctx, W: number, H: number, palette: CardPalette = PALETTES.paper) {
    this.ctx = ctx;
    this.W = W;
    this.H = H;
    this.palette = palette;
    this.compact = H <= 1100;
    this.tall = H >= 1700;
    this.footerY = H - (this.compact ? 86 : this.tall ? 122 : 104);
    this.contentTop = this.compact ? 136 : 164;
  }

  background(color?: string) {
    this.ctx.fillStyle = color ?? this.palette.bg;
    this.ctx.fillRect(0, 0, this.W, this.H);
  }

  rect(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, w, h);
  }

  strokeRect(x: number, y: number, w: number, h: number, color: string, width = 1.5) {
    this.ctx.save();
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = width;
    this.ctx.strokeRect(x, y, w, h);
    this.ctx.restore();
  }

  rule(x1: number, y1: number, x2: number, y2: number, color: string, width = 1, dash?: number[]) {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  circle(cx: number, cy: number, r: number, fill?: string, stroke?: string, lineWidth = 1.5) {
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
    ctx.restore();
  }

  measure(text: string, size: number, weight = 500, font: FontFamily = 'body', tracking = 0): number {
    const ctx = this.ctx;
    ctx.save();
    setFont(ctx, size, weight, font);
    const w = spacedWidth(ctx, text, tracking);
    ctx.restore();
    return w;
  }

  fitSize(text: string, maxWidth: number, opts: { weight?: number; font?: FontFamily; max: number; min: number; tracking?: number }): number {
    let lo = opts.min;
    let hi = opts.max;
    for (let i = 0; i < 12; i += 1) {
      const mid = (lo + hi) / 2;
      if (this.measure(text, mid, opts.weight ?? 760, opts.font ?? 'display', opts.tracking ?? 0) <= maxWidth) lo = mid;
      else hi = mid;
    }
    return Math.floor(lo);
  }

  lines(text: string, maxWidth: number, opts: { weight?: number; font?: FontFamily; size: number; tracking?: number }): string[] {
    const ctx = this.ctx;
    ctx.save();
    setFont(ctx, opts.size, opts.weight ?? 450, opts.font ?? 'body');
    const out = wrapLines(ctx, text, maxWidth);
    ctx.restore();
    return out;
  }

  text(text: string, x: number, y: number, opts: { size: number; weight?: number; family?: FontFamily; font?: FontFamily; color?: string; align?: CanvasTextAlign; maxWidth?: number; tracking?: number }): number {
    const ctx = this.ctx;
    const family = opts.family ?? opts.font ?? 'body';
    const weight = opts.weight ?? 500;
    let size = opts.size;
    if (opts.maxWidth != null) {
      size = fitSingleLine(ctx, text, { maxWidth: opts.maxWidth, maxSize: size, minSize: Math.max(10, size * 0.55), weight, family });
    }
    const font = `${weight} ${Math.max(1, size)}px ${FONT_FAMILY[family]}`;
    const align = opts.align ?? 'left';
    return drawSpaced(ctx, text, x, y + size * 0.82, font, weight, size, family, opts.color ?? C.ink, align, opts.tracking ?? 0);
  }

  tracked(text: string, x: number, y: number, opts: { size?: number; color?: string; weight?: number; tracking?: number; align?: CanvasTextAlign; maxWidth?: number } = {}): number {
    const ctx = this.ctx;
    const str = text.toUpperCase();
    let size = opts.size ?? 12;
    const weight = opts.weight ?? 500;
    const tracking = opts.tracking ?? 2;
    const align = opts.align ?? 'left';
    if (opts.maxWidth != null) {
      while (this.measure(str, size, weight, 'mono', tracking) > opts.maxWidth && size > 7) size -= 0.5;
    }
    const font = `${weight} ${size}px ${FONT_FAMILY.mono}`;
    return drawSpaced(ctx, str, x, y, font, weight, size, 'mono', opts.color ?? C.ink, align, tracking);
  }

  rotated(cx: number, cy: number, angle: number, draw: () => void) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.translate(-cx, -cy);
    draw();
    ctx.restore();
  }

  asterisk(cx: number, cy: number, radius: number, color: string, rotation = 0, barWidth = 2.4) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    ctx.strokeStyle = color;
    ctx.lineWidth = barWidth;
    ctx.lineCap = 'butt';
    for (let i = 0; i < 4; i += 1) {
      const a = (Math.PI / 4) * i;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
      ctx.lineTo(-Math.cos(a) * radius, -Math.sin(a) * radius);
      ctx.stroke();
    }
    ctx.restore();
  }
}
