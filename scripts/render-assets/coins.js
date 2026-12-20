// 03 — Naira coin stacks: 6 / 4 / 2 gold coins with embossed ₦, milled edges and a leaning coin.
import * as THREE from 'three';
import { FONT, LOGO_PATHS } from './palette.js';
import {
  createCanvas,
  toTexture,
  addGrain,
  heightToNormalCanvas,
  mulberry32,
  makeBlob,
} from './textures.js';
import { extrudeSvgPath } from './geometry.js';

/* ------------------------------------------------------------------ */
/* coin dimensions (world units)                                       */
/* ------------------------------------------------------------------ */

const R_COIN = 1.0;
const R_FACE = 0.945;
const T_COIN = 0.235;
const RIM_TUBE = 0.05;
const RIM_RING = 0.95;
const RIM_SQUASH = 0.54;
const RIM_Y = T_COIN / 2 - 0.002;
const RIM_RISE = RIM_TUBE * RIM_SQUASH;
const COIN_H = 2 * (RIM_Y + RIM_RISE); // total height incl. rims

const TEX = 1024;
const PX = TEX / 2; // 512 = centre; cap radius R_FACE maps to 0.5 UV = 512px (texture spans the full cap circle)
const COINS_CHARM = true; // small mint enamel loop ring in the foreground

/* ------------------------------------------------------------------ */
/* top face print + relief                                             */
/* ------------------------------------------------------------------ */

function drawArcText(ctx, text, cx, cy, radius, { size, weight = 500, family = FONT.mono, fill = '#fff', tracking = 3, bottom = false, alpha = 1 }) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = fill;
  ctx.globalAlpha *= alpha;
  const chars = Array.from(text);
  const steps = chars.map((ch) => (ctx.measureText(ch).width + tracking) / radius);
  const total = steps.reduce((a, b) => a + b, 0) - tracking / radius;
  if (!bottom) {
    let a = -Math.PI / 2 - total / 2;
    for (let i = 0; i < chars.length; i++) {
      const mid = a + steps[i] / 2;
      ctx.save();
      ctx.translate(cx + radius * Math.cos(mid), cy + radius * Math.sin(mid));
      ctx.rotate(mid + Math.PI / 2);
      ctx.fillText(chars[i], 0, 0);
      ctx.restore();
      a += steps[i];
    }
  } else {
    let a = Math.PI / 2 + total / 2;
    for (let i = 0; i < chars.length; i++) {
      const mid = a - steps[i] / 2;
      ctx.save();
      ctx.translate(cx + radius * Math.cos(mid), cy + radius * Math.sin(mid));
      ctx.rotate(mid - Math.PI / 2);
      ctx.fillText(chars[i], 0, 0);
      ctx.restore();
      a -= steps[i];
    }
  }
  ctx.restore();
}

function drawCoinFace(ctx, mode) {
  // mode: 'color' | 'height'
  const cx = PX;
  const cy = PX;
  const rnd = mulberry32(2601);
  const ink = mode === 'height' ? '#ffffff' : 'rgba(255,240,176,0.62)';
  const inkSoft = mode === 'height' ? '#e8e8e8' : 'rgba(255,240,176,0.5)';

  // 1 — base field
  if (mode === 'color') {
    const g = ctx.createLinearGradient(0, 0, TEX, TEX);
    g.addColorStop(0, '#F9DA7C');
    g.addColorStop(0.45, '#EFC258');
    g.addColorStop(1, '#E2AE41');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, TEX, TEX);
    // radial brushed rings
    for (let r = 14; r < 512; r += 2.2 + rnd() * 3.4) {
      ctx.strokeStyle = rnd() > 0.5 ? `rgba(255,246,205,${0.035 + rnd() * 0.09})` : `rgba(112,72,12,${0.03 + rnd() * 0.075})`;
      ctx.lineWidth = 1 + rnd() * 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // soft radial sheen
    const rg = ctx.createRadialGradient(cx - 150, cy - 190, 30, cx, cy, 540);
    rg.addColorStop(0, 'rgba(255,250,220,0.34)');
    rg.addColorStop(0.55, 'rgba(255,240,190,0.04)');
    rg.addColorStop(1, 'rgba(90,52,4,0.22)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, TEX, TEX);
  } else {
    ctx.fillStyle = '#4e4e4e'; // field level
    ctx.fillRect(0, 0, TEX, TEX);
    ctx.fillStyle = '#6a6a6a'; // slightly recessed annulus
    ctx.beginPath();
    ctx.arc(cx, cy, 512, 0, Math.PI * 2);
    ctx.arc(cx, cy, 452, 0, Math.PI * 2, true);
    ctx.fill();
  }

  // 2 — outer raised ring inside the rim
  ctx.save();
  if (mode === 'color') {
    ctx.strokeStyle = 'rgba(116,76,14,0.5)';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.arc(cx, cy, 468, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,244,198,0.62)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 463, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#c8c8c8';
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.arc(cx, cy, 468, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 3 — beaded border (64 raised pearls)
  {
    const n = 64;
    const rr = 428;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (mode === 'color') {
        ctx.fillStyle = 'rgba(104,66,10,0.55)';
        ctx.beginPath();
        ctx.arc(x + 1.6, y + 2.2, 10.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,243,196,0.92)';
        ctx.beginPath();
        ctx.arc(x, y, 9.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, 10.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 4 — legend around the field
  const legend = { size: 54, weight: 500, tracking: 6 };
  ctx.save();
  if (mode === 'color') {
    // dark edge for definition, then bright raised face
    drawArcText(ctx, 'OPAY WRAPPED', cx + 1.6, cy + 2, 356, { ...legend, fill: 'rgba(100,64,10,0.55)' });
    drawArcText(ctx, 'OPAY WRAPPED', cx, cy, 356, { ...legend, fill: ink });
    drawArcText(ctx, 'NAIRA \u00B7 2026', cx + 1.6, cy + 2, 404, { ...legend, fill: 'rgba(100,64,10,0.55)', bottom: true });
    drawArcText(ctx, 'NAIRA \u00B7 2026', cx, cy, 404, { ...legend, fill: ink, bottom: true });
  } else {
    drawArcText(ctx, 'OPAY WRAPPED', cx, cy, 356, { ...legend, fill: '#e2e2e2' });
    drawArcText(ctx, 'NAIRA \u00b7 2026', cx, cy, 404, { ...legend, fill: '#e2e2e2', bottom: true });
  }
  ctx.restore();

  // 5 — star separators at 3 and 9 o'clock
  for (const sx of [-1, 1]) {
    const x = cx + sx * 378;
    const y = cy;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    if (mode === 'color') {
      ctx.fillStyle = 'rgba(100,64,10,0.5)';
      ctx.fillRect(-8 + 1.5, -8 + 2, 16, 16);
      ctx.fillStyle = ink;
      ctx.fillRect(-8, -8, 16, 16);
    } else {
      ctx.fillStyle = '#ededed';
      ctx.fillRect(-8, -8, 16, 16);
    }
    ctx.restore();
  }

  // 6 — big embossed naira sign
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 430px ${FONT.display}`;
  ctx.letterSpacing = '-6px';
  if (mode === 'color') {
    ctx.fillStyle = 'rgba(96,60,8,0.55)';
    ctx.fillText('\u20A6', cx + 3, 640 + 4);
    const gg = ctx.createLinearGradient(0, 360, 0, 640);
    gg.addColorStop(0, 'rgba(255,247,206,0.95)');
    gg.addColorStop(0.5, 'rgba(255,233,160,0.86)');
    gg.addColorStop(1, 'rgba(238,196,98,0.86)');
    ctx.fillStyle = gg;
    ctx.fillText('\u20A6', cx, 640);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillText('\u20A6', cx, 640);
  }
  ctx.restore();

  // 7 — year below the sign
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `500 68px ${FONT.mono}`;
  ctx.letterSpacing = '14px';
  if (mode === 'color') {
    ctx.fillStyle = 'rgba(96,60,8,0.5)';
    ctx.fillText('2026', cx + 9 + 2, 736 + 3);
    ctx.fillStyle = inkSoft;
    ctx.fillText('2026', cx + 9, 736);
  } else {
    ctx.fillStyle = '#dcdcdc';
    ctx.fillText('2026', cx + 9, 736);
  }
  ctx.restore();

  // 8 — subtle micro-grain on colour map
  if (mode === 'color') addGrain(ctx, TEX, TEX, { seed: 9, strength: 7, tile: 256, alpha: 0.3 });
}

function makeCoinCanvases() {
  const color = createCanvas(TEX, TEX);
  drawCoinFace(color.getContext('2d'), 'color');
  const height = createCanvas(TEX, TEX);
  drawCoinFace(height.getContext('2d'), 'height');
  const normal = heightToNormalCanvas(height, { strength: 6.0, blur: 1.4 });
  return { color, height, normal };
}

function makeEdgeBumpCanvas() {
  const w = 64;
  const h = 8;
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // one cosine ridge per period
      const v = 0.5 - 0.5 * Math.cos((x / w) * Math.PI * 2);
      const g = Math.round(30 + 215 * v);
      const i = (y * w + x) * 4;
      img.data[i] = g;
      img.data[i + 1] = g;
      img.data[i + 2] = g;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/* ------------------------------------------------------------------ */
/* coin geometry                                                       */
/* ------------------------------------------------------------------ */

function makeCoinBodyGeometry(ridges = 96, amp = 0.026) {
  // 4 radial segments per ridge -> rounded, milled flutes (not saw teeth)
  const g = new THREE.CylinderGeometry(R_FACE, R_FACE, T_COIN, 384, 1, false);
  const pos = g.attributes.position;
  const idx = g.index;
  const side = g.groups[0];
  const seen = new Set();
  for (let k = side.start; k < side.start + side.count; k++) {
    const i = idx.getX(k);
    if (seen.has(i)) continue;
    seen.add(i);
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 1e-6) continue;
    const theta = Math.atan2(x, z);
    const w = Math.pow(0.5 + 0.5 * Math.cos(ridges * theta), 1.25);
    const nr = r + (w - 0.5) * amp;
    pos.setX(i, (x / r) * nr);
    pos.setZ(i, (z / r) * nr);
  }
  g.computeVertexNormals();

  // Orient the cap UVs so texture-up points to world -Z (image "up" for a camera at +Z)
  const uv = g.attributes.uv;
  for (const gi of [1, 2]) {
    const grp = g.groups[gi];
    const seenCap = new Set();
    for (let k = grp.start; k < grp.start + grp.count; k++) {
      const i = idx.getX(k);
      if (seenCap.has(i)) continue;
      seenCap.add(i);
      const u = uv.getX(i);
      const v = uv.getY(i);
      uv.setXY(i, v, 1 - u);
    }
  }
  uv.needsUpdate = true;
  return g;
}

function makeRimGeometry() {
  const g = new THREE.TorusGeometry(RIM_RING, RIM_TUBE, 18, 160);
  g.rotateX(Math.PI / 2);
  g.scale(1, RIM_SQUASH, 1);
  return g;
}

/* ------------------------------------------------------------------ */
/* scene                                                               */
/* ------------------------------------------------------------------ */

export const coinsAsset = {
  id: 'coins',
  fov: 23,
  camera: [1.15, 6.1, 10.2],
  target: [-0.3, 0.55, 0.38],
  lighting: { envIntensity: 0.95, keyIntensity: 2.35, rimIntensity: 1.05, shadowRadius: 8, shadowOpacity: 0.5, shadowExtent: 5.6 },
  framing: { contentFraction: 0.85, threshold: 22 },

  async build({ scene }) {
    const canv = makeCoinCanvases();
    const topColorTex = toTexture(canv.color);
    const topNormalTex = toTexture(canv.normal, { srgb: false });

    const edgeBumpTex = toTexture(makeEdgeBumpCanvas(), { srgb: false });
    edgeBumpTex.wrapS = THREE.RepeatWrapping;
    edgeBumpTex.wrapT = THREE.RepeatWrapping;
    edgeBumpTex.repeat.set(96, 1);

    const gold = '#F2C65A';
    const topMat = new THREE.MeshPhysicalMaterial({
      map: topColorTex,
      normalMap: topNormalTex,
      normalScale: new THREE.Vector2(1.2, 1.2),
      metalness: 1.0,
      roughness: 0.3,
      envMapIntensity: 1.2,
    });
    const bottomMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#E3B046'), metalness: 1.0, roughness: 0.36, envMapIntensity: 1.1 });
    const edgeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#EEC154'),
      metalness: 1.0,
      roughness: 0.34,
      bumpMap: edgeBumpTex,
      bumpScale: 0.035,
      envMapIntensity: 1.2,
    });
    const rimMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(gold), metalness: 1.0, roughness: 0.24, envMapIntensity: 1.25 });

    const bodyGeo = makeCoinBodyGeometry();
    const rimGeo = makeRimGeometry();

    const makeCoin = (yaw = 0) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, [edgeMat, topMat, bottomMat]);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      const rimTop = new THREE.Mesh(rimGeo, rimMat);
      rimTop.position.y = RIM_Y;
      rimTop.castShadow = true;
      rimTop.receiveShadow = true;
      g.add(rimTop);
      const rimBot = new THREE.Mesh(rimGeo, rimMat);
      rimBot.position.y = -RIM_Y;
      rimBot.castShadow = true;
      rimBot.receiveShadow = true;
      g.add(rimBot);
      g.rotation.y = yaw;
      return g;
    };

    const rnd = mulberry32(4242);
    const stack = (x, z, count, topYaw) => {
      for (let i = 0; i < count; i++) {
        const isTop = i === count - 1;
        const yaw = isTop ? topYaw : rnd() * Math.PI * 2;
        const coin = makeCoin(yaw);
        // tiny natural jitter on lower coins so the stacks feel hand-stacked
        const jx = isTop ? 0 : (rnd() - 0.5) * 0.045;
        const jz = isTop ? 0 : (rnd() - 0.5) * 0.045;
        coin.position.set(x + jx, COIN_H / 2 + i * COIN_H, z + jz);
        scene.add(coin);
      }
    };

    // three stacks: 6 (tall), 4, 2 (short)
    const S6 = { x: -1.78, z: -0.72 };
    const S4 = { x: 0.95, z: -0.75 };
    const S2 = { x: -0.95, z: 1.72 };
    stack(S6.x, S6.z, 6, 0.1);
    stack(S4.x, S4.z, 4, -0.12);
    stack(S2.x, S2.z, 2, 0.16);

    // one coin leaning against the 4-stack, face angled to camera
    {
      const phi = (44 * Math.PI) / 180;
      const ux = -0.42;
      const uz = 0.907;
      // horizontal distance from the stack axis to the leaning coin centre:
      // the coin's BACK face kisses the top rim corner of the 4-stack (radius 1.0, height 4*COIN_H)
      const D = 0.795;
      const lean = makeCoin(0);
      lean.position.set(S4.x + ux * D, R_COIN * Math.cos(phi) + (COIN_H / 2) * Math.sin(phi), S4.z + uz * D);
      const psi = Math.atan2(ux, uz);
      lean.quaternion.setFromEuler(new THREE.Euler(phi, psi, 0, 'YXZ'));
      scene.add(lean);
    }

    // small mint enamel loop ring: a charm standing in the front-left corner, tying the palette together
    if (COINS_CHARM) {
      const CS = 0.05;
      const charmMint = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#17C594'),
        roughness: 0.26,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 0.82,
        specularIntensity: 1.0,
      });
      const charmIndigo = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#1B0B55'),
        roughness: 0.16,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 0.95,
      });
      const loopG = extrudeSvgPath(LOGO_PATHS.loop, { depth: 2.3, bevelThickness: 2.2, bevelSize: 1.05, bevelSegments: 10, curveSegments: 36, scale: CS, center: true });
      const barG = extrudeSvgPath(LOGO_PATHS.bar, { depth: 1.9, bevelThickness: 1.7, bevelSize: 0.66, bevelSegments: 8, curveSegments: 20, scale: CS, center: true });
      const h = loopG.boundingBox.max.y - loopG.boundingBox.min.y;
      const charm = new THREE.Group();
      charm.position.set(-2.58, h / 2 - 0.004, 0.86);
      charm.rotation.order = 'YXZ';
      charm.rotation.set(-0.09, 0.42, -0.05);
      scene.add(charm);
      const mLoop = new THREE.Mesh(loopG, charmMint);
      mLoop.castShadow = true;
      mLoop.receiveShadow = true;
      charm.add(mLoop);
      const mBar = new THREE.Mesh(barG, charmIndigo);
      mBar.position.set(((2.0 + 7.8) / 2 - (2.21 + 24.3) / 2) * CS, -((15.36 + 19.53) / 2 - (6.0 + 29.74) / 2) * CS, 0.015);
      mBar.castShadow = true;
      mBar.receiveShadow = true;
      charm.add(mBar);
      scene.add(makeBlob(1.25, 0.85, { opacity: 0.42, x: -2.55, z: 0.96, rotY: 0.38 }));
    }

    // contact shadows (soft ambient blobs under stacks and leaning coin)
    scene.add(makeBlob(3.0, 3.0, { opacity: 0.5, x: S6.x + 0.15, z: S6.z + 0.1 }));
    scene.add(makeBlob(2.9, 2.9, { opacity: 0.5, x: S4.x + 0.1, z: S4.z + 0.15 }));
    scene.add(makeBlob(2.7, 2.7, { opacity: 0.46, x: S2.x + 0.1, z: S2.z + 0.05 }));
    scene.add(makeBlob(1.9, 2.3, { opacity: 0.38, x: 0.68, z: -0.05, rotY: -0.45 }));

    return { debug: { 'coin-top': canv.color, 'coin-normal': canv.normal, 'coin-height': canv.height } };
  },
};
