// Canvas 2D helpers used to paint print textures for the 3D still-life objects.
import * as THREE from 'three';
import { COLORS, FONT, LOGO_PATHS, LOGO_BOX } from './palette.js';

/* ------------------------------------------------------------------ */
/* basics                                                              */
/* ------------------------------------------------------------------ */

export function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rgba(hex, alpha = 1) {
  const c = hex.replace('#', '');
  const n = parseInt(c.length === 3 ? c.split('').map((ch) => ch + ch).join('') : c, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

export function toTexture(canvas, { srgb = true, flipY = true, anisotropy = 16, wrap = false } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.flipY = flipY;
  tex.anisotropy = anisotropy;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

/* ------------------------------------------------------------------ */
/* grain + paper                                                       */
/* ------------------------------------------------------------------ */

/** Soft-light/overlay luminance noise baked from a seeded PRNG. */
export function addGrain(ctx, w, h, { seed = 7, strength = 14, tile = 256, alpha = 0.6, comp = 'overlay', x = 0, y = 0, rw = w, rh = h } = {}) {
  const t = createCanvas(tile, tile);
  const tc = t.getContext('2d');
  const img = tc.createImageData(tile, tile);
  const rnd = mulberry32(seed);
  for (let i = 0; i < tile * tile; i++) {
    const n = (rnd() + rnd() + rnd() - 1.5) / 1.5; // ~[-1, 1], bell-ish
    const v = Math.max(0, Math.min(255, 128 + n * strength * 2));
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  tc.putImageData(img, 0, 0);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = comp;
  ctx.fillStyle = ctx.createPattern(t, 'repeat');
  ctx.fillRect(x, y, rw, rh);
  ctx.restore();
}

/** Paper fibres: short hair-like strands, slightly lighter and darker. */
export function addFibers(ctx, w, h, { seed = 11, count = 220, len = 46, alpha = 0.07 } = {}) {
  const rnd = mulberry32(seed);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const l = len * (0.35 + rnd() * 0.9);
    const a = (rnd() - 0.5) * 0.9 + (rnd() < 0.7 ? 0 : Math.PI / 2);
    const light = rnd() > 0.45;
    ctx.strokeStyle = light ? `rgba(255,255,255,${alpha * (0.5 + rnd())})` : `rgba(60,42,20,${alpha * 0.55 * (0.5 + rnd())})`;
    ctx.lineWidth = 0.8 + rnd() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(
      x + Math.cos(a) * l * 0.35 + (rnd() - 0.5) * 6,
      y + Math.sin(a) * l * 0.35 + (rnd() - 0.5) * 6,
      x + Math.cos(a) * l * 0.7 + (rnd() - 0.5) * 8,
      y + Math.sin(a) * l * 0.7 + (rnd() - 0.5) * 8,
      x + Math.cos(a) * l,
      y + Math.sin(a) * l
    );
    ctx.stroke();
  }
  ctx.restore();
}

export function addPaperTexture(ctx, w, h, opts = {}) {
  const { seed = 5, grain = 9, grainAlpha = 0.55, fibers = 200, fiberAlpha = 0.055 } = opts;
  addGrain(ctx, w, h, { seed, strength: grain, alpha: grainAlpha, tile: 320 });
  if (fibers) addFibers(ctx, w, h, { seed: seed + 3, count: fibers, alpha: fiberAlpha });
}

/* ------------------------------------------------------------------ */
/* text                                                                */
/* ------------------------------------------------------------------ */

export function fontString({ weight = 500, size = 32, family = FONT.mono, style = '' } = {}) {
  return `${style ? style + ' ' : ''}${weight} ${size}px ${family}`;
}

/**
 * Draw a single line of text. `tracking` is extra letter spacing in px (can be negative).
 * Returns the measured advance width (including tracking where supported).
 */
export function drawText(ctx, text, x, y, { size = 32, weight = 500, family = FONT.mono, fill = COLORS.indigo, align = 'left', baseline = 'alphabetic', tracking = 0, alpha = 1, style = '' } = {}) {
  ctx.save();
  ctx.font = fontString({ weight, size, family, style });
  ctx.letterSpacing = `${tracking}px`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  const width = ctx.measureText(text).width;
  ctx.restore();
  return width;
}

/** Per-character tracking (predictable for mono labels, ignores kerning). */
export function drawTracked(ctx, text, x, y, { size = 30, weight = 500, family = FONT.mono, fill = COLORS.indigo, align = 'left', tracking = 4, alpha = 1 } = {}) {
  ctx.save();
  ctx.font = fontString({ weight, size, family });
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = fill;
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cx, y);
    cx += widths[i] + tracking;
  }
  ctx.restore();
  return total;
}

export function measureTracked(ctx, text, { size = 30, weight = 500, family = FONT.mono, tracking = 4 } = {}) {
  ctx.save();
  ctx.font = fontString({ weight, size, family });
  const chars = Array.from(text);
  const total = chars.reduce((a, ch) => a + ctx.measureText(ch).width, 0) + tracking * Math.max(0, chars.length - 1);
  ctx.restore();
  return total;
}

/** Letterpress / embossed text: a light edge above-left, a dark edge below-right, ink on top. */
export function drawEmbossText(ctx, text, x, y, opts = {}, { dx = 2, dy = 3, highlight = 'rgba(255,255,255,0.42)', shade = 'rgba(6,52,40,0.34)', tracked = false } = {}) {
  const fn = tracked ? drawTracked : drawText;
  fn(ctx, text, x - dx, y - dy, { ...opts, fill: highlight, alpha: 1 });
  fn(ctx, text, x + dx, y + dy, { ...opts, fill: shade, alpha: 1 });
  return fn(ctx, text, x, y, opts);
}

export function dashedRule(ctx, x1, x2, y, { dash = 16, gap = 11, width = 4, color = COLORS.indigo, alpha = 0.9 } = {}) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha *= alpha;
  ctx.lineWidth = width;
  ctx.lineCap = 'butt';
  ctx.setLineDash([dash, gap]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

export function dottedLeader(ctx, x1, x2, y, { gap = 12, r = 1.9, color = COLORS.indigo, alpha = 0.55 } = {}) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha *= alpha;
  for (let x = x1; x <= x2; x += gap) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* OPay marks                                                          */
/* ------------------------------------------------------------------ */

const pathCache = {};
function p2d(d) {
  if (!pathCache[d]) pathCache[d] = new Path2D(d);
  return pathCache[d];
}

/**
 * Draw the official OPay logo (loop + bar + "Pay" wordmark) with its top-left at (x, y).
 * `scale` is canvas pixels per SVG unit (logo is 85 x 40 units).
 */
export function drawLogo(ctx, x, y, scale, { pay = COLORS.indigo, loop = COLORS.mint, bar = COLORS.indigo, parts = 'all', alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (parts !== 'mark') {
    ctx.fillStyle = pay;
    ctx.fill(p2d(LOGO_PATHS.letterPy));
    ctx.fill(p2d(LOGO_PATHS.letterA));
  }
  if (parts !== 'word') {
    ctx.fillStyle = loop;
    ctx.fill(p2d(LOGO_PATHS.loop));
    ctx.fillStyle = bar;
    ctx.fill(p2d(LOGO_PATHS.bar));
  }
  ctx.restore();
}

/**
 * Draw the loop mark (mint loop + indigo bar, official paths) centred on (cx, cy).
 * `size` is the overall height in pixels of the loop artwork.
 */
export function drawLoopMark(ctx, cx, cy, size, { loop = COLORS.mint, bar = COLORS.indigo, rotate = 0, alpha = 1, onlyLoop = false } = {}) {
  const s = size / 23.74;
  const ccx = (LOGO_BOX.loop.x0 + LOGO_BOX.loop.x1) / 2;
  const ccy = (LOGO_BOX.loop.y0 + LOGO_BOX.loop.y1) / 2;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy);
  ctx.rotate(rotate);
  ctx.scale(s, s);
  ctx.translate(-ccx, -ccy);
  ctx.fillStyle = loop;
  ctx.fill(p2d(LOGO_PATHS.loop));
  if (!onlyLoop) {
    ctx.fillStyle = bar;
    ctx.fill(p2d(LOGO_PATHS.bar));
  }
  ctx.restore();
}

/** Small circular "26" / edition monogram used as a printed stamp. */
export function drawMonogram(ctx, cx, cy, r, { color = COLORS.indigo, bg = null, label = '26', ring = true } = {}) {
  ctx.save();
  if (bg) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (ring) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, r * 0.035);
    ctx.beginPath();
    ctx.arc(cx, cy, r - ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawText(ctx, label, cx, cy + r * 0.17, { size: r * 0.78, weight: 800, family: FONT.display, fill: color, align: 'center', tracking: -r * 0.03 });
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* height -> normal                                                    */
/* ------------------------------------------------------------------ */

/**
 * Convert a grayscale height canvas (white = raised) into a tangent-space normal map canvas.
 * Assumes the resulting texture is used with flipY = true (three.js default).
 */
export function heightToNormalCanvas(heightCanvas, { strength = 4, blur = 0 } = {}) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  let src = heightCanvas;
  if (blur > 0) {
    const b = createCanvas(w, h);
    const bc = b.getContext('2d');
    bc.filter = `blur(${blur}px)`;
    bc.drawImage(heightCanvas, 0, 0);
    src = b;
  }
  const d = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const out = createCanvas(w, h);
  const oc = out.getContext('2d');
  const img = oc.createImageData(w, h);
  const at = (x, y) => d[((Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4)] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hl = at(x - 1, y);
      const hr = at(x + 1, y);
      const hu = at(x, y - 1);
      const hd = at(x, y + 1);
      const dx = (hr - hl) * 0.5 * strength * 2.2;
      const dy = (hd - hu) * 0.5 * strength * 2.2;
      let nx = -dx;
      let ny = dy; // flipY: canvas "down" is -V
      let nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * w + x) * 4;
      img.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  oc.putImageData(img, 0, 0);
  return out;
}

/* ------------------------------------------------------------------ */
/* shared soft blob (contact shadow)                                   */
/* ------------------------------------------------------------------ */

let blobCanvasCache = null;
export function blobCanvas() {
  if (blobCanvasCache) return blobCanvasCache;
  const size = 256;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  // deep indigo-black, smoothly fading to fully transparent
  g.addColorStop(0.0, 'rgba(10,6,32,0.92)');
  g.addColorStop(0.28, 'rgba(10,6,32,0.66)');
  g.addColorStop(0.55, 'rgba(11,6,36,0.30)');
  g.addColorStop(0.8, 'rgba(12,7,40,0.08)');
  g.addColorStop(1.0, 'rgba(12,7,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  blobCanvasCache = c;
  return c;
}

export function blobTexture() {
  if (!blobTexture._t) {
    blobTexture._t = toTexture(blobCanvas(), { srgb: true });
  }
  return blobTexture._t;
}

/** Soft elliptical contact shadow decal mesh lying on a plane (y up). */
export function makeBlob(w, d, { opacity = 0.6, rotY = 0, x = 0, y = 0.004, z = 0 } = {}) {
  const geo = new THREE.PlaneGeometry(w, d);
  const mat = new THREE.MeshBasicMaterial({
    map: blobTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = rotY;
  mesh.position.set(x, y, z);
  mesh.renderOrder = 1;
  return mesh;
}
