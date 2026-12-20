// 02 — Long curled paper receipt with an elegant S-curl (parametric ribbon with thickness).
import * as THREE from 'three';
import { COLORS, FONT } from './palette.js';
import {
  createCanvas,
  toTexture,
  roundRect,
  addPaperTexture,
  drawText,
  drawTracked,
  drawLoopMark,
  dashedRule,
  dottedLeader,
  mulberry32,
  makeBlob,
} from './textures.js';

export const RECEIPT_TEX = { w: 1024, h: 3584 };
const TXT_W = RECEIPT_TEX.w;
const TXT_H = RECEIPT_TEX.h;
const PAD = 78;

/* ------------------------------------------------------------------ */
/* print                                                               */
/* ------------------------------------------------------------------ */

function drawNairaRow(ctx, x, baseline, size) {
  // "₦ — — —": naira sign then three long dashes, set tight
  ctx.save();
  ctx.fillStyle = COLORS.indigo;
  ctx.font = `800 ${size}px ${FONT.display}`;
  ctx.letterSpacing = '-4px';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  let cx = x;
  ctx.fillText('\u20A6', cx, baseline);
  cx += ctx.measureText('\u20A6').width + size * 0.12;
  for (let i = 0; i < 3; i++) {
    ctx.fillText('\u2014', cx, baseline);
    cx += ctx.measureText('\u2014').width + size * 0.05;
  }
  ctx.restore();
  return cx;
}

export function makeReceiptFront() {
  const W = TXT_W;
  const H = TXT_H;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');

  // warm paper stock
  ctx.fillStyle = '#F9F3E4';
  ctx.fillRect(0, 0, W, H);
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, 'rgba(255,250,236,0.55)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(205,186,146,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // faint tone-on-tone loop watermark behind the hero block
  ctx.save();
  ctx.translate(W * 0.50, 520);
  ctx.rotate(-0.06);
  drawLoopMark(ctx, 10, 12, 880, { loop: 'rgba(29,207,159,0.09)', bar: 'rgba(33,15,96,0.05)' });
  drawLoopMark(ctx, 0, 0, 880, { loop: 'rgba(255,255,255,0.35)', bar: 'rgba(255,255,255,0.2)' });
  ctx.restore();

  const INK = COLORS.indigo;

  // 1 — header
  drawLoopMark(ctx, PAD + 36, 154, 78, { loop: COLORS.mint, bar: INK });
  drawText(ctx, 'OPAY WRAPPED', 174, 170, { size: 74, weight: 800, family: FONT.display, fill: INK, tracking: -1.4 });
  drawTracked(ctx, 'ISSUE 026', W - PAD, 134, { size: 27, weight: 500, tracking: 4.2, align: 'right', fill: INK, alpha: 0.9 });
  drawTracked(ctx, 'DEC 2026', W - PAD, 172, { size: 27, weight: 500, tracking: 4.2, align: 'right', fill: INK, alpha: 0.9 });

  // 2 — dashed rule
  dashedRule(ctx, PAD, W - PAD, 240, { dash: 18, gap: 12, width: 5, alpha: 0.9 });

  // 3 — giant "2◯26" lockup (loop mark as the zero)
  {
    const size = 322;
    ctx.save();
    ctx.font = `800 ${size}px ${FONT.display}`;
    ctx.letterSpacing = '-9px';
    const w2 = ctx.measureText('2').width;
    const w6 = ctx.measureText('6').width;
    const loopSize = 268;
    const loopW = (loopSize * 22.1) / 23.74;
    const gap = 18;
    const total = w2 + gap + loopW + gap + w6 * 2 - 8;
    let x = (W - total) / 2 + 6;
    const baseline = 636;
    ctx.fillStyle = INK;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillText('2', x, baseline);
    x += w2 + gap;
    // cap height of Bricolage at 322px is ~232px; loop centred on the digits
    drawLoopMark(ctx, x + loopW / 2, baseline - 118, loopSize, { loop: COLORS.mint, bar: INK });
    x += loopW + gap + 8;
    ctx.font = `800 ${size}px ${FONT.display}`;
    ctx.letterSpacing = '-9px';
    ctx.fillStyle = INK;
    ctx.fillText('26', x, baseline);
    ctx.restore();
  }

  // 4 — mint strip: THE MAIN CHARACTER
  ctx.save();
  roundRect(ctx, PAD, 704, W - PAD * 2, 122, 6);
  ctx.fillStyle = COLORS.mint;
  ctx.fill();
  ctx.restore();
  drawText(ctx, 'THE MAIN CHARACTER', W / 2, 790, { size: 66, weight: 800, family: FONT.display, fill: INK, align: 'center', tracking: 0.6 });

  // 5 — dashed rule
  dashedRule(ctx, PAD, W - PAD, 884, { dash: 18, gap: 12, width: 5, alpha: 0.9 });

  // 6 — biggest transaction
  drawTracked(ctx, 'BIGGEST TRANSACTION', PAD, 948, { size: 38, weight: 500, tracking: 9, fill: INK });
  drawTracked(ctx, 'SECTION 01', W - PAD, 948, { size: 26, weight: 400, tracking: 4, align: 'right', fill: INK, alpha: 0.6 });
  drawNairaRow(ctx, PAD - 6, 1112, 164);
  drawText(ctx, 'Your loudest line of the year lives inside.', PAD, 1182, { size: 42, weight: 500, family: FONT.body, fill: INK, alpha: 0.88, tracking: -0.2 });

  // 7 — dashed rule
  dashedRule(ctx, PAD, W - PAD, 1240, { dash: 18, gap: 12, width: 5, alpha: 0.9 });

  // 8 — mono data rows
  const rows = [
    ['ISSUED', '31 DEC 2026'],
    ['CURRENCY', 'NGN \u00B7 NAIRA'],
    ['STATEMENT', 'STAYED ON DEVICE'],
    ['EDITION', 'WRAPPED 2026'],
    ['VIBE', 'MAIN CHARACTER'],
    ['CHAPTERS', 'ALL OF THEM'],
    ['SERIAL', '0026-2026-0001'],
  ];
  let ry = 1316;
  for (const [label, value] of rows) {
    const wl = drawTracked(ctx, label, PAD, ry, { size: 34, weight: 500, tracking: 4.5, fill: INK });
    ctx.save();
    ctx.font = `400 34px ${FONT.mono}`;
    const wv = ctx.measureText(value).width + 2 * value.length;
    ctx.restore();
    drawTracked(ctx, value, W - PAD, ry, { size: 34, weight: 400, tracking: 2, align: 'right', fill: INK, alpha: 0.95 });
    dottedLeader(ctx, PAD + wl + 22, W - PAD - wv - 22, ry - 11, { gap: 13, r: 2.1, alpha: 0.5 });
    ry += 64;
  }

  // 9 — dashed rule
  dashedRule(ctx, PAD, W - PAD, 1788, { dash: 18, gap: 12, width: 5, alpha: 0.9 });

  // 10 — editorial couplet + mint stamp
  drawText(ctx, 'SPEND WELL.', PAD - 4, 1938, { size: 98, weight: 800, family: FONT.display, fill: INK, tracking: -2.4 });
  drawText(ctx, 'LIVE LOUD.', PAD - 4, 2040, { size: 98, weight: 800, family: FONT.display, fill: INK, tracking: -2.4 });

  ctx.save();
  ctx.translate(826, 1992);
  ctx.rotate(-0.095);
  ctx.strokeStyle = COLORS.mintDeep;
  ctx.lineWidth = 5;
  roundRect(ctx, -122, -55, 244, 110, 10);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  roundRect(ctx, -112, -45, 224, 90, 5);
  ctx.stroke();
  drawTracked(ctx, 'MAIN CHARACTER', 0, -7, { size: 23, weight: 500, tracking: 1.7, align: 'center', fill: COLORS.mintDeep });
  drawTracked(ctx, 'CERTIFIED \u00B7 2026', 0, 27, { size: 23, weight: 500, tracking: 1.7, align: 'center', fill: COLORS.mintDeep });
  ctx.restore();

  // 11 — heavy double rule
  ctx.fillStyle = INK;
  ctx.fillRect(PAD, 2124, W - PAD * 2, 9);
  ctx.fillRect(PAD, 2142, W - PAD * 2, 3.5);

  // 12 — barcode (indigo bars, not a QR)
  {
    const rnd = mulberry32(2026);
    let x = 112;
    const y0 = 2204;
    const maxH = 250;
    ctx.fillStyle = INK;
    while (x < W - 116) {
      const bw = 3 + Math.floor(rnd() * 5) * 3.2; // 3..15.8 px
      const gap = 3 + Math.floor(rnd() * 4) * 2.6;
      const guard = rnd() < 0.14;
      if (x + bw > W - 112) break;
      ctx.fillRect(x, y0, bw, guard ? maxH + 26 : maxH);
      x += bw + gap;
    }
    drawTracked(ctx, '0026 2026 0001 31', W / 2, 2546, { size: 30, weight: 500, tracking: 9, align: 'center', fill: INK, alpha: 0.92 });
  }

  // 13 — dashed rule
  dashedRule(ctx, PAD, W - PAD, 2604, { dash: 18, gap: 12, width: 5, alpha: 0.9 });

  // 14 — closing couplet
  drawText(ctx, 'KEEP THIS SLIP.', PAD - 4, 2742, { size: 100, weight: 800, family: FONT.display, fill: INK, tracking: -2.6 });
  drawText(ctx, "IT'S ALL YOURS.", PAD - 4, 2846, { size: 100, weight: 800, family: FONT.display, fill: INK, tracking: -2.6 });

  // 15 — dashed rule
  dashedRule(ctx, PAD, W - PAD, 2908, { dash: 18, gap: 12, width: 5, alpha: 0.9 });

  // 16 — footer lockup
  drawLoopMark(ctx, W / 2, 3006, 104, { loop: COLORS.mint, bar: INK });
  drawTracked(ctx, 'OPAY WRAPPED \u00B7 2026', W / 2, 3124, { size: 32, weight: 500, tracking: 7.5, align: 'center', fill: INK });
  drawText(ctx, 'Made for your year in money.', W / 2, 3196, { size: 40, weight: 500, family: FONT.body, fill: INK, align: 'center', alpha: 0.86 });
  drawText(ctx, 'Every naira told on you. In a good way.', W / 2, 3290, { size: 38, weight: 500, family: FONT.body, fill: INK, align: 'center', alpha: 0.72 });
  drawTracked(ctx, '\u2014 END OF RECEIPT \u2014', W / 2, 3384, { size: 25, weight: 400, tracking: 7, align: 'center', fill: INK, alpha: 0.58 });

  // 17 — paper grain + fibres on top of the ink
  addPaperTexture(ctx, W, H, { seed: 41, grain: 8, grainAlpha: 0.5, fibers: 520, fiberAlpha: 0.045 });
  return c;
}

export function makeReceiptBack() {
  const W = TXT_W;
  const H = TXT_H;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#F0E8D5';
  ctx.fillRect(0, 0, W, H);
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, 'rgba(255,250,236,0.4)');
  grad.addColorStop(1, 'rgba(190,170,128,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // thermal-paper roll streaks
  for (let i = 0; i < 160; i++) {
    const y = (i / 160) * H + (i % 3);
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(120,100,70,0.035)';
    ctx.fillRect(0, y, W, 2 + (i % 4));
  }
  // faint show-through of the mint strip + loop mark
  ctx.save();
  ctx.fillStyle = 'rgba(29,207,159,0.10)';
  ctx.fillRect(PAD, 704, W - PAD * 2, 122);
  ctx.restore();
  ctx.save();
  ctx.translate(W / 2, 520);
  drawLoopMark(ctx, 0, 0, 860, { loop: 'rgba(29,207,159,0.07)', bar: 'rgba(33,15,96,0.04)' });
  ctx.restore();
  addPaperTexture(ctx, W, H, { seed: 77, grain: 9, grainAlpha: 0.55, fibers: 560, fiberAlpha: 0.05 });
  return c;
}

/* ------------------------------------------------------------------ */
/* S-curl ribbon geometry                                              */
/* ------------------------------------------------------------------ */

/**
 * Parametric paper ribbon: a centreline curve C(u) framed by (R, N) with an optional
 * twist, a gentle cross-width curl and a pinked bottom edge. Closed solid with
 * thickness: separate front, back and edge surfaces in 3 material groups.
 */
export function buildRibbonGeometry({
  length = 5.45,
  width = 1.56,
  thickness = 0.02,
  cols = 84,
  rows = 110,
  teeth = 14,
  toothDepth = 0.052,
  samples = 480,
} = {}) {
  // tangent angle in the YZ plane (theta > 0 curls the paper toward the camera)
  const theta = (u) => 0.86 * Math.sin(2 * Math.PI * u + 0.36) + 0.25;
  const lateral = (u) => 0.3 * (u - 0.5) + 0.13 * Math.sin(2 * Math.PI * u + 0.4);
  const twist = (u) => 0.3 * Math.sin(2 * Math.PI * u + 2.4) + 0.08;
  const cup = (u) => 0.045 + 0.06 * (0.5 + 0.5 * Math.sin(2 * Math.PI * u + 0.4));

  // integrate the centreline
  const cl = [];
  {
    let y = 0;
    let z = 0;
    const ds = length / samples;
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      cl.push(new THREE.Vector3(lateral(u), y, z));
      const um = u + 0.5 / samples;
      const th = theta(um);
      y -= Math.cos(th) * ds;
      z += Math.sin(th) * ds;
    }
  }
  const frames = [];
  {
    const Rg = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i <= samples; i++) {
      const a = cl[Math.max(0, i - 1)];
      const b = cl[Math.min(samples, i + 1)];
      const T = b.clone().sub(a).normalize();
      const N0 = new THREE.Vector3().crossVectors(T, Rg).normalize();
      const R0 = new THREE.Vector3().crossVectors(N0, T).normalize();
      const tau = twist(i / samples);
      const c = Math.cos(tau);
      const s = Math.sin(tau);
      const R = R0.clone().multiplyScalar(c).addScaledVector(N0, s);
      const N = N0.clone().multiplyScalar(c).addScaledVector(R0, -s);
      frames.push({ T, R, N });
    }
  }

  const sampleAt = (u) => {
    const f = Math.min(1, Math.max(0, u)) * samples;
    const i = Math.min(samples - 1, Math.floor(f));
    const t = f - i;
    const C = cl[i].clone().lerp(cl[i + 1], t);
    const R = frames[i].R.clone().lerp(frames[i + 1].R, t).normalize();
    const N = frames[i].N.clone().lerp(frames[i + 1].N, t).normalize();
    return { C, R, N };
  };

  const triWave = (v) => 1 - Math.abs(((v * teeth) % 1) * 2 - 1); // peaks at tooth centres
  const uEnd = (v) => 1 - (toothDepth * triWave(v)) / length;

  const surf = (u, v, side) => {
    const { C, R, N } = sampleAt(u);
    const c = 2 * v - 1;
    const p = C.clone()
      .addScaledVector(R, c * width * 0.5)
      .addScaledVector(N, -cup(u) * width * 0.5 * c * c + side * thickness * 0.5);
    return p;
  };

  const positions = [];
  const uvs = [];
  const indices = [];
  const pushGrid = (side, flip, uvFn) => {
    const base = positions.length / 3;
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= cols; j++) {
        const v = j / cols;
        const u = (i / rows) * uEnd(v);
        const p = surf(u, v, side);
        positions.push(p.x, p.y, p.z);
        const [tu, tv] = uvFn(u, v);
        uvs.push(tu, tv);
      }
    }
    const idx = (i, j) => base + i * (cols + 1) + j;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const a = idx(i, j), b = idx(i + 1, j), c2 = idx(i, j + 1), d = idx(i + 1, j + 1);
        if (!flip) indices.push(a, b, c2, b, d, c2);
        else indices.push(a, c2, b, b, c2, d);
      }
    }
  };

  // front (printed side) and back
  pushGrid(+1, false, (u, v) => [v, 1 - u]);
  const frontCount = indices.length;
  pushGrid(-1, true, (u, v) => [1 - v, 1 - u]);
  const backEnd = indices.length;
  const edgeStart = backEnd;

  // helper to add a quad strip between a list of (frontPos, backPos) pairs
  const uvScale = 0.1;
  const addStrip = (pairs) => {
    const base = positions.length / 3;
    for (let k = 0; k < pairs.length; k++) {
      const [pf, pb, uv] = pairs[k];
      positions.push(pf.x, pf.y, pf.z, pb.x, pb.y, pb.z);
      uvs.push(uv, 0, uv, 1);
    }
    for (let k = 0; k < pairs.length - 1; k++) {
      const a = base + k * 2, b = base + k * 2 + 1, c2 = base + (k + 1) * 2, d = base + (k + 1) * 2 + 1;
      indices.push(a, b, c2, b, d, c2);
      // reverse side so the thin edge is solid from both directions
      indices.push(a, c2, b, b, c2, d);
    }
  };

  // left edge (v = 0) and right edge (v = 1) — follow the pinked bottom
  {
    const left = [];
    const right = [];
    for (let i = 0; i <= rows; i++) {
      const vL = 0, vR = 1;
      const uL = (i / rows) * uEnd(vL);
      const uR = (i / rows) * uEnd(vR);
      left.push([surf(uL, vL, +1), surf(uL, vL, -1), (i / rows) * length * uvScale]);
      right.push([surf(uR, vR, +1), surf(uR, vR, -1), (i / rows) * length * uvScale]);
    }
    addStrip(left);
    addStrip(right);
  }
  // top edge (u = 0)
  {
    const top = [];
    for (let j = 0; j <= cols; j++) {
      const v = j / cols;
      top.push([surf(0, v, +1), surf(0, v, -1), v * width * uvScale * 2]);
    }
    addStrip(top);
  }
  // pinked bottom edge: follow each column's end
  {
    const bot = [];
    for (let j = 0; j <= cols; j++) {
      const v = j / cols;
      const ue = uEnd(v);
      bot.push([surf(ue, v, +1), surf(ue, v, -1), v * width * uvScale * 2]);
    }
    addStrip(bot);
  }
  const total = indices.length;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.addGroup(0, frontCount, 0);
  geo.addGroup(frontCount, edgeStart - frontCount, 1);
  geo.addGroup(edgeStart, total - edgeStart, 2);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

/* ------------------------------------------------------------------ */
/* scene                                                               */
/* ------------------------------------------------------------------ */

export const receiptAsset = {
  id: 'receipt',
  fov: 22,
  camera: [0.5, 2.6, 11.8],
  target: [0.0, 0.15, 0.0],
  lighting: { envIntensity: 0.9, keyIntensity: 2.1, rimIntensity: 1.0, shadowRadius: 10, shadowOpacity: 0.46, shadowExtent: 4.4 },
  framing: { contentFraction: 0.84, threshold: 22 },

  async build({ scene }) {
    const frontC = makeReceiptFront();
    const backC = makeReceiptBack();
    const frontTex = toTexture(frontC);
    const backTex = toTexture(backC);

    const geo = buildRibbonGeometry();
    geo.translate(0, 0, 0);
    const bb = geo.boundingBox;
    const cy = (bb.min.y + bb.max.y) / 2;
    const cx = (bb.min.x + bb.max.x) / 2;
    const cz = (bb.min.z + bb.max.z) / 2;
    geo.translate(-cx, -cy, -cz);

    const frontMat = new THREE.MeshPhysicalMaterial({
      map: frontTex,
      color: new THREE.Color('#FFF4E2'),
      roughness: 0.78,
      metalness: 0,
      sheen: 0.3,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color('#FFF0D2'),
      envMapIntensity: 0.82,
      side: THREE.DoubleSide,
    });
    const backMat = new THREE.MeshPhysicalMaterial({
      map: backTex,
      color: new THREE.Color('#FFF2DE'),
      roughness: 0.8,
      metalness: 0,
      sheen: 0.3,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color('#FFF0D2'),
      envMapIntensity: 0.82,
      side: THREE.DoubleSide,
    });
    const edgeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#EFE3CC'),
      roughness: 0.85,
      metalness: 0,
      envMapIntensity: 0.8,
      side: THREE.DoubleSide,
    });

    const group = new THREE.Group();
    // lift so the lowest fold floats a little above the invisible table
    const lift = 0.62 - bb.min.y + cy; // lowest point at y = 0.62
    group.position.set(0, lift, 0);
    group.rotation.order = 'YXZ';
    group.rotation.set(0.05, -0.3, -0.06);
    scene.add(group);

    const ribbon = new THREE.Mesh(geo, [frontMat, backMat, edgeMat]);
    ribbon.castShadow = true;
    ribbon.receiveShadow = true;
    group.add(ribbon);

    // soft contact shadow under the hanging strip
    scene.add(makeBlob(3.5, 2.5, { opacity: 0.2, x: 0.3, z: -0.1, rotY: 0.25 }));

    return { debug: { front: frontC, back: backC } };
  },
};
