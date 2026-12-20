import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
  WebMOutputFormat,
} from 'mediabunny';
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
import { getTrack, prepareThemeAudioBuffer, type TrackId } from '../music';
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
  measureWrapped,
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
    width: 720,
    height: 1280,
    hint: 'Vertical for phones, stories and reels',
  },
  landscape: {
    id: 'landscape',
    label: 'Laptop',
    ratio: '16:9',
    width: 1280,
    height: 720,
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
  /** Selected theme track; its 30 s preview is mixed into the exported file. */
  musicTrackId: TrackId;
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

interface SceneLook {
  bg: string;
  fg: string;
  muted: string;
  accent: string;
  onDark: boolean;
}

interface PreparedVideo {
  format: VideoFormatId;
  W: number;
  H: number;
  chapters: StoryChapter[];
  scripts: Script[];
  /** Portrait: pre-composed 720×1280 scene canvases. */
  portraitScenes: HTMLCanvasElement[];
  /** Landscape: 540×960 story cards drawn on the right of each scene. */
  landscapeCards: HTMLCanvasElement[];
  card: HTMLImageElement;
  chapterMs: number;
  totalMs: number;
}

interface CodecPlan {
  container: 'mp4' | 'webm';
  videoCodec: 'avc' | 'vp9' | 'vp8';
  audioCodec: 'aac' | 'opus';
  extension: 'mp4' | 'webm';
  mime: string;
  videoBitrate: number;
  /** Actual encoded frame size (WebM fallback uses 75% dimensions for fast software encoding). */
  width: number;
  height: number;
  fps: number;
}

/* -------------------------------------------------------------------------- */
/* Timeline + visual constants                                                */
/* -------------------------------------------------------------------------- */

const FPS = 24;
const INTRO_MS = 2400;
const OUTRO_MS = 3400;
const TARGET_MS = 29000;
const TRANSITION_MS = 560;
const EXIT_TRANSITION_MS = 420;
const AUDIO_BITRATE = 96_000;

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
/* Small helpers                                                              */
/* -------------------------------------------------------------------------- */

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutCubic = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const fadeAt = (t: number, delay: number, duration: number) => easeOutCubic((t - delay) / duration);
const pad2 = (value: number) => String(value).padStart(2, '0');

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

function fitCenteredTitle(
  ctx: Ctx,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  maxLines: number,
  weight = 800,
  family: FontFamily = 'display',
): number {
  let size = startSize;
  for (; size > minSize; size -= 2) {
    setFont(ctx, size, weight, family);
    if (wrapLines(ctx, text, maxWidth).length <= maxLines) break;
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

function drawStoryCard(
  ctx: Ctx,
  card: HTMLCanvasElement,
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
  ctx.drawImage(card, -w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(17, 8, 51, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawSceneImage(
  ctx: Ctx,
  W: number,
  H: number,
  scene: HTMLCanvasElement,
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
  ctx.drawImage(scene, -W / 2, -H / 2, W, H);
  ctx.restore();
}

function drawTextSafe(ctx: Ctx, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center'): void {
  setFont(ctx, size, 800, 'display');
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillText(text, x, y);
}

function drawPill(ctx: Ctx, text: string, x: number, y: number, bg: string, fg: string, shadow = C.gold): { w: number; h: number } {
  setFont(ctx, 24, 650, 'body');
  const textW = ctx.measureText(text).width;
  const w = textW + 48;
  const h = 68;
  fillRounded(ctx, x + 6, y + 6, w, h, 3, shadow);
  fillRounded(ctx, x, y, w, h, 3, bg);
  setFont(ctx, 24, 650, 'body');
  ctx.fillStyle = fg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 24, y + h / 2 + 1);
  return { w, h };
}

function drawCenteredPill(ctx: Ctx, text: string, cx: number, y: number, bg: string, fg: string, shadow = C.gold): { w: number; h: number } {
  setFont(ctx, 24, 650, 'body');
  const w = ctx.measureText(text).width + 48;
  return drawPill(ctx, text, cx - w / 2, y, bg, fg, shadow);
}

/* -------------------------------------------------------------------------- */
/* Scripts                                                                    */
/* -------------------------------------------------------------------------- */

function buildScripts(chapters: StoryChapter[], statement: Statement, analysis: Analysis, options: ShareOptions): Script[] {
  const mc = (text: string) => maskCopy(text, statement, analysis, options);
  const total = chapters.length;
  return chapters.map((chapter) => {
    const kicker = `Chapter ${pad2(chapter.number)} / ${pad2(total)} · ${chapter.title}`;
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
/* Portrait scene composition (mobile-first, vertically centred)              */
/* -------------------------------------------------------------------------- */

function drawPortraitScene(
  ctx: Ctx,
  W: number,
  H: number,
  look: SceneLook,
  chapter: StoryChapter,
  index: number,
  total: number,
  squareCard: HTMLCanvasElement,
  script: Script,
  periodLabel: string,
): void {
  fillRect(ctx, 0, 0, W, H, look.bg);

  /* Decorative orbital ring behind the card */
  const ringColor = look.onDark ? 'rgba(246, 242, 231, 0.13)' : 'rgba(17, 8, 51, 0.1)';
  drawDottedRing(ctx, W / 2, H * 0.52, 478, ringColor, 2);
  alphaDraw(ctx, 0.5, () => drawRing(ctx, W / 2, H * 0.52, 520, 2, look.onDark ? 'rgba(246, 242, 231, 0.08)' : 'rgba(17, 8, 51, 0.06)'));

  drawChromeHeader(ctx, W, 72, 40, {
    onDark: look.onDark,
    rightLabel: `${pad2(index + 1)} / ${pad2(total)}`,
    periodLabel,
  });
  drawChromeFooter(ctx, W, H, 72, look.onDark);

  const titleText = SLIDE_TITLES[chapter.id];
  const titleSize = fitCenteredTitle(ctx, titleText, 900, 82, 52, 2);
  setFont(ctx, titleSize, 800, 'display');
  const titleLines = Math.min(2, wrapLines(ctx, titleText, 900).length);
  const titleH = titleLines * titleSize * 0.94;

  const bodySize = 27;
  const bodyLineHeight = 1.4;
  const bodyMaxWidth = 880;
  const bodyMeasure = script.body
    ? measureWrapped(ctx, script.body, bodyMaxWidth, {
        size: bodySize,
        weight: 450,
        family: 'body',
        lineHeight: bodyLineHeight,
        maxLines: 3,
      })
    : { height: 0 };
  const bodyH = bodyMeasure.height;

  const kickerSize = 15;
  const gapKickerTitle = 12;
  const gapTitleCard = 30;
  const gapCardBody = 28;
  const cardSize = 900;
  const groupH = 14 + gapKickerTitle + titleH + gapTitleCard + cardSize + (bodyH > 0 ? gapCardBody + bodyH : 0);
  const areaTop = 112;
  const areaBottom = H - 116;
  let y = areaTop + Math.max(0, (areaBottom - areaTop - groupH) / 2);

  drawTracked(ctx, `Chapter ${pad2(index + 1)} / ${pad2(total)}`, W / 2, y, {
    size: kickerSize,
    tracking: 2.5,
    color: look.accent,
    align: 'center',
    maxWidth: W - 140,
  });
  y += 14 + gapKickerTitle;

  drawWrapped(ctx, titleText, 90, y, 900, {
    size: titleSize,
    weight: 800,
    family: 'display',
    color: look.fg,
    lineHeight: 0.94,
    align: 'center',
    maxLines: 2,
  });
  y += titleH + gapTitleCard;

  drawStoryCard(ctx, squareCard, W / 2, y + cardSize / 2, cardSize, cardSize, {
    alpha: 1,
    rotate: 0,
    scale: 1,
    shadowColor: look.onDark ? C.gold : C.indigo900,
    shadowOffset: 18,
  });
  y += cardSize + gapCardBody;

  if (bodyH > 0) {
    drawWrapped(ctx, script.body, 100, y, bodyMaxWidth, {
      size: bodySize,
      weight: 450,
      family: 'body',
      color: look.muted,
      lineHeight: bodyLineHeight,
      align: 'center',
      maxLines: 3,
    });
  }
}

function drawPortraitChapterFrame(ctx: Ctx, W: number, H: number, prepared: PreparedVideo, index: number, lt: number): void {
  const scenes = prepared.portraitScenes;
  const scene = scenes[index];
  if (!scene) return;
  const e = easeOutCubic(clamp01(lt / TRANSITION_MS));
  if (lt < TRANSITION_MS) {
    if (index > 0 && scenes[index - 1]) {
      drawSceneImage(ctx, W, H, scenes[index - 1], { alpha: 1, tx: -W * 0.16 * e, scale: 1 - 0.035 * e });
    }
    drawSceneImage(ctx, W, H, scene, { alpha: 1, tx: W * (1 - e) });
    return;
  }
  // The hold after the slide-in is a still image; the encoder stores it as one long-duration frame.
  drawSceneImage(ctx, W, H, scene, { alpha: 1 });
}

/* -------------------------------------------------------------------------- */
/* Landscape scenes (1920×1080 logical, 1280×720 output)                      */
/* -------------------------------------------------------------------------- */

function drawLandscapeChapter(
  ctx: Ctx,
  W: number,
  H: number,
  look: SceneLook,
  _chapter: StoryChapter,
  index: number,
  total: number,
  card: HTMLCanvasElement,
  script: Script,
  periodLabel: string,
  lt: number,
  entering: boolean,
  outerAlpha: number,
): void {
  if (outerAlpha <= 0.001) return;
  const M = 88;
  const contentMax = 1080;
  const pK = entering ? easeOutCubic(clamp01((lt - 10) / 380)) : 1;
  const pBar = entering ? easeOutCubic(clamp01((lt - 70) / 380)) : 1;
  const pT = entering ? easeOutCubic(clamp01((lt - 90) / 400)) : 1;
  const pB = entering ? easeOutCubic(clamp01((lt - 150) / 390)) : 1;
  const pC = entering ? easeOutCubic(clamp01((lt - 60) / 480)) : 1;
  const floatY = 0;

  alphaDraw(ctx, outerAlpha, () => {
    fillRect(ctx, 0, 0, W, H, look.bg);
    drawChromeHeader(ctx, W, 72, 38, {
      onDark: look.onDark,
      rightLabel: `Chapter ${pad2(index + 1)} / ${pad2(total)}`,
      periodLabel,
    });
    drawChromeFooter(ctx, W, H, 72, look.onDark);
  });

  alphaDraw(ctx, outerAlpha * pK, () => {
    ctx.save();
    ctx.translate(-28 * (1 - pK), 0);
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
  const headlineSize = fitCenteredTitle(ctx, script.headline, contentMax, 94, 60, 3);
  setFont(ctx, headlineSize, 800, 'display');
  const headlineLines = Math.min(3, wrapLines(ctx, script.headline, contentMax).length);
  const headlineHeight = headlineLines * headlineSize * 0.98;

  alphaDraw(ctx, outerAlpha * pT, () => {
    ctx.save();
    ctx.translate(0, 34 * (1 - pT));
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

  const bodyTop = headlineTop + headlineHeight + 26;
  alphaDraw(ctx, outerAlpha * pB, () => {
    ctx.save();
    ctx.translate(0, 24 * (1 - pB));
    drawWrapped(ctx, script.body, M, bodyTop, 1040, {
      size: 27,
      weight: 450,
      family: 'body',
      color: look.muted,
      lineHeight: 1.48,
      maxLines: 4,
    });
    ctx.restore();
  });

  const cardH = 856;
  const cardW = cardH * (9 / 16);
  const cardCx = W - 100 - cardW / 2;
  const cardCy = 112 + cardH / 2;

  alphaDraw(ctx, outerAlpha * pC * 0.95, () => {
    drawRing(ctx, cardCx, cardCy, cardW * 0.64, 30, look.onDark ? 'rgba(246, 242, 231, 0.14)' : 'rgba(17, 8, 51, 0.08)');
    drawDottedRing(ctx, cardCx, cardCy, cardW * 0.8, look.onDark ? 'rgba(246, 242, 231, 0.18)' : 'rgba(17, 8, 51, 0.1)', 2);
  });

  drawStoryCard(ctx, card, cardCx, cardCy + floatY, cardW, cardH, {
    alpha: outerAlpha * pC,
    rotate: -0.026 * (1 - pC),
    scale: 0.94 + 0.06 * pC,
    shadowColor: look.onDark ? C.gold : C.indigo900,
    shadowOffset: 16,
  });
}

/* -------------------------------------------------------------------------- */
/* Intro + outro                                                              */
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
  const exit = 1 - easeInOutCubic((t - (INTRO_MS - 380)) / 380);
  if (exit <= 0.001) return;
  const landscape = format === 'landscape';

  alphaDraw(ctx, exit, () => {
    drawChromeHeader(ctx, W, 72, 38, { onDark: true, rightLabel: 'YOUR YEAR WITH RECEIPTS', periodLabel: statement.period.shortLabel });
    drawChromeFooter(ctx, W, H, 72, true);
  });

  const lines = ['Your money', 'went places.'];
  const pK = fadeAt(t, 50, 480);
  const pT = fadeAt(t, 120, 640);
  const pS = fadeAt(t, 330, 560);
  const pA = fadeAt(t, 170, 760);
  const floatY = Math.sin(t / 760) * 9;
  const kicker = `OPay Wrapped · ${statement.period.yearLabel} Edition`;

  if (!landscape) {
    const cx = W / 2;
    const M = 80;
    alphaDraw(ctx, exit * pK, () => {
      ctx.save();
      ctx.translate(0, 14 * (1 - pK));
      drawTracked(ctx, kicker, cx, 202, { size: 15, tracking: 2.4, color: C.mint, align: 'center', maxWidth: W - 2 * M });
      ctx.restore();
    });

    const titleSize = fitLinesSize(ctx, lines, W - 2 * M, 126, 56);
    const titleY = 246;
    const lineH = titleSize * 0.95;
    const y2 = titleY + lineH;
    alphaDraw(ctx, exit * pT, () => {
      ctx.save();
      ctx.translate(0, 32 * (1 - pT));
      drawTextSafe(ctx, lines[0], cx, titleY, titleSize, C.onDark);
      setFont(ctx, titleSize, 800, 'display');
      const wentW = ctx.measureText('went ').width;
      const placesW = ctx.measureText('places.').width;
      const startX = cx - (wentW + placesW) / 2;
      drawTextSafe(ctx, 'went ', startX, y2, titleSize, C.onDark, 'left');
      fillRect(ctx, startX + wentW - 8, y2 + titleSize * 0.08, placesW + 16, titleSize * 0.82, C.mint);
      drawTextSafe(ctx, 'places.', startX + wentW, y2, titleSize, C.indigo950, 'left');
      ctx.restore();
    });
    const titleBottom = y2 + titleSize;

    alphaDraw(ctx, exit * pS, () => {
      ctx.save();
      ctx.translate(0, 20 * (1 - pS));
      drawWrapped(ctx, 'Your year in money, with receipts.', M, titleBottom + 34, W - 2 * M, {
        size: 29,
        weight: 480,
        family: 'body',
        color: C.onDarkMuted,
        lineHeight: 1.38,
        align: 'center',
        maxLines: 2,
      });
      ctx.restore();
    });

    const artCx = cx;
    const artCy = 1250;
    const ringR = 300;
    const ringW = 80;
    const cardSize = 640;
    alphaDraw(ctx, exit * pA, () => {
      drawRing(ctx, artCx, artCy, ringR, ringW, C.mint);
      drawDottedRing(ctx, artCx, artCy, ringR + 62, 'rgba(246,242,231,0.28)', 2);
    });
    drawHeroCard(ctx, prepared.card, artCx, artCy + floatY, cardSize, {
      alpha: exit * pA,
      rotate: -0.06 - 0.05 * (1 - pA),
      scale: 0.92 + 0.08 * pA,
    });
    alphaDraw(ctx, exit * pA, () => {
      ctx.save();
      ctx.translate(artCx - ringR - 12, artCy - 34);
      ctx.rotate(-0.14);
      fillRect(ctx, 0, 0, 56, 22, C.gold);
      ctx.restore();
    });
    return;
  }

  /* Landscape intro */
  const M = 96;
  alphaDraw(ctx, exit * pK, () => {
    ctx.save();
    ctx.translate(0, 16 * (1 - pK));
    drawTracked(ctx, kicker, M, 196, { size: 16, tracking: 2.4, color: C.mint });
    ctx.restore();
  });
  const titleSize = fitLinesSize(ctx, lines, W - 2 * M, 144, 64);
  const titleY = 246;
  const lineH = titleSize * 0.94;
  const y2 = titleY + lineH;
  alphaDraw(ctx, exit * pT, () => {
    ctx.save();
    ctx.translate(0, 36 * (1 - pT));
    drawTextSafe(ctx, lines[0], M, titleY, titleSize, C.onDark, 'left');
    setFont(ctx, titleSize, 800, 'display');
    const wentW = ctx.measureText('went ').width;
    const placesW = ctx.measureText('places.').width;
    drawTextSafe(ctx, 'went ', M, y2, titleSize, C.onDark, 'left');
    fillRect(ctx, M + wentW - 8, y2 + titleSize * 0.08, placesW + 16, titleSize * 0.82, C.mint);
    drawTextSafe(ctx, 'places.', M + wentW, y2, titleSize, C.indigo950, 'left');
    ctx.restore();
  });
  alphaDraw(ctx, exit * pS, () => {
    ctx.save();
    ctx.translate(0, 20 * (1 - pS));
    drawWrapped(ctx, 'Your year in money, with receipts.', M, titleY + 2 * lineH + 32, 880, {
      size: 31,
      weight: 480,
      family: 'body',
      color: C.onDarkMuted,
      lineHeight: 1.35,
      maxLines: 2,
    });
    ctx.restore();
  });
  const artCx = 1500;
  const artCy = 525;
  alphaDraw(ctx, exit * pA, () => {
    drawRing(ctx, artCx, artCy, 272, 76, C.mint);
    drawDottedRing(ctx, artCx, artCy, 272 + 60, 'rgba(246,242,231,0.28)', 2);
  });
  drawHeroCard(ctx, prepared.card, artCx, artCy + floatY, 590, {
    alpha: exit * pA,
    rotate: -0.06 - 0.05 * (1 - pA),
    scale: 0.92 + 0.08 * pA,
  });
  alphaDraw(ctx, exit * pA, () => {
    ctx.save();
    ctx.translate(artCx - 272 - 14, artCy - 34);
    ctx.rotate(-0.14);
    fillRect(ctx, 0, 0, 56, 22, C.gold);
    ctx.restore();
  });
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
  const enter = easeOutCubic(clamp01(ot / EXIT_TRANSITION_MS));

  alphaDraw(ctx, enter, () => {
    drawChromeHeader(ctx, W, 72, 38, { onDark: true, rightLabel: 'THAT’S A WRAP', periodLabel: statement.period.shortLabel });
    drawChromeFooter(ctx, W, H, 72, true);
  });

  const lines = ['That’s a', 'wrap.'];
  const pK = fadeAt(ot, 120, 480);
  const pT = fadeAt(ot, 180, 640);
  const pS = fadeAt(ot, 380, 520);
  const pP = fadeAt(ot, 500, 440);
  const pA = fadeAt(ot, 210, 740);
  const floatY = Math.sin(ot / 820) * 8;
  const sub = `${statement.period.label} · ${analysis.txCount} transaction${analysis.txCount === 1 ? '' : 's'} · with receipts`;

  if (!landscape) {
    const cx = W / 2;
    alphaDraw(ctx, pK, () => {
      ctx.save();
      ctx.translate(0, 14 * (1 - pK));
      drawTracked(ctx, `The wrap · ${statement.period.yearLabel}`, cx, 196, {
        size: 15,
        tracking: 2.4,
        color: C.mint,
        align: 'center',
        maxWidth: W - 160,
      });
      ctx.restore();
    });

    const titleSize = fitLinesSize(ctx, lines, W - 160, 144, 60);
    const titleY = 236;
    const lineH = titleSize * 0.95;
    const y2 = titleY + lineH;
    const titleBottom = y2 + titleSize;
    alphaDraw(ctx, pT, () => {
      ctx.save();
      ctx.translate(0, 34 * (1 - pT));
      drawTextSafe(ctx, lines[0], cx, titleY, titleSize, C.onDark);
      drawTextSafe(ctx, lines[1], cx, y2, titleSize, C.gold);
      ctx.restore();
    });

    const subSize = 27;
    const subWidth = 840;
    const subMeasure = measureWrapped(ctx, sub, subWidth, {
      size: subSize,
      weight: 480,
      family: 'body',
      lineHeight: 1.4,
      maxLines: 2,
    });
    const subY = titleBottom + 22;
    alphaDraw(ctx, pS, () => {
      ctx.save();
      ctx.translate(0, 18 * (1 - pS));
      drawWrapped(ctx, sub, cx - subWidth / 2, subY, subWidth, {
        size: subSize,
        weight: 480,
        family: 'body',
        color: C.onDarkMuted,
        lineHeight: 1.4,
        align: 'center',
        maxLines: 2,
      });
      ctx.restore();
    });

    const pillY = subY + subMeasure.height + 26;
    alphaDraw(ctx, pP, () => {
      ctx.save();
      ctx.translate(0, 16 * (1 - pP));
      drawCenteredPill(ctx, 'Share it with the group chat.', cx, pillY, C.mint, C.indigo950);
      ctx.restore();
    });

    const artCx = cx;
    const artCy = Math.max(pillY + 400, 1250);
    alphaDraw(ctx, pA, () => {
      drawRing(ctx, artCx, artCy, 286, 76, C.mint);
      drawDottedRing(ctx, artCx, artCy, 286 + 58, 'rgba(246,242,231,0.28)', 2);
    });
    drawHeroCard(ctx, prepared.card, artCx, artCy + floatY, 596, {
      alpha: pA,
      rotate: 0.055 + 0.04 * (1 - pA),
      scale: 0.93 + 0.07 * pA,
    });
    alphaDraw(ctx, pA, () => {
      ctx.save();
      ctx.translate(artCx - 286 - 10, artCy - 34);
      ctx.rotate(-0.14);
      fillRect(ctx, 0, 0, 54, 21, C.gold);
      ctx.restore();
    });
    return;
  }

  /* Landscape outro */
  const M = 96;
  alphaDraw(ctx, pK, () => {
    ctx.save();
    ctx.translate(0, 14 * (1 - pK));
    drawTracked(ctx, `The wrap · ${statement.period.yearLabel}`, M, 196, { size: 16, tracking: 2.4, color: C.mint });
    ctx.restore();
  });
  const titleSize = fitLinesSize(ctx, lines, W - 2 * M, 166, 64);
  const titleY = 248;
  const lineH = titleSize * 0.95;
  const titleBottom = titleY + 2 * lineH;
  alphaDraw(ctx, pT, () => {
    ctx.save();
    ctx.translate(0, 34 * (1 - pT));
    drawTextSafe(ctx, lines[0], M, titleY, titleSize, C.onDark, 'left');
    drawTextSafe(ctx, lines[1], M, titleY + lineH, titleSize, C.gold, 'left');
    ctx.restore();
  });
  const subY = titleBottom + 28;
  alphaDraw(ctx, pS, () => {
    ctx.save();
    ctx.translate(0, 18 * (1 - pS));
    drawWrapped(ctx, sub, M, subY, 960, {
      size: 29,
      weight: 480,
      family: 'body',
      color: C.onDarkMuted,
      lineHeight: 1.4,
      maxLines: 2,
    });
    ctx.restore();
  });
  alphaDraw(ctx, pP, () => {
    ctx.save();
    ctx.translate(0, 16 * (1 - pP));
    drawPill(ctx, 'Share it with the group chat.', M, subY + 94, C.mint, C.indigo950);
    ctx.restore();
  });
  const artCx = 1500;
  const artCy = 520;
  alphaDraw(ctx, pA, () => {
    drawRing(ctx, artCx, artCy, 272, 74, C.mint);
    drawDottedRing(ctx, artCx, artCy, 272 + 58, 'rgba(246,242,231,0.28)', 2);
  });
  drawHeroCard(ctx, prepared.card, artCx, artCy + floatY, 590, {
    alpha: pA,
    rotate: 0.055 + 0.04 * (1 - pA),
    scale: 0.93 + 0.07 * pA,
  });
}

/* -------------------------------------------------------------------------- */
/* Frame dispatcher                                                           */
/* -------------------------------------------------------------------------- */

function drawFrameAt(
  ctx: Ctx,
  prepared: PreparedVideo,
  statement: Statement,
  analysis: Analysis,
  t: number,
): void {
  const { format, W, H, chapters, chapterMs } = prepared;
  const landscape = format === 'landscape';
  const logicalW = landscape ? 1920 : 1080;
  const logicalH = landscape ? 1080 : 1920;
  const scaleX = W / logicalW;
  const scaleY = H / logicalH;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  fillRect(ctx, 0, 0, W, H, C.indigo950);

  const chapterEnd = INTRO_MS + chapters.length * chapterMs;

  if (t < INTRO_MS) {
    ctx.save();
    ctx.scale(scaleX, scaleY);
    drawIntro(ctx, logicalW, logicalH, format, prepared, statement, t);
    ctx.restore();
    return;
  }

  if (t < chapterEnd) {
    const local = t - INTRO_MS;
    const index = Math.min(chapters.length - 1, Math.floor(local / chapterMs));
    const lt = local - index * chapterMs;
    const chapter = chapters[index];
    const script = prepared.scripts[index];
    const look = SCENE_LOOKS[chapter.id] ?? SCENE_LOOKS.cover;

    if (!landscape) {
      drawPortraitChapterFrame(ctx, W, H, prepared, index, lt);
      return;
    }

    ctx.save();
    ctx.scale(scaleX, scaleY);
    if (lt < TRANSITION_MS) {
      if (index > 0) {
        const prev = chapters[index - 1];
        const prevLook = SCENE_LOOKS[prev.id] ?? SCENE_LOOKS.cover;
        drawLandscapeChapter(
          ctx,
          logicalW,
          logicalH,
          prevLook,
          prev,
          index - 1,
          chapters.length,
          prepared.landscapeCards[index - 1],
          prepared.scripts[index - 1],
          statement.period.shortLabel,
          chapterMs,
          false,
          1,
        );
      }
      const e = easeOutCubic(clamp01(lt / TRANSITION_MS));
      drawLandscapeChapter(
        ctx,
        logicalW,
        logicalH,
        look,
        chapter,
        index,
        chapters.length,
        prepared.landscapeCards[index],
        script,
        statement.period.shortLabel,
        lt,
        true,
        e,
      );
    } else {
      drawLandscapeChapter(
        ctx,
        logicalW,
        logicalH,
        look,
        chapter,
        index,
        chapters.length,
        prepared.landscapeCards[index],
        script,
        statement.period.shortLabel,
        lt,
        false,
        1,
      );
    }
    ctx.restore();
    return;
  }

  const ot = Math.min(OUTRO_MS, t - chapterEnd);
  if (ot < EXIT_TRANSITION_MS && chapters.length > 0) {
    const e = easeOutCubic(clamp01(ot / EXIT_TRANSITION_MS));
    const lastIndex = chapters.length - 1;
    if (!landscape) {
      const scene = prepared.portraitScenes[lastIndex];
      if (scene) drawSceneImage(ctx, W, H, scene, { alpha: 1 - e, ty: -H * 0.025 * e, scale: 1 - 0.015 * e });
    } else {
      ctx.save();
      ctx.scale(scaleX, scaleY);
      const last = chapters[lastIndex];
      drawLandscapeChapter(
        ctx,
        logicalW,
        logicalH,
        SCENE_LOOKS[last.id] ?? SCENE_LOOKS.cover,
        last,
        lastIndex,
        chapters.length,
        prepared.landscapeCards[lastIndex],
        prepared.scripts[lastIndex],
        statement.period.shortLabel,
        chapterMs,
        false,
        1 - e,
      );
      ctx.restore();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  }

  ctx.save();
  ctx.scale(scaleX, scaleY);
  drawOutro(ctx, logicalW, logicalH, format, prepared, statement, analysis, ot);
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* Preparing scenes                                                           */
/* -------------------------------------------------------------------------- */

export function chapterDurationMs(chapterCount: number): number {
  return Math.min(2600, Math.max(1500, Math.floor((TARGET_MS - INTRO_MS - OUTRO_MS) / Math.max(1, chapterCount))));
}

export function recapVideoDurationMs(chapterCount: number): number {
  return INTRO_MS + Math.max(1, chapterCount) * chapterDurationMs(chapterCount) + OUTRO_MS;
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

async function prepareRecapVideo(input: {
  statement: Statement;
  analysis: Analysis;
  options: ShareOptions;
  format: VideoFormatId;
  width: number;
  height: number;
  signal?: AbortSignal;
  onProgress?: (progress: VideoProgress) => void;
}): Promise<PreparedVideo> {
  const { statement, analysis, options, format, width: W, height: H, signal, onProgress } = input;
  await ensureShareFonts();
  const chapters = buildChapters(analysis);
  const scripts = buildScripts(chapters, statement, analysis, options);
  const card = await loadImage(RENDERS.card);
  const portraitScenes: HTMLCanvasElement[] = [];
  const landscapeCards: HTMLCanvasElement[] = [];
  const total = chapters.length;
  const chapterMs = chapterDurationMs(total);
  const totalMs = INTRO_MS + total * chapterMs + OUTRO_MS;

  for (let index = 0; index < total; index += 1) {
    if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
    const chapter = chapters[index];
    onProgress?.({
      phase: 'preparing',
      percent: (index / total) * 78,
      label: `Composing chapter ${index + 1} / ${total}…`,
    });

    if (format === 'portrait') {
      const square = await renderShareCard({
        slide: chapter.id,
        format: 'square',
        statement,
        analysis,
        options,
      });
      const scene = document.createElement('canvas');
      scene.width = W;
      scene.height = H;
      const sctx = scene.getContext('2d');
      if (!sctx) throw new Error('Canvas is not available in this browser.');
      const designScale = W / 1080;
      sctx.scale(designScale, designScale);
      drawPortraitScene(
        sctx,
        1080,
        1920,
        SCENE_LOOKS[chapter.id] ?? SCENE_LOOKS.cover,
        chapter,
        index,
        total,
        square,
        scripts[index],
        statement.period.shortLabel,
      );
      portraitScenes.push(scene);
    } else {
      const full = await renderShareCard({
        slide: chapter.id,
        format: 'story',
        statement,
        analysis,
        options,
      });
      const cardCanvas = document.createElement('canvas');
      cardCanvas.width = 540;
      cardCanvas.height = 960;
      const cctx = cardCanvas.getContext('2d');
      if (!cctx) throw new Error('Canvas is not available in this browser.');
      cctx.imageSmoothingEnabled = true;
      cctx.imageSmoothingQuality = 'high';
      cctx.drawImage(full, 0, 0, cardCanvas.width, cardCanvas.height);
      landscapeCards.push(cardCanvas);
    }
    await yieldToUi();
  }

  return {
    format,
    W,
    H,
    chapters,
    scripts,
    portraitScenes,
    landscapeCards,
    card,
    chapterMs,
    totalMs,
  };
}

/* -------------------------------------------------------------------------- */
/* Poster                                                                     */
/* -------------------------------------------------------------------------- */

/** Draw a representative opening frame into the preview canvas. */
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
  const { width: W, height: H } = VIDEO_FORMATS[format];
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const chapters = buildChapters(analysis).map((chapter, index) => ({ ...chapter, number: index + 1 }));
  const prepared: PreparedVideo = {
    format,
    W,
    H,
    chapters,
    scripts: [],
    portraitScenes: [],
    landscapeCards: [],
    card,
    chapterMs: 2200,
    totalMs: recapVideoDurationMs(chapters.length),
  };
  const landscape = format === 'landscape';
  const logicalW = landscape ? 1920 : 1080;
  const logicalH = landscape ? 1080 : 1920;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  fillRect(ctx, 0, 0, W, H, C.indigo950);
  ctx.scale(W / logicalW, H / logicalH);
  drawIntro(ctx, logicalW, logicalH, format, prepared, statement, Math.min(INTRO_MS - 600, 1700));
}

/* -------------------------------------------------------------------------- */
/* Encoding (WebCodecs via Mediabunny, faster than real time)                  */
/* -------------------------------------------------------------------------- */

async function supportsVideoCodec(codec: string, width: number, height: number, bitrate: number): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false;
  try {
    const result = await VideoEncoder.isConfigSupported({ codec, width, height, bitrate, framerate: FPS });
    return Boolean(result.supported);
  } catch {
    return false;
  }
}

async function supportsAudioCodec(codec: string): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined') return false;
  try {
    const result = await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: AUDIO_BITRATE });
    return Boolean(result.supported);
  } catch {
    return false;
  }
}

async function pickPlan(format: VideoFormatId): Promise<CodecPlan> {
  const { width, height } = VIDEO_FORMATS[format];
  const videoBitrate = format === 'portrait' ? 1_800_000 : 2_200_000;

  if (typeof VideoEncoder !== 'undefined' && typeof AudioEncoder !== 'undefined') {
    /* Modern Chrome/Safari: H.264 MP4 at full 720p, hardware-accelerated where available. */
    let avcSupported = false;
    for (const codec of ['avc1.42001E', 'avc1.42001f', 'avc1.4D401E', 'avc1.64001E']) {
      if (await supportsVideoCodec(codec, width, height, videoBitrate)) {
        avcSupported = true;
        break;
      }
    }
    if (avcSupported && (await supportsAudioCodec('mp4a.40.2'))) {
      return {
        container: 'mp4',
        videoCodec: 'avc',
        audioCodec: 'aac',
        extension: 'mp4',
        mime: 'video/mp4',
        videoBitrate,
        width,
        height,
        fps: FPS,
      };
    }
    /* Software fallback (e.g. Chromium without H.264): smaller frame, 15 fps, VP9/WebM. */
    const fallbackW = Math.round((width * 0.75) / 2) * 2;
    const fallbackH = Math.round((height * 0.75) / 2) * 2;
    const fallbackBitrate = Math.round(videoBitrate * 0.68);
    if (await supportsAudioCodec('opus')) {
      if (await supportsVideoCodec('vp09.00.10.08', fallbackW, fallbackH, fallbackBitrate)) {
        return {
          container: 'webm',
          videoCodec: 'vp9',
          audioCodec: 'opus',
          extension: 'webm',
          mime: 'video/webm',
          videoBitrate: fallbackBitrate,
          width: fallbackW,
          height: fallbackH,
          fps: 15,
        };
      }
      if (await supportsVideoCodec('vp8', fallbackW, fallbackH, fallbackBitrate)) {
        return {
          container: 'webm',
          videoCodec: 'vp8',
          audioCodec: 'opus',
          extension: 'webm',
          mime: 'video/webm',
          videoBitrate: fallbackBitrate,
          width: fallbackW,
          height: fallbackH,
          fps: 15,
        };
      }
    }
  }
  throw new Error('This browser cannot encode video. Use the latest Chrome, Edge or Safari.');
}

function getAudioContextCtor(): typeof AudioContext | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext;
}

function hasMediaRecorderSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined') return false;
  const canvas = document.createElement('canvas');
  if (typeof canvas.captureStream !== 'function') return false;
  return typeof getAudioContextCtor() !== 'undefined';
}

function hasWebCodecsSupport(): boolean {
  return typeof VideoEncoder !== 'undefined' && typeof AudioEncoder !== 'undefined' && typeof OfflineAudioContext !== 'undefined';
}

export function isVideoRecordingSupported(): boolean {
  return hasWebCodecsSupport() || hasMediaRecorderSupport();
}

function pickRecorderMime(): string | null {
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4;codecs=avc1.42001f',
    'video/mp4;codecs=avc1.4D401E',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  for (const candidate of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) return candidate;
    } catch {
      // keep probing
    }
  }
  return null;
}

export function recapVideoFileName(statement: Statement, format: VideoFormatId, options: ShareOptions, extension: 'mp4' | 'webm'): string {
  const period = safeFileSlug(statement.period.yearLabel) || 'statement';
  const suffix = [options.hideAmounts ? 'no-amounts' : null, options.hideNames ? 'no-names' : null].filter(Boolean).join('-');
  return `opay-wrapped-${period}-recap-video-${format}${suffix ? `-${suffix}` : ''}.${extension}`;
}

interface FrameSlot {
  tMs: number;
  durationMs: number;
}

function buildFrameSlots(prepared: PreparedVideo, fps: number): FrameSlot[] {
  const step = 1000 / fps;
  const slots: FrameSlot[] = [];
  const { chapters, chapterMs, totalMs } = prepared;
  const chapterEnd = INTRO_MS + chapters.length * chapterMs;

  for (let t = 0; t < INTRO_MS - 0.001; t += step) {
    slots.push({ tMs: t, durationMs: step });
  }

  for (let index = 0; index < chapters.length; index += 1) {
    const start = INTRO_MS + index * chapterMs;
    for (let lt = 0; lt < TRANSITION_MS - 0.001; lt += step) {
      slots.push({ tMs: start + lt, durationMs: step });
    }
    /* Settled chapter still: one frame held for the rest of the chapter. */
    slots.push({
      tMs: start + TRANSITION_MS,
      durationMs: Math.max(1, chapterMs - TRANSITION_MS),
    });
  }

  for (let t = chapterEnd; t < totalMs - 0.001; t += step) {
    slots.push({ tMs: t, durationMs: step });
  }
  if (slots.length === 0) slots.push({ tMs: 0, durationMs: totalMs });

  for (let index = 0; index < slots.length; index += 1) {
    const nextStart = index + 1 < slots.length ? slots[index + 1].tMs : totalMs;
    slots[index].durationMs = Math.max(1, nextStart - slots[index].tMs);
  }
  return slots;
}

/**
 * Compatibility path for browsers without WebCodecs (e.g. Safari builds or embedded panels).
 * Records the same 29 s timeline (opening, all chapters, closing card) in real time with
 * MediaRecorder + canvas.captureStream and mixes the theme preview through a Web Audio
 * MediaStreamDestination so the exported file still has sound.
 */
async function recordRecapVideoRealtime(input: RecordRecapVideoInput, track: NonNullable<ReturnType<typeof getTrack>>): Promise<RecordedRecapVideo> {
  const { statement, analysis, options, format, canvas, onProgress, signal } = input;
  const mime = pickRecorderMime();
  const AudioCtor = getAudioContextCtor();
  if (!mime || !AudioCtor || typeof MediaRecorder === 'undefined') {
    throw new Error('Video export isn’t supported in this browser. Try the latest Chrome, Edge or Safari.');
  }

  const { width: W, height: H } = VIDEO_FORMATS[format];
  const prepared = await prepareRecapVideo({ statement, analysis, options, format, width: W, height: H, signal, onProgress });
  if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');

  onProgress?.({ phase: 'preparing', percent: 80, label: `Loading “${track.title}”…` });
  const audioBuffer = await prepareThemeAudioBuffer(track, prepared.totalMs);
  if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
  onProgress?.({ phase: 'preparing', percent: 96, label: 'Setting up the recorder…' });

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  drawFrameAt(ctx, prepared, statement, analysis, 0);

  const audioCtx = new AudioCtor();
  const destination = audioCtx.createMediaStreamDestination();
  const musicSource = audioCtx.createBufferSource();
  musicSource.buffer = audioBuffer;
  musicSource.connect(destination);

  const captured = typeof (canvas as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream }).captureStream === 'function'
    ? canvas.captureStream(30)
    : null;
  if (!captured) throw new Error('This browser cannot capture the canvas for video.');

  const stream = new MediaStream([...captured.getVideoTracks(), ...destination.stream.getAudioTracks()]);
  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: format === 'portrait' ? 1_800_000 : 2_200_000,
    audioBitsPerSecond: 128_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  };

  let aborted = false;
  const onAbortSignal = () => {
    aborted = true;
  };
  signal?.addEventListener('abort', onAbortSignal, { once: true });
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('The video recorder stopped unexpectedly. Try again.'));
  });

  let raf = 0;
  const cleanup = () => {
    window.cancelAnimationFrame(raf);
    signal?.removeEventListener('abort', onAbortSignal);
    try {
      musicSource.stop();
    } catch {
      // already stopped
    }
    captured.getTracks().forEach((t) => t.stop());
    destination.stream.getTracks().forEach((t) => t.stop());
    void audioCtx.close().catch(() => undefined);
  };

  try {
    await audioCtx.resume().catch(() => undefined);
    recorder.start(800);
    musicSource.start(0);
    const startedAt = performance.now();
    let lastReport = 0;

    await new Promise<void>((resolve, reject) => {
      const tick = (now: number) => {
        if (aborted || signal?.aborted) {
          window.cancelAnimationFrame(raf);
          reject(new DOMException('Export cancelled', 'AbortError'));
          return;
        }
        const elapsed = Math.min(prepared.totalMs, now - startedAt);
        drawFrameAt(ctx, prepared, statement, analysis, elapsed);
        if (now - lastReport > 220 || elapsed >= prepared.totalMs) {
          lastReport = now;
          onProgress?.({
            phase: 'recording',
            percent: Math.min(100, (elapsed / prepared.totalMs) * 100),
            label:
              elapsed >= prepared.totalMs
                ? 'Finishing the file…'
                : `${Math.max(0, Math.ceil((prepared.totalMs - elapsed) / 1000))}s left — recording in real time`,
          });
        }
        if (elapsed >= prepared.totalMs) {
          drawFrameAt(ctx, prepared, statement, analysis, prepared.totalMs);
          window.setTimeout(() => {
            if (recorder.state !== 'inactive') recorder.stop();
          }, 180);
          return;
        }
        raf = window.requestAnimationFrame(tick);
      };
      raf = window.requestAnimationFrame(tick);
      const abortCheck = () => {
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
      };
      signal?.addEventListener('abort', abortCheck, { once: true });
      stopped.then(resolve, reject);
    });

    if (aborted) throw new DOMException('Export cancelled', 'AbortError');
    const actualMime = recorder.mimeType || mime;
    const baseType = actualMime.split(';')[0];
    const extension: 'mp4' | 'webm' = actualMime.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type: baseType });
    if (blob.size === 0) throw new Error('The video file came back empty. Try again in another browser.');
    cleanup();
    return {
      blob,
      fileName: recapVideoFileName(statement, format, options, extension),
      mimeType: baseType,
      extension,
      durationMs: prepared.totalMs,
      width: W,
      height: H,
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

/**
 * Render and encode the ~29 second recap reel locally. Scenes are composed once,
 * frames are encoded with WebCodecs through Mediabunny (MP4/H.264+AAC where
 * available, otherwise WebM/VP9+Opus) — much faster than real time — and the
 * selected theme track is mixed in. No bytes leave the device.
 */
export async function recordRecapVideo(input: RecordRecapVideoInput): Promise<RecordedRecapVideo> {
  const { statement, analysis, options, format, musicTrackId, canvas, onProgress, signal } = input;
  const track = getTrack(musicTrackId);
  if (!track) throw new Error('Pick a theme track before making your video.');
  if (!isVideoRecordingSupported()) {
    throw new Error('Video export isn’t supported in this browser. Try the latest Chrome, Edge or Safari.');
  }

  let plan: CodecPlan | null = null;
  if (hasWebCodecsSupport()) {
    try {
      plan = await pickPlan(format);
    } catch {
      plan = null;
    }
  }
  if (!plan) return recordRecapVideoRealtime(input, track);
  if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');

  const prepared = await prepareRecapVideo({
    statement,
    analysis,
    options,
    format,
    width: plan.width,
    height: plan.height,
    signal,
    onProgress,
  });
  if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');

  onProgress?.({ phase: 'preparing', percent: 80, label: `Loading “${track.title}”…` });
  const audioBuffer = await prepareThemeAudioBuffer(track, prepared.totalMs);
  if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');

  onProgress?.({ phase: 'preparing', percent: 96, label: 'Setting up the encoder…' });

  const { W, H } = prepared;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');

  const target = new BufferTarget();
  const output = new Output({
    format:
      plan.container === 'mp4'
        ? new Mp4OutputFormat({ fastStart: 'in-memory' })
        : new WebMOutputFormat(),
    target,
  });
  const videoSource = new CanvasSource(canvas, {
    codec: plan.videoCodec,
    quality: new Quality({ bitrate: plan.videoBitrate }),
    keyFrameInterval: 2,
    latencyMode: 'quality',
  });
  output.addVideoTrack(videoSource);
  const audioSource = new AudioBufferSource({
    codec: plan.audioCodec,
    quality: new Quality({ bitrate: AUDIO_BITRATE }),
  });
  output.addAudioTrack(audioSource, { name: `${track.title} — ${track.artist}` });
  output.setMetadataTags({
    title: `OPay Wrapped by Selim Abdulsalam — ${statement.period.label}`,
    artist: 'OPay Wrapped by Selim Abdulsalam',
    comment: `Theme: ${track.title} — ${track.artist}`,
  });

  /* Variable-duration timeline: dense frames through animated intros, slide-ins and
     the outro; each settled chapter hold is one long-duration still frame. */
  const slots = buildFrameSlots(prepared, plan.fps);
  const totalFrames = slots.length;
  let cancelled = false;
  const onAbort = () => {
    cancelled = true;
  };
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    await output.start();
    onProgress?.({ phase: 'recording', percent: 0, label: 'Encoding your recap…' });

    await audioSource.add(audioBuffer);

    for (let frame = 0; frame < totalFrames; frame += 1) {
      if (cancelled || signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
      const slot = slots[frame];
      drawFrameAt(ctx, prepared, statement, analysis, slot.tMs);
      await videoSource.add(slot.tMs / 1000, slot.durationMs / 1000);
      if (frame % 3 === 0 || frame === totalFrames - 1) {
        const percent = ((frame + 1) / totalFrames) * 100;
        onProgress?.({
          phase: 'recording',
          percent,
          label: `Encoding frame ${frame + 1} / ${totalFrames}…`,
        });
        if (frame % 10 === 0) await yieldToUi();
      }
    }

    if (cancelled || signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
    onProgress?.({ phase: 'recording', percent: 100, label: 'Finishing the file…' });
    videoSource.close();
    audioSource.close();
    await output.finalize();

    const buffer = target.buffer;
    if (!buffer || buffer.byteLength === 0) {
      throw new Error('The video came back empty. Try again in another browser.');
    }
    const blob = new Blob([buffer], { type: plan.mime });
    return {
      blob,
      fileName: recapVideoFileName(statement, format, options, plan.extension),
      mimeType: plan.mime,
      extension: plan.extension,
      durationMs: prepared.totalMs,
      width: W,
      height: H,
    };
  } catch (error) {
    try {
      await output.cancel();
    } catch {
      // already finalized or cancelled
    }
    throw error;
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
}
