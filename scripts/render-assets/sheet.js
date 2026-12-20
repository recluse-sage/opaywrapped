// Contact sheet compositor (runs in the browser): every object shown over a split
// warm-paper / deep-indigo field so alpha edges can be judged on both backgrounds.
import { createCanvas, drawText, drawTracked } from './textures.js';
import { COLORS, FONT } from './palette.js';

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image failed to load'));
    img.src = src;
  });
}

export async function buildContactSheet({ items, detail = null }) {
  const imgs = await Promise.all(items.map((it) => loadImage(it.webp)));
  const detailImg = detail ? await loadImage(detail.webp) : null;

  const W = 1800;
  const pad = 36;
  const gap = 24;
  const cols = 3;
  const cellW = (W - pad * 2 - gap * (cols - 1)) / cols; // 560
  const cellH = cellW;
  const capH = 44;
  const headerH = 104;
  const rowGap = 20;
  const totalCells = items.length + (detailImg ? 1 : 0);
  const rows = Math.ceil(totalCells / cols);
  const H = headerH + rows * (cellH + capH) + (rows - 1) * rowGap + pad;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');

  // sheet paper
  ctx.fillStyle = '#ECE8DB';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = COLORS.indigo;
  ctx.fillRect(0, 0, W, 8);

  // header
  drawText(ctx, 'OPAY WRAPPED', pad, 62, { size: 38, weight: 800, family: FONT.display, fill: COLORS.indigo, tracking: -0.8 });
  ctx.font = `800 38px ${FONT.display}`;
  const w1 = ctx.measureText('OPAY WRAPPED ').width;
  drawText(ctx, '3D still-life renders', pad + w1 + 6, 62, { size: 34, weight: 500, family: FONT.display, fill: COLORS.indigo, alpha: 0.62, tracking: -0.4 });
  drawTracked(ctx, '1400 \u00D7 1400 WEBP  +  720 \u00D7 720 SMALL  \u00B7  TRANSPARENT ALPHA  \u00B7  SPLIT FIELD: PAPER / INDIGO', W - pad, 60, {
    size: 14,
    weight: 500,
    tracking: 1.6,
    align: 'right',
    fill: COLORS.indigo,
    alpha: 0.72,
  });

  const drawCell = (img, x, y, crop) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cellW, cellH);
    ctx.clip();
    // warm paper ground
    ctx.fillStyle = '#F5F1E6';
    ctx.fillRect(x, y, cellW, cellH);
    // deep indigo diagonal wedge on the right
    ctx.fillStyle = '#110833';
    ctx.beginPath();
    ctx.moveTo(x + cellW * 0.58, y);
    ctx.lineTo(x + cellW, y);
    ctx.lineTo(x + cellW, y + cellH);
    ctx.lineTo(x + cellW * 0.24, y + cellH);
    ctx.closePath();
    ctx.fill();
    // mint hairline on the seam
    ctx.strokeStyle = '#1DCF9F';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + cellW * 0.58, y);
    ctx.lineTo(x + cellW * 0.24, y + cellH);
    ctx.stroke();
    if (crop) ctx.drawImage(img, crop[0], crop[1], crop[2], crop[3], x, y, cellW, cellH);
    else ctx.drawImage(img, x, y, cellW, cellH);
    ctx.restore();
  };

  const caption = (x, y, idx, title, meta) => {
    drawTracked(ctx, `${idx}  ${title}`, x + 2, y + 24, { size: 14, weight: 500, tracking: 1.3, fill: COLORS.indigo });
    drawTracked(ctx, meta, x + cellW - 2, y + 24, { size: 12, weight: 400, tracking: 0.5, align: 'right', fill: COLORS.indigo, alpha: 0.68 });
  };

  items.forEach((it, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (cellW + gap);
    const y = headerH + row * (cellH + capH + rowGap);
    drawCell(imgs[i], x, y, null);
    const s = it.stats || {};
    const m = s.marginsFaint || {};
    const meta = s.coverage != null ? `cov ${(s.coverage * 100).toFixed(0)}%  L${Math.round((m.left || 0) * 100)} R${Math.round((m.right || 0) * 100)} T${Math.round((m.top || 0) * 100)} B${Math.round((m.bottom || 0) * 100)}` : '';
    caption(x, y + cellH, String(i + 1).padStart(2, '0'), it.short || it.title || it.id, meta);
  });

  if (detailImg) {
    const i = items.length;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (cellW + gap);
    const y = headerH + row * (cellH + capH + rowGap);
    drawCell(detailImg, x, y, detail.crop || null);
    caption(x, y + cellH, String(i + 1).padStart(2, '0'), detail.title || 'detail crop', detail.meta || '');
  }

  // footer line
  drawTracked(ctx, 'RENDERED WITH THREE.JS \u00B7 HEADLESS AGENT CHROMIUM \u00B7 npm run render:3d', pad, H - 14, { size: 12, weight: 400, tracking: 1.5, fill: COLORS.indigo, alpha: 0.55 });

  return c.toDataURL('image/png');
}
