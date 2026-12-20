// 01 — OPay Wrapped collectible debit card, floating at a three-quarter angle.
import * as THREE from 'three';
import { COLORS, FONT, LOGO_PATHS } from './palette.js';
import {
  createCanvas,
  toTexture,
  roundRect,
  addGrain,
  drawTracked,
  drawEmbossText,
  drawLoopMark,
  makeBlob,
} from './textures.js';
import { slabGeometry, roundedDecal, remapCapUV } from './geometry.js';

/* ------------------------------------------------------------------ */
/* print textures                                                      */
/* ------------------------------------------------------------------ */

function drawFoilSeal(ctx, cx, cy, r) {
  ctx.save();
  // soft drop shadow on the mint enamel
  ctx.save();
  ctx.shadowColor = 'rgba(3,56,42,0.5)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  const g = ctx.createRadialGradient(cx - r * 0.36, cy - r * 0.42, r * 0.05, cx, cy, r * 1.06);
  g.addColorStop(0, '#FFF2C4');
  g.addColorStop(0.3, '#F8D473');
  g.addColorStop(0.68, '#E7B646');
  g.addColorStop(1, '#C8942C');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // rim rings
  ctx.strokeStyle = 'rgba(118,78,12,0.6)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,246,205,0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 12.5, 0, Math.PI * 2);
  ctx.stroke();

  // beaded ring
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    const x = cx + Math.cos(a) * (r - 25);
    const y = cy + Math.sin(a) * (r - 25);
    ctx.fillStyle = 'rgba(112,74,12,0.62)';
    ctx.beginPath();
    ctx.arc(x + 1.6, y + 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,243,196,0.9)';
    ctx.beginPath();
    ctx.arc(x, y, 3.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // embossed loop mark (official paths), gold on gold
  const s = (r * 1.06) / 23.74;
  const loop = new Path2D(LOGO_PATHS.loop);
  const bar = new Path2D(LOGO_PATHS.bar);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.translate(-13.255, -17.87);
  // cast shadow under the relief
  ctx.save();
  ctx.translate(0.75, 0.95);
  ctx.fillStyle = 'rgba(104,68,10,0.72)';
  ctx.fill(loop);
  ctx.fill(bar);
  ctx.restore();
  // relief face
  const lg = ctx.createLinearGradient(0, 6, 0, 30);
  lg.addColorStop(0, '#FFF0B8');
  lg.addColorStop(0.45, '#F7D36E');
  lg.addColorStop(1, '#D8A33A');
  ctx.fillStyle = lg;
  ctx.fill(loop);
  ctx.fill(bar);
  ctx.restore();

  // overall sheen
  const sheen = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.6, cy + r);
  sheen.addColorStop(0, 'rgba(255,255,255,0.34)');
  sheen.addColorStop(0.42, 'rgba(255,255,255,0.04)');
  sheen.addColorStop(1, 'rgba(80,40,0,0.16)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function makeCardTexture() {
  const W = 2048;
  const H = 1280;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');

  // 1 — mint enamel ground (kept close to the official #1DCF9F)
  const base = ctx.createLinearGradient(0, 0, W, H);
  base.addColorStop(0, '#20D3A3');
  base.addColorStop(0.42, '#17C393');
  base.addColorStop(1, '#0DAE7F');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  const lift = ctx.createRadialGradient(W * 0.18, H * 0.02, 0, W * 0.18, H * 0.02, W * 0.95);
  lift.addColorStop(0, 'rgba(255,255,255,0.20)');
  lift.addColorStop(0.45, 'rgba(255,255,255,0.04)');
  lift.addColorStop(1, 'rgba(2,62,46,0.14)');
  ctx.fillStyle = lift;
  ctx.fillRect(0, 0, W, H);

  // 2 — fine engraved guilloche arcs fanning from the right edge
  ctx.save();
  ctx.lineWidth = 2;
  for (let i = 0; i < 64; i++) {
    const r = 250 + i * 21;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.060)' : 'rgba(6,92,70,0.062)';
    ctx.beginPath();
    ctx.arc(W * 0.93, H * 0.46, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 3 — tonal embossed loop watermark, upper-right
  ctx.save();
  ctx.translate(1630, 548);
  ctx.rotate(-0.22);
  drawLoopMark(ctx, 8, 12, 610, { loop: 'rgba(8,104,80,0.20)', bar: 'rgba(8,104,80,0.20)' });
  drawLoopMark(ctx, 0, 0, 610, { loop: 'rgba(255,255,255,0.20)', bar: 'rgba(255,255,255,0.10)' });
  ctx.restore();

  // 4 — official OPay lockup, top-left: ivory foil disc + mint loop, indigo "Pay"
  ctx.save();
  ctx.shadowColor = 'rgba(3,56,42,0.42)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#F8F4E9';
  ctx.beginPath();
  ctx.arc(224, 222, 101, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // faint inner emboss ring
  ctx.strokeStyle = 'rgba(33,15,96,0.12)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(224, 222, 93, 0, Math.PI * 2);
  ctx.stroke();
  drawLoopMark(ctx, 224, 222, 150, { loop: COLORS.mint, bar: COLORS.indigo });
  // wordmark "Pay" (official paths)
  ctx.save();
  ctx.translate(120, 78);
  ctx.scale(7.4, 7.4);
  ctx.fillStyle = COLORS.indigo;
  ctx.fill(new Path2D(LOGO_PATHS.letterPy));
  ctx.fill(new Path2D(LOGO_PATHS.letterA));
  ctx.restore();

  // 5 — top-right edition block
  drawTracked(ctx, 'OPAY WRAPPED', 1924, 166, { size: 36, weight: 500, tracking: 7.5, align: 'right', fill: COLORS.indigo, alpha: 0.94 });
  drawTracked(ctx, 'EDITION 2026', 1924, 222, { size: 36, weight: 500, tracking: 7.5, align: 'right', fill: COLORS.indigo, alpha: 0.94 });

  // 6 — contactless arcs (printed, embossed)
  ctx.save();
  ctx.lineCap = 'round';
  const cx0 = 452;
  const cy0 = 604;
  const arcs = [36, 66, 96, 126];
  for (const pass of ['hi', 'main']) {
    for (let i = 0; i < arcs.length; i++) {
      ctx.strokeStyle = pass === 'hi' ? 'rgba(255,255,255,0.44)' : COLORS.indigo;
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.arc(cx0 + (pass === 'hi' ? -2 : 0), cy0 + (pass === 'hi' ? -3 : 0), arcs[i], -0.74, 0.74);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 7 — masked card number (embossed)
  drawEmbossText(
    ctx,
    '\u2022\u2022\u2022\u2022 2026',
    122,
    926,
    { size: 126, weight: 500, family: FONT.mono, tracking: 10, fill: COLORS.indigo },
    { dx: 2.2, dy: 3.2, highlight: 'rgba(255,255,255,0.40)', shade: 'rgba(5,52,40,0.36)' }
  );

  // 8 — valid thru block
  drawTracked(ctx, 'VALID THRU', 126, 1048, { size: 30, weight: 500, tracking: 6.5, fill: COLORS.indigo, alpha: 0.86 });
  drawEmbossText(
    ctx,
    '12/30',
    124,
    1120,
    { size: 66, weight: 500, family: FONT.mono, tracking: 4, fill: COLORS.indigo },
    { dx: 1.6, dy: 2.4, highlight: 'rgba(255,255,255,0.38)', shade: 'rgba(5,52,40,0.32)' }
  );

  // 9 — gold foil loop seal, lower-right
  drawFoilSeal(ctx, 1478, 1034, 110);

  // 10 — DEBIT, bottom-right
  drawEmbossText(
    ctx,
    'DEBIT',
    1924,
    1114,
    { size: 96, weight: 800, family: FONT.display, tracking: -1.5, align: 'right', fill: COLORS.indigo },
    { dx: 2, dy: 3, highlight: 'rgba(255,255,255,0.40)', shade: 'rgba(5,52,40,0.36)' }
  );

  // 11 — fine print
  drawTracked(ctx, 'OPAY WRAPPED COLLECTIBLE \u00B7 NOT A PAYMENT INSTRUMENT', 124, 1216, {
    size: 25,
    weight: 400,
    tracking: 3.3,
    fill: COLORS.indigo,
    alpha: 0.74,
  });

  // 12 — enamel micro-grain
  addGrain(ctx, W, H, { seed: 21, strength: 5, tile: 256, alpha: 0.35 });
  return c;
}

export function makeChipTexture() {
  const W = 540;
  const H = 405;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#FAE08A');
  g.addColorStop(0.4, '#EFC357');
  g.addColorStop(0.75, '#E0AC3F');
  g.addColorStop(1, '#C9952F');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // brushed lines
  const rnd = (() => {
    let a = 99;
    return () => {
      a = (a * 1664525 + 1013904223) >>> 0;
      return a / 4294967296;
    };
  })();
  for (let i = 0; i < 260; i++) {
    const y = rnd() * H;
    ctx.strokeStyle = rnd() > 0.5 ? `rgba(255,248,214,${0.05 + rnd() * 0.08})` : `rgba(112,72,10,${0.04 + rnd() * 0.07})`;
    ctx.lineWidth = 1 + rnd();
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y + (rnd() - 0.5) * 4);
    ctx.stroke();
  }

  const groove = (draw) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // highlight lip (upper-left)
    ctx.save();
    ctx.translate(-3, -3.5);
    ctx.strokeStyle = 'rgba(255,248,220,0.85)';
    ctx.lineWidth = 7;
    draw();
    ctx.stroke();
    ctx.restore();
    // groove
    ctx.strokeStyle = 'rgba(104,68,12,0.82)';
    ctx.lineWidth = 10;
    draw();
    ctx.stroke();
    ctx.restore();
  };

  // outer recessed border
  groove(() => roundRect(ctx, 20, 20, W - 40, H - 40, 38));
  // central pad
  groove(() => roundRect(ctx, W / 2 - 80, H / 2 - 88, 160, 176, 24));
  // vertical channels
  groove(() => {
    ctx.beginPath();
    ctx.moveTo(W / 2 - 122, 24);
    ctx.lineTo(W / 2 - 122, H - 24);
    ctx.moveTo(W / 2 + 122, 24);
    ctx.lineTo(W / 2 + 122, H - 24);
  });
  // horizontal channels left / right of the centre pad
  groove(() => {
    ctx.beginPath();
    ctx.moveTo(W / 2 - 80, H / 2);
    ctx.lineTo(24, H / 2);
    ctx.moveTo(W / 2 + 80, H / 2);
    ctx.lineTo(W - 24, H / 2);
  });
  // horizontal channels above / below the side pads
  groove(() => {
    ctx.beginPath();
    ctx.moveTo(24, H / 2 - 92);
    ctx.lineTo(W / 2 - 122, H / 2 - 92);
    ctx.moveTo(W / 2 + 122, H / 2 - 92);
    ctx.lineTo(W - 24, H / 2 - 92);
    ctx.moveTo(24, H / 2 + 92);
    ctx.lineTo(W / 2 - 122, H / 2 + 92);
    ctx.moveTo(W / 2 + 122, H / 2 + 92);
    ctx.lineTo(W - 24, H / 2 + 92);
  });
  // tiny polished inner square on the centre pad
  groove(() => roundRect(ctx, W / 2 - 40, H / 2 - 44, 80, 88, 14));
  return c;
}

/* ------------------------------------------------------------------ */
/* scene                                                               */
/* ------------------------------------------------------------------ */

const FACE_W = 3.36;
const FACE_H = 2.10;

export const cardAsset = {
  id: 'card',
  fov: 22,
  camera: [0.7, 3.7, 11.2],
  target: [-0.02, 0.95, 0.0],
  lighting: { shadowRadius: 10, shadowOpacity: 0.5, shadowExtent: 5.6, keyIntensity: 1.55, rimIntensity: 1.0, envIntensity: 0.72, fillIntensity: 0.26 },
  framing: { contentFraction: 0.83, threshold: 22 },

  async build({ scene }) {
    const cardC = makeCardTexture();
    const cardTex = toTexture(cardC);
    const chipC = makeChipTexture();
    const chipTex = toTexture(chipC);

    const group = new THREE.Group();
    group.position.set(0.0, 1.2, 0.0);
    group.rotation.order = 'YXZ';
    group.rotation.set(-0.29, -0.6, 0.15);
    scene.add(group);

    // indigo lacquer body with rounded, bulging bevels
    const T = 0.14;
    const bodyGeo = slabGeometry({ w: 3.52, h: 2.26, thickness: T, corner: 0.25, bevel: 0.05, bevelDepth: 0.036, bevelSegments: 8, curveSegments: 44 });
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#2A1574'),
      roughness: 0.2,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.25,
    });
    // give the body a slightly lighter back cap finish (not seen, but tidy)
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // printed mint face (glossy enamel with clearcoat)
    const faceGeo = roundedDecal(FACE_W, FACE_H, 0.165, 28);
    const faceMat = new THREE.MeshPhysicalMaterial({
      map: cardTex,
      roughness: 0.36,
      metalness: 0.0,
      clearcoat: 0.85,
      clearcoatRoughness: 0.05,
      envMapIntensity: 0.9,
      specularIntensity: 0.85,
    });
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.z = T / 2 + 0.002;
    face.castShadow = true;
    face.receiveShadow = true;
    group.add(face);

    // embossed gold EMV chip
    const chipGeo = slabGeometry({ w: 0.45, h: 0.338, thickness: 0.046, corner: 0.078, bevel: 0.013, bevelDepth: 0.012, bevelSegments: 5, curveSegments: 16 });
    remapCapUV(chipGeo, chipGeo.userData.face.w, chipGeo.userData.face.h);
    const chipFaceMat = new THREE.MeshPhysicalMaterial({
      map: chipTex,
      metalness: 1.0,
      roughness: 0.3,
      envMapIntensity: 1.3,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
    });
    const chipEdgeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#E7B84A'),
      metalness: 1.0,
      roughness: 0.32,
      envMapIntensity: 1.2,
    });
    const chip = new THREE.Mesh(chipGeo, [chipFaceMat, chipEdgeMat]);
    chip.position.set(-1.233, 0.066, T / 2 + 0.017);
    chip.castShadow = true;
    chip.receiveShadow = true;
    group.add(chip);

    // soft ambient contact shadow under the floating card
    const blob = makeBlob(3.2, 2.1, { opacity: 0.22, x: 0.42, z: -0.38, rotY: 0.52 });
    scene.add(blob);

    return { debug: { card: cardC, chip: chipC } };
  },
};
