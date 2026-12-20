import { buildChapters } from '../analyze';
import {
  activeDayCopy,
  activeDayHeadline,
  biggestCopy,
  biggestHeadline,
  categoriesCopy,
  categoriesHeadline,
  coverHeadline,
  coverLead,
  feesCopy,
  feesHeadline,
  finaleCopy,
  finaleHeadline,
  overviewCopy,
  overviewHeadline,
  peakCopy,
  peakHeadline,
  recipientsCopy,
  recipientsHeadline,
} from '../copy';
import { BRAND_COLORS as C } from '../opay-mark';
import { RENDERS } from '../renders';
import { renderShareCard, SLIDE_TITLES } from '../share/cards';
import {
  drawChromeFooter,
  drawChromeHeader,
  drawTracked,
  drawWrapped,
  ensureShareFonts,
  fillRect,
  fillRounded,
  loadImage,
  setFont,
  wrapLines,
  type Ctx,
  type FontFamily,
} from '../share/canvas-kit';
import { safeFileSlug } from '../share/export';
import { maskCopy } from '../share/mask';
import type { Analysis, ShareOptions, SlideId, Statement, StoryChapter } from '../types';

/* -------------------------------------------------------------------------- */
/* Public types                                                               */
/* -------------------------------------------------------------------------- */

export type VideoFormatId = 'portrait' | 'landscape';

export interface VideoFormatInfo {
  id: VideoFormatId;
  label: string;
  ratio: string;
  width: number;
  height: number;
  hint: string;
}

export const VIDEO_FORMATS: Record<VideoFormatId, VideoFormatInfo> = {
  portrait: {
    id: 'portrait',
    label: 'Mobile',
    ratio: '9:16',
    width: 1080,
    height: 1920,
    hint: 'Vertical for phones, stories and reels',
  },
  landscape: {
    id: 'landscape',
    label: 'Laptop',
    ratio: '16:9',
    width: 1920,
    height: 1080,
    hint: 'Widescreen for laptops and big screens',
  },
};

export const VIDEO_FORMAT_ORDER: VideoFormatId[] = ['portrait', 'landscape'];

export interface VideoProgress {
  phase: 'preparing' | 'recording';
  percent: number;
  label: string;
}

export interface RecordRecapVideoInput {
  statement: Statement;
  analysis: Analysis;
  options: ShareOptions;
  format: VideoFormatId;
  canvas: HTMLCanvasElement;
  onProgress?: (progress: VideoProgress) => void;
  signal?: AbortSignal;
}

export interface RecordedRecapVideo {
  blob: Blob;
  fileName: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  durationMs: number;
  width: number;
  height: number;
}

interface Script {
  kicker: string;
  headline: string;
  body: string;
}

interface PreparedVideo {
  chapters: StoryChapter[];
  slides: HTMLCanvasElement[];
  scripts: Script[];
  card: HTMLImageElement;
  introMs: number;
  outroMs: number;
  chapterMs: number;
  totalMs: number;
}

interface SceneLook {
  bg: string;
  fg: string;
  muted: string;
  accent: string;
  onDark: boolean;
}

/* -------------------------------------------------------------------------- */
/* Timeline + drawing constants                                               */
/* -------------------------------------------------------------------------- */

const INTRO_MS = 3000;
const OUTRO_MS = 4600;
const TRANSITION_MS = 620;
const EXIT_TRANSITION_MS = 460;

/* Prefer universally playable H.264 MP4 where the browser can encode it, then WebM (VP9/VP8),
   and only fall back to a bare `video/mp4` (some browsers encode VP9 inside MP4) if nothing else. */
const MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4;codecs=avc1.42001f',
  'video/mp4;codecs=avc1.4D401F',
  'video/mp4;codecs=avc1',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4',
];

const SCENE_LOOKS: Record<SlideId, SceneLook> = {
  cover: { bg: C.indigo950, fg: C.onDark, muted: C.onDarkMuted, accent: C.mint, onDark: true },
  overview: { bg: C.paper, fg: C.ink, muted: C.muted, accent: C.indigo900, onDark: false },
  biggest: { bg: C.indigo900, fg: C.onDark, muted: C.onDarkMuted, accent: C.gold, onDark: true },
  month: { bg: C.mint, fg: C.indigo950, muted: C.indigo800, accent: C.indigo950, onDark: false },
  recipients: { bg: C.indigo950, fg: C.onDark, muted: C.onDarkMuted, accent: C.mint, onDark: true },
  categories: { bg: C.paperBright, fg: C.ink, muted: C.muted, accent: C.indigo900, onDark: false },
  'active-day': { bg: C.gold100, fg: C.ink, muted: C.muted, accent: C.indigo900, onDark: false },
  fees: { bg: C.paper, fg: C.ink, muted: C.muted, accent: C.gold500, onDark: false },
  personality: { bg: C.mint, fg: C.indigo950, muted: C.indigo800, accent: C.indigo950, onDark: false },
  observations: { bg: C.paper, fg: C.ink, muted: C.muted, accent: C.coral, onDark: false },
  finale: { bg: C.indigo900, fg: C.onDark, muted: C.onDarkMuted, accent: C.gold, onDark: true },
};

/* -------------------------------------------------------------------------- */
/* Small maths + drawing helpers                                              */
/* -------------------------------------------------------------------------- */

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutCubic = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const fadeAt = (t: number, delay: number, duration: number) => easeOutCubic((t - delay) / duration);

function alphaDraw(ctx: Ctx, alpha: number, fn: () => void): void {
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  fn();
  ctx.restore();
}

function fitLinesSize(
  ctx: Ctx,
  lines: string[],
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight = 800,
  family: FontFamily = 'display',
): number {
  let size = startSize;
  for (; size > minSize; size -= 2) {
    setFont(ctx, size, weight, family);
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (widest <= maxWidth) break;
  }
  return size;
}

function drawRing(ctx: Ctx, cx: number, cy: number, radius: number, width: number, color: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawDottedRing(ctx: Ctx, cx: number, cy: number, radius: number, color: string, width = 2): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash([3, 11]);
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawHeroCard(
  ctx: Ctx,
  image: HTMLImageElement,
  cx: number,
  cy: number,
  size: number,
  opts: { alpha: number; rotate: number; scale?: number },
): void {
  const { alpha, rotate, scale = 1 } = opts;
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.translate(cx, cy);
  ctx.rotate(rotate);
  ctx.scale(scale, scale);
  ctx.drawImage(image, -size / 2, -size / 2, size, size);
  ctx.restore();
}

function drawSlideCanvas(
  ctx: Ctx,
  W: number,
  H: number,
  slide: HTMLCanvasElement,
  opts: { alpha: number; tx?: number; ty?: number; scale?: number },
): void {
  const { alpha, tx = 0, ty = 0, scale = 1 } = opts;
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.translate(W / 2 + tx, H / 2 + ty);
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(slide, -W / 2, -H / 2, W, H);
  ctx.restore();
}

function drawStoryCard(
  ctx: Ctx,
  slide: HTMLCanvasElement,
  cx: number,
  cy: number,
  w: number,
  h: number,
  opts: { alpha: number; rotate: number; scale: number; shadowColor: string; shadowOffset: number },
): void {
  const { alpha, rotate, scale, shadowColor, shadowOffset } = opts;
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.translate(cx, cy);
  ctx.rotate(rotate);
  ctx.scale(scale, scale);
  ctx.fillStyle = shadowColor;
  ctx.fillRect(-w / 2 + shadowOffset, -h / 2 + shadowOffset, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(slide, -w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(17, 8, 51, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawPill(ctx: Ctx, text: string, x: number, y: number, bg: string, fg: string, shadow = C.gold): { w: number; h: number } {
  setFont(ctx, 26, 650, 'body');
  const textW = ctx.measureText(text).width;
  const w = textW + 54;
  const h = 76;
  fillRounded(ctx, x + 6, y + 6, w, h, 3, shadow);
  fillRounded(ctx, x, y, w, h, 3, bg);
  setFont(ctx, 26, 650, 'body');
  ctx.fillStyle = fg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 27, y + h / 2 + 1);
  return { w, h };
}

/* -------------------------------------------------------------------------- */
/* Scripts for the landscape cut                                              */
/* -------------------------------------------------------------------------- */

function buildScripts(chapters: StoryChapter[], statement: Statement, analysis: Analysis, options: ShareOptions): Script[] {
  const mc = (text: string) => maskCopy(text, statement, analysis, options);
  const total = chapters.length;
  return chapters.map((chapter) => {
    const kicker = `Chapter ${String(chapter.number).padStart(2, '0')} / ${String(total).padStart(2, '0')} · ${chapter.title}`;
    let headline = chapter.title;
    let body = '';
    switch (chapter.id) {
      case 'cover':
        headline = coverHeadline(statement, options.hideNames);
        body = coverLead(statement);
        break;
      case 'overview':
        headline = overviewHeadline(analysis);
        body = overviewCopy(analysis);
        break;
      case 'biggest':
        headline = biggestHeadline(analysis.biggest?.direction);
        body = biggestCopy(analysis);
        break;
      case 'month':
        headline = peakHeadline(analysis, statement);
        body = peakCopy(analysis, statement);
        break;
      case 'recipients':
        headline = recipientsHeadline(analysis);
        body = recipientsCopy(analysis);
        break;
      case 'categories':
        headline = categoriesHeadline(analysis);
        body = categoriesCopy(analysis);
        break;
      case 'active-day':
        headline = activeDayHeadline(analysis);
        body = activeDayCopy(analysis);
        break;
      case 'fees':
        headline = feesHeadline(analysis);
        body = feesCopy(analysis);
        break;
      case 'personality':
        headline = analysis.persona.name;
        body = analysis.persona.description || analysis.persona.tagline;
        break;
      case 'observations': {
        const first = analysis.observations[0];
        headline = first?.title ?? 'Things we noticed.';
        body = first?.body ?? 'A few patterns hiding in plain sight.';
        break;
      }
      case 'finale':
        headline = finaleHeadline(statement, options.hideNames);
        body = finaleCopy();
        break;
      default:
        break;
    }
    return { kicker, headline: mc(headline), body: mc(body) };
  });
}

/* -------------------------------------------------------------------------- */
/* Preparing slides                                                           */
/* -------------------------------------------------------------------------- */

async function prepareRecapVideo(
  input: Omit<RecordRecapVideoInput, 'canvas'>,
): Promise<PreparedVideo> {
  const { statement, analysis, options, format, onProgress } = input;
  await ensureShareFonts();
  const chapters = buildChapters(analysis);
  const card = await loadImage(RENDERS.card);
  const slides: HTMLCanvasElement[] = [];

  for (let index = 0; index < chapters.length; index += 1) {
    onProgress?.({
      phase: 'preparing',
      percent: (index / chapters.length) * 100,
      label: `Rendering “${SLIDE_TITLES[chapters[index].id]}”…`,
    });
    const full = await renderShareCard({
      slide: chapters[index].id,
      format: 'story',
      statement,
      analysis,
      options,
    });
    if (format === 'landscape') {
      // The card sits at ~484 px wide in the widescreen cut — 540 × 960 keeps it crisp without
      // holding eleven 1080 × 1920 canvases in memory.
      const small = document.createElement('canvas');
      small.width = 540;
      small.height = 960;
      const sctx = small.getContext('2d');
      if (sctx) {
        sctx.imageSmoothingEnabled = true;
        sctx.imageSmoothingQuality = 'high';
        sctx.drawImage(full, 0, 0, small.width, small.height);
        slides.push(small);
      } else {
        slides.push(full);
      }
    } else {
      slides.push(full);
    }
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
  }

  onProgress?.({ phase: 'preparing', percent: 100, label: 'Setting the reel…' });

  const scripts = buildScripts(chapters, statement, analysis, options);
  const chapterMs = Math.min(
    5200,
    Math.max(3300, Math.round((57000 - INTRO_MS - OUTRO_MS) / Math.max(1, chapters.length))),
  );
  const totalMs = INTRO_MS + chapters.length * chapterMs + OUTRO_MS;

  return { chapters, slides, scripts, card, introMs: INTRO_MS, outroMs: OUTRO_MS, chapterMs, totalMs };
}

export function recapVideoDurationMs(chapterCount: number): number {
  const chapterMs = Math.min(5200, Math.max(3300, Math.round((57000 - INTRO_MS - OUTRO_MS) / Math.max(1, chapterCount))));
  return INTRO_MS + chapterCount * chapterMs + OUTRO_MS;
}

/* -------------------------------------------------------------------------- */
/* Intro + outro frames                                                       */
/* -------------------------------------------------------------------------- */

function drawIntro(
  ctx: Ctx,
  W: number,
  H: number,
  format: VideoFormatId,
  prepared: PreparedVideo,
  statement: Statement,
  t: number,
): void {
  const { introMs, card } = prepared;
  const exit = 1 - easeInOutCubic((t - (introMs - 420)) / 420);
  if (exit <= 0.001) return;
  const landscape = format === 'landscape';
  const M = landscape ? 96 : 84;

  alphaDraw(ctx, exit, () => {
    drawChromeHeader(ctx, W, 72, 38, { onDark: true, rightLabel: 'YOUR YEAR WITH RECEIPTS', periodLabel: statement.period.shortLabel });
    drawChromeFooter(ctx, W, H, 72, true);
  });

  const kicker = `OPay Wrapped · ${statement.period.yearLabel} Edition`;
  const pK = fadeAt(t, 80, 600);
  alphaDraw(ctx, exit * pK, () => {
    ctx.save();
    ctx.translate(0, 18 * (1 - pK));
    drawTracked(ctx, kicker, M, landscape ? 196 : 198, { size: 16, tracking: 2.4, color: C.mint });
    ctx.restore();
  });

  const lines = ['Your money', 'went places.'];
  const titleSize = fitLinesSize(ctx, lines, W - M * 2, landscape ? 144 : 132, 62);
  const titleY = landscape ? 246 : 252;
  const lineH = titleSize * 0.94;
  const pT = fadeAt(t, 150, 720);
  alphaDraw(ctx, exit * pT, () => {
    ctx.save();
    ctx.translate(0, 40 * (1 - pT));
    drawTextSafe(ctx, lines[0], M, titleY, titleSize, C.onDark);
    // line 2: highlight only “places.”
    setFont(ctx, titleSize, 800, 'display');
    const wentW = ctx.measureText('went ').width;
    const placesW = ctx.measureText('places.').width;
    const y2 = titleY + lineH;
    drawTextSafe(ctx, 'went ', M, y2, titleSize, C.onDark);
    fillRect(ctx, M + wentW - 8, y2 + titleSize * 0.08, placesW + 16, titleSize * 0.82, C.mint);
    drawTextSafe(ctx, 'places.', M + wentW, y2, titleSize, C.indigo950);
    ctx.restore();
  });
  const titleBottom = titleY + lineH + titleSize;

  const pS = fadeAt(t, 380, 640);
  alphaDraw(ctx, exit * pS, () => {
    ctx.save();
    ctx.translate(0, 22 * (1 - pS));
    drawWrapped(ctx, 'Your year in money, with receipts.', M, titleBottom + (landscape ? 34 : 30), landscape ? 880 : W - M * 2, {
      size: landscape ? 31 : 30,
      weight: 480,
      family: 'body',
      color: C.onDarkMuted,
      lineHeight: 1.35,
      maxLines: 2,
    });
    ctx.restore();
  });

  /* 3D card art */
  const pA = fadeAt(t, 200, 900);
  const artCx = landscape ? 1500 : W / 2;
  const artCy = landscape ? 525 : 1190;
  const ringR = landscape ? 272 : 320;
  const ringW = landscape ? 76 : 84;
  const cardSize = landscape ? 590 : 690;
  const floatY = Math.sin(t / 820) * 10;
  alphaDraw(ctx, exit * pA, () => {
    drawRing(ctx, artCx, artCy, ringR, ringW, C.mint);
    drawDottedRing(ctx, artCx, artCy, ringR + 64, 'rgba(246,242,231,0.28)', 2);
  });
  drawHeroCard(ctx, card, artCx, artCy + floatY, cardSize, {
    alpha: exit * pA,
    rotate: -0.06 - 0.05 * (1 - pA),
    scale: 0.92 + 0.08 * pA,
  });

  /* tiny gold tape beside the card, echoing the cover art */
  alphaDraw(ctx, exit * pA, () => {
    ctx.save();
    ctx.translate(artCx - ringR - 14, artCy - 34);
    ctx.rotate(-0.14);
    fillRect(ctx, 0, 0, 58, 22, C.gold);
    ctx.restore();
  });
}

function drawIntroPoster(
  ctx: Ctx,
  W: number,
  H: number,
  format: VideoFormatId,
  prepared: PreparedVideo,
  statement: Statement,
): void {
  drawIntro(ctx, W, H, format, prepared, statement, Math.min(prepared.introMs - 700, 1700));
}

function drawOutro(
  ctx: Ctx,
  W: number,
  H: number,
  format: VideoFormatId,
  prepared: PreparedVideo,
  statement: Statement,
  analysis: Analysis,
  ot: number,
): void {
  const landscape = format === 'landscape';
  const last = prepared.chapters.length - 1;
  const M = landscape ? 96 : 84;

  /* Cross-fade the final scene out underneath the closing card. */
  if (ot < EXIT_TRANSITION_MS && last >= 0) {
    const e = easeOutCubic(ot / EXIT_TRANSITION_MS);
    if (landscape) {
      drawLandscapeChapter(ctx, W, H, prepared, last, prepared.chapterMs, {
        entering: false,
        outerAlpha: 1 - e,
        periodLabel: statement.period.shortLabel,
      });
    } else {
      drawSlideCanvas(ctx, W, H, prepared.slides[last], { alpha: 1 - e, ty: -28 * e, scale: 1 - 0.02 * e });
    }
  }

  const enter = easeOutCubic(clamp01(ot / EXIT_TRANSITION_MS));
  alphaDraw(ctx, enter, () => {
    drawChromeHeader(ctx, W, 72, 38, { onDark: true, rightLabel: 'THAT’S A WRAP', periodLabel: statement.period.shortLabel });
    drawChromeFooter(ctx, W, H, 72, true);
  });

  const pK = fadeAt(ot, 140, 520);
  alphaDraw(ctx, pK, () => {
    ctx.save();
    ctx.translate(0, 16 * (1 - pK));
    drawTracked(ctx, `The wrap · ${statement.period.yearLabel}`, M, landscape ? 196 : 200, { size: 16, tracking: 2.4, color: C.mint });
    ctx.restore();
  });

  const lines = ['That’s a', 'wrap.'];
  const titleSize = fitLinesSize(ctx, lines, landscape ? 1060 : W - M * 2, landscape ? 166 : 158, 64);
  const titleY = landscape ? 250 : 258;
  const lineH = titleSize * 0.95;
  const pT = fadeAt(ot, 200, 700);
  alphaDraw(ctx, pT, () => {
    ctx.save();
    ctx.translate(0, 40 * (1 - pT));
    drawTextSafe(ctx, lines[0], M, titleY, titleSize, C.onDark);
    drawTextSafe(ctx, lines[1], M, titleY + lineH, titleSize, C.gold);
    ctx.restore();
  });
  const titleBottom = titleY + lineH + titleSize;

  const pS = fadeAt(ot, 420, 620);
  alphaDraw(ctx, pS, () => {
    ctx.save();
    ctx.translate(0, 22 * (1 - pS));
    const sub = `${statement.period.label} · ${analysis.txCount} transaction${analysis.txCount === 1 ? '' : 's'} · with receipts`;
    drawWrapped(ctx, sub, M, titleBottom + 34, landscape ? 980 : W - M * 2, {
      size: landscape ? 29 : 28,
      weight: 480,
      family: 'body',
      color: C.onDarkMuted,
      lineHeight: 1.4,
      maxLines: 2,
    });
    ctx.restore();
  });

  const pP = fadeAt(ot, 600, 560);
  const bodyTop = titleBottom + 34 + (landscape ? 84 : 88);
  alphaDraw(ctx, pP, () => {
    ctx.save();
    ctx.translate(0, 20 * (1 - pP));
    drawPill(ctx, 'Share it with the group chat.', M, bodyTop, C.mint, C.indigo950);
    ctx.restore();
  });

  /* Art: ring + card + asterisk seal */
  const pA = fadeAt(ot, 260, 840);
  const artCx = landscape ? 1500 : W / 2;
  const artCy = landscape ? 520 : 1300;
  const ringR = landscape ? 272 : 292;
  const ringW = landscape ? 74 : 82;
  const cardSize = landscape ? 590 : 620;
  const floatY = Math.sin(ot / 900) * 9;
  alphaDraw(ctx, pA, () => {
    drawRing(ctx, artCx, artCy, ringR, ringW, C.mint);
    drawDottedRing(ctx, artCx, artCy, ringR + 60, 'rgba(246,242,231,0.28)', 2);
  });
  drawHeroCard(ctx, prepared.card, artCx, artCy + floatY, cardSize, {
    alpha: pA,
    rotate: 0.055 + 0.04 * (1 - pA),
    scale: 0.93 + 0.07 * pA,
  });
  alphaDraw(ctx, pA, () => {
    ctx.save();
    ctx.translate(artCx - ringR - 8, artCy - 32);
    ctx.rotate(-0.14);
    fillRect(ctx, 0, 0, 56, 22, C.gold);
    ctx.restore();
  });
}

function drawTextSafe(ctx: Ctx, text: string, x: number, y: number, size: number, color: string): void {
  setFont(ctx, size, 800, 'display');
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(text, x, y);
}

/* -------------------------------------------------------------------------- */
/* Chapter scenes                                                             */
/* -------------------------------------------------------------------------- */

function drawPortraitChapter(
  ctx: Ctx,
  W: number,
  H: number,
  prepared: PreparedVideo,
  index: number,
  lt: number,
): void {
  const { slides, chapterMs } = prepared;
  const slide = slides[index];
  const e = easeOutCubic(clamp01(lt / TRANSITION_MS));
  if (lt < TRANSITION_MS) {
    // Card-deck slide: the previous page drifts left and shrinks while the new opaque page
    // covers it from the right. Opaque incoming pages avoid double-exposed type mid-turn.
    if (index > 0) {
      drawSlideCanvas(ctx, W, H, slides[index - 1], { alpha: 1, tx: -W * 0.16 * e, scale: 1 - 0.035 * e });
    }
    drawSlideCanvas(ctx, W, H, slide, { alpha: 1, tx: W * (1 - e) });
    return;
  }
  const hold = clamp01((lt - TRANSITION_MS) / Math.max(1, chapterMs - TRANSITION_MS));
  drawSlideCanvas(ctx, W, H, slide, { alpha: 1, scale: 1 + 0.018 * easeInOutCubic(hold) });
}

interface LandscapeChapterOpts {
  entering: boolean;
  outerAlpha: number;
  periodLabel: string;
  /** Optional vertical exit offset used when the closing card takes over. */
  exitLift?: number;
}

function drawLandscapeChapter(
  ctx: Ctx,
  W: number,
  H: number,
  prepared: PreparedVideo,
  index: number,
  lt: number,
  opts: LandscapeChapterOpts,
): void {
  const { chapters, slides, scripts } = prepared;
  const chapter = chapters[index];
  const look = SCENE_LOOKS[chapter.id] ?? SCENE_LOOKS.cover;
  const script = scripts[index];
  const slide = slides[index];
  const { entering, outerAlpha, periodLabel } = opts;
  if (outerAlpha <= 0.001) return;

  const M = 88;
  const contentMax = 1080;
  const TRANS = TRANSITION_MS;

  const pK = entering ? easeOutCubic(clamp01((lt - 10) / 400)) : 1;
  const pBar = entering ? easeOutCubic(clamp01((lt - 80) / 420)) : 1;
  const pT = entering ? easeOutCubic(clamp01((lt - 100) / 440)) : 1;
  const pB = entering ? easeOutCubic(clamp01((lt - 170) / 420)) : 1;
  const pC = entering ? easeOutCubic(clamp01((lt - 70) / 520)) : 1;
  const floatY = entering ? 0 : Math.sin((lt - TRANS) / 1200) * 7;

  alphaDraw(ctx, outerAlpha, () => {
    fillRect(ctx, 0, 0, W, H, look.bg);
    ctx.save();
    if (opts.exitLift) ctx.translate(0, opts.exitLift);
    drawChromeHeader(ctx, W, 72, 38, {
      onDark: look.onDark,
      rightLabel: `Chapter ${String(chapter.number).padStart(2, '0')} / ${String(chapters.length).padStart(2, '0')}`,
      periodLabel,
    });
    drawChromeFooter(ctx, W, H, 72, look.onDark);
    ctx.restore();
  });

  /* Left column: kicker, accent bar, headline, body */
  alphaDraw(ctx, outerAlpha * pK, () => {
    ctx.save();
    ctx.translate(-30 * (1 - pK), 0);
    drawTracked(ctx, script.kicker, M, 188, { size: 16, tracking: 2.3, color: look.muted, maxWidth: contentMax });
    ctx.restore();
  });

  alphaDraw(ctx, outerAlpha * pBar, () => {
    ctx.save();
    ctx.translate(M, 230);
    ctx.scale(Math.max(0.001, pBar), 1);
    fillRect(ctx, 0, 0, 98, 6, look.accent);
    ctx.restore();
  });

  const headlineTop = 258;
  const headlineSize = (() => {
    let size = 98;
    for (; size > 60; size -= 2) {
      setFont(ctx, size, 800, 'display');
      if (wrapLines(ctx, script.headline, contentMax).length <= 3) break;
    }
    return size;
  })();
  alphaDraw(ctx, outerAlpha * pT, () => {
    ctx.save();
    ctx.translate(0, 38 * (1 - pT));
    drawWrapped(ctx, script.headline, M, headlineTop, contentMax, {
      size: headlineSize,
      weight: 800,
      family: 'display',
      color: look.fg,
      lineHeight: 0.98,
      maxLines: 3,
    });
    ctx.restore();
  });
  const headlineLines = (() => {
    setFont(ctx, headlineSize, 800, 'display');
    return wrapLines(ctx, script.headline, contentMax).slice(0, 3);
  })();
  const bodyTop = headlineTop + headlineLines.length * headlineSize * 0.98 + 26;

  alphaDraw(ctx, outerAlpha * pB, () => {
    ctx.save();
    ctx.translate(0, 26 * (1 - pB));
    drawWrapped(ctx, script.body, M, bodyTop, Math.min(contentMax, 1040), {
      size: 27,
      weight: 450,
      family: 'body',
      color: look.muted,
      lineHeight: 1.5,
      maxLines: 4,
    });
    ctx.restore();
  });

  /* Right column: framed 9:16 story card */
  const cardH = 856;
  const cardW = cardH * (9 / 16);
  const cardCx = W - 100 - cardW / 2;
  const cardCy = 112 + cardH / 2;

  alphaDraw(ctx, outerAlpha * pC * 0.95, () => {
    drawRing(ctx, cardCx, cardCy, cardW * 0.64, 30, look.onDark ? 'rgba(246, 242, 231, 0.14)' : 'rgba(17, 8, 51, 0.08)');
    drawDottedRing(ctx, cardCx, cardCy, cardW * 0.8, look.onDark ? 'rgba(246, 242, 231, 0.18)' : 'rgba(17, 8, 51, 0.1)', 2);
  });

  drawStoryCard(ctx, slide, cardCx, cardCy + floatY, cardW, cardH, {
    alpha: outerAlpha * pC,
    rotate: -0.026 * (1 - pC),
    scale: 0.94 + 0.06 * pC,
    shadowColor: look.onDark ? C.gold : C.indigo900,
    shadowOffset: 16,
  });
}

/* -------------------------------------------------------------------------- */
/* Frame dispatcher                                                           */
/* -------------------------------------------------------------------------- */

function drawFrameAt(
  ctx: Ctx,
  format: VideoFormatId,
  prepared: PreparedVideo,
  statement: Statement,
  analysis: Analysis,
  t: number,
): void {
  const { width: W, height: H } = VIDEO_FORMATS[format];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  fillRect(ctx, 0, 0, W, H, C.indigo950);


  const { introMs, outroMs, chapterMs, chapters } = prepared;
  const chapterEnd = introMs + chapters.length * chapterMs;

  if (t < introMs) {
    drawIntro(ctx, W, H, format, prepared, statement, t);
    return;
  }
  if (t < chapterEnd) {
    const local = t - introMs;
    const index = Math.min(chapters.length - 1, Math.floor(local / chapterMs));
    const lt = local - index * chapterMs;
    if (format === 'portrait') {
      drawPortraitChapter(ctx, W, H, prepared, index, lt);
    } else {
      const entering = lt < TRANSITION_MS;
      const periodLabel = statement.period.shortLabel;
      if (entering && index > 0) {
        // Previous scene stays composed underneath while the next cross-fades over it.
        drawLandscapeChapter(ctx, W, H, prepared, index - 1, chapterMs, { entering: false, outerAlpha: 1, periodLabel });
      }
      const outerAlpha = entering ? easeOutCubic(clamp01(lt / TRANSITION_MS)) : 1;
      drawLandscapeChapter(ctx, W, H, prepared, index, lt, { entering, outerAlpha, periodLabel });
    }
    return;
  }
  const ot = Math.min(outroMs, t - chapterEnd);
  drawOutro(ctx, W, H, format, prepared, statement, analysis, ot);
}

/* -------------------------------------------------------------------------- */
/* Poster + recorder                                                          */
/* -------------------------------------------------------------------------- */

/** Draw a representative still (the opening frame) into the preview canvas. */
export async function renderRecapVideoPoster(input: {
  statement: Statement;
  analysis: Analysis;
  options: ShareOptions;
  format: VideoFormatId;
  canvas: HTMLCanvasElement;
}): Promise<void> {
  const { statement, analysis, format, canvas } = input;
  await ensureShareFonts();
  const card = await loadImage(RENDERS.card);
  const { width, height } = VIDEO_FORMATS[format];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const chapters = buildChapters(analysis).map((chapter, index) => ({ ...chapter, number: index + 1 }));
  const empty: PreparedVideo = {
    chapters,
    slides: [],
    scripts: [],
    card,
    introMs: INTRO_MS,
    outroMs: OUTRO_MS,
    chapterMs: 4500,
    totalMs: 0,
  };
  fillRect(ctx, 0, 0, width, height, C.indigo950);
  drawIntroPoster(ctx, width, height, format, empty, statement);
}

function pickMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const candidate of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) return candidate;
    } catch {
      // keep probing
    }
  }
  return null;
}

export function isVideoRecordingSupported(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (typeof MediaRecorder === 'undefined') return false;
  const canvas = document.createElement('canvas');
  if (typeof canvas.captureStream !== 'function') return false;
  return pickMimeType() !== null;
}

export function recapVideoFileName(statement: Statement, format: VideoFormatId, options: ShareOptions, extension: 'mp4' | 'webm'): string {
  const period = safeFileSlug(statement.period.yearLabel) || 'statement';
  const suffix = [options.hideAmounts ? 'no-amounts' : null, options.hideNames ? 'no-names' : null].filter(Boolean).join('-');
  return `opay-wrapped-${period}-recap-video-${format}${suffix ? `-${suffix}` : ''}.${extension}`;
}

/**
 * Render and record the ~1 minute recap reel locally. Drawing happens in real time on the
 * supplied canvas and is captured with MediaRecorder (MP4 where the browser supports it,
 * otherwise WebM). No frame or byte leaves the device.
 */
export async function recordRecapVideo(input: RecordRecapVideoInput): Promise<RecordedRecapVideo> {
  const { statement, analysis, options, format, canvas, onProgress, signal } = input;
  const mimeType = pickMimeType();
  if (!mimeType) {
    throw new Error('This browser cannot record video. Try the latest Chrome, Edge or Safari.');
  }
  if (typeof canvas.captureStream !== 'function') {
    throw new Error('This browser cannot capture a canvas as video.');
  }

  const prepared = await prepareRecapVideo({ statement, analysis, options, format, onProgress });
  if (signal?.aborted) throw new DOMException('Recording cancelled', 'AbortError');

  const { width, height } = VIDEO_FORMATS[format];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');

  const { totalMs } = prepared;
  drawFrameAt(ctx, format, prepared, statement, analysis, 0);

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: format === 'landscape' ? 9_000_000 : 8_000_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  };

  let aborted = false;
  const onAbort = () => {
    aborted = true;
  };
  signal?.addEventListener('abort', onAbort, { once: true });

  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('The video recorder stopped unexpectedly. Try again.'));
  });

  let raf = 0;
  const startedAt = performance.now();
  let lastReport = 0;

  const cleanup = () => {
    window.cancelAnimationFrame(raf);
    signal?.removeEventListener('abort', onAbort);
    stream.getTracks().forEach((track) => track.stop());
  };

  try {
    recorder.start(800);
    onProgress?.({ phase: 'recording', percent: 0, label: 'Recording your Wrapped…' });

    await new Promise<void>((resolve, reject) => {
      const tick = (now: number) => {
        if (aborted) {
          window.cancelAnimationFrame(raf);
          reject(new DOMException('Recording cancelled', 'AbortError'));
          return;
        }
        const elapsed = Math.min(totalMs, now - startedAt);
        drawFrameAt(ctx, format, prepared, statement, analysis, elapsed);
        if (now - lastReport > 200 || elapsed >= totalMs) {
          lastReport = now;
          const percent = Math.min(100, (elapsed / totalMs) * 100);
          const secondsLeft = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));
          onProgress?.({
            phase: 'recording',
            percent,
            label: secondsLeft > 0 ? `${secondsLeft}s left — keep this tab visible` : 'Finishing the file…',
          });
        }
        if (elapsed >= totalMs) {
          drawFrameAt(ctx, format, prepared, statement, analysis, totalMs);
          // Give the capture stream one beat to swallow the final frame, then stop cleanly.
          window.setTimeout(() => {
            if (recorder.state !== 'inactive') recorder.stop();
          }, 140);
          return;
        }
        raf = window.requestAnimationFrame(tick);
      };
      raf = window.requestAnimationFrame(tick);

      const settle = () => {
        stopped.then(resolve, reject);
      };
      // If abort happens mid-recording, stop the recorder so the promise can reject promptly.
      const abortCheck = () => {
        if (aborted && recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
      };
      signal?.addEventListener('abort', abortCheck, { once: true });
      settle();
    });

    if (aborted) throw new DOMException('Recording cancelled', 'AbortError');

    const actualMime = recorder.mimeType || mimeType;
    const extension: 'mp4' | 'webm' = actualMime.includes('mp4') ? 'mp4' : 'webm';
    const baseType = actualMime.split(';')[0];
    const blob = new Blob(chunks, { type: baseType });
    if (blob.size === 0) throw new Error('The video file came back empty. Try again in another browser.');
    cleanup();
    return {
      blob,
      fileName: recapVideoFileName(statement, format, options, extension),
      mimeType: baseType,
      extension,
      durationMs: totalMs,
      width,
      height,
    };
  } catch (error) {
    try {
      if (recorder.state !== 'inactive') recorder.stop();
    } catch {
      // ignore
    }
    cleanup();
    throw error;
  }
}
