// 05 — Mint envelope opened (indigo lining), ivory "Thank you" card peeking out,
// sealed with a round gold wax-style foil seal embossed with the OPay loop mark.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COLORS, FONT, LOGO_PATHS } from './palette.js';
import {
  createCanvas,
  toTexture,
  addGrain,
  addPaperTexture,
  drawText,
  drawTracked,
  drawLoopMark,
  makeBlob,
  rgba,
} from './textures.js';
import { slabGeometry, roundedDecal, extrudeSvgPath, shapeFromCommands } from './geometry.js';

/* ------------------------------------------------------------------ */
/* envelope constants                                                  */
/* ------------------------------------------------------------------ */

const ENV = { W: 3.5, D: 2.35, T: 0.11 };
const LIP = { W: 3.38, H: 0.062, D: 0.34 };
const CARD = { W: 1.78, H: 2.49 }; // ratio 1.4
const BETA = 0.41; // card lean from vertical (rad)

/* ------------------------------------------------------------------ */
/* textures                                                            */
/* ------------------------------------------------------------------ */

function makeEnvelopeTopCanvas() {
  const W = 1024;
  const H = 688;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  // mint cardstock ground
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#1CCB9C');
  g.addColorStop(0.5, '#15BE8F');
  g.addColorStop(1, '#0EAE80');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const lift = ctx.createRadialGradient(W * 0.35, H * 0.25, 20, W * 0.35, H * 0.25, W * 0.95);
  lift.addColorStop(0, 'rgba(255,255,255,0.14)');
  lift.addColorStop(0.6, 'rgba(255,255,255,0)');
  lift.addColorStop(1, 'rgba(4,70,52,0.14)');
  ctx.fillStyle = lift;
  ctx.fillRect(0, 0, W, H);

  // tone-on-tone embossed loop watermark, right side
  ctx.save();
  drawLoopMark(ctx, 826, 470, 330, { loop: 'rgba(255,255,255,0.14)', bar: 'rgba(255,255,255,0.08)', rotate: -0.18 });
  ctx.restore();

  // fold seams of the open envelope: bottom triangle + side flaps (crease = dark line + light lip)
  const crease = (x1, y1, x2, y2, alpha = 0.4) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(248,255,250,${alpha * 0.62})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x1 - 2.2, y1 - 2.2);
    ctx.lineTo(x2 - 2.2, y2 - 2.2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(5,78,58,${alpha})`;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  };
  // side flap seams meeting the bottom-flap apex near the mouth
  crease(0, 330, 512, 168, 0.26);
  crease(W, 330, 512, 168, 0.26);
  // bottom triangle flap seams
  crease(0, H, 512, 168, 0.36);
  crease(W, H, 512, 168, 0.36);

  // small printed brand block, near-left corner of the back
  drawLoopMark(ctx, 88, 610, 54, { loop: COLORS.indigo, bar: COLORS.indigo });
  drawText(ctx, 'OPAY WRAPPED', 124, 608, { size: 27, weight: 800, family: FONT.display, fill: COLORS.indigo, tracking: -0.5 });
  drawTracked(ctx, 'ISSUE 2026 \u00B7 LAGOS', 124, 634, { size: 15.5, weight: 500, tracking: 2.7, fill: COLORS.indigo, alpha: 0.86 });

  addPaperTexture(ctx, W, H, { seed: 12, grain: 7, grainAlpha: 0.45, fibers: 180, fiberAlpha: 0.04 });
  return c;
}

function makeCardFrontCanvas() {
  const W = 1024;
  const H = 1434;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const INK = COLORS.indigo;

  // warm ivory stock
  ctx.fillStyle = '#FBF6EA';
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, 'rgba(255,252,242,0.6)');
  g.addColorStop(0.6, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(206,188,150,0.16)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // tone-on-tone loop watermark behind the headline
  ctx.save();
  drawLoopMark(ctx, 640, 900, 620, { loop: 'rgba(29,207,159,0.085)', bar: 'rgba(33,15,96,0.05)', rotate: -0.1 });
  ctx.restore();
  ctx.save();
  drawLoopMark(ctx, 600, 760, 430, { loop: 'rgba(29,207,159,0.09)', bar: 'rgba(33,15,96,0.05)', rotate: 0.08 });
  ctx.restore();

  // header
  drawTracked(ctx, 'OPAY WRAPPED \u00B7 2026', 84, 142, { size: 29, weight: 500, tracking: 6.8, fill: INK, alpha: 0.92 });
  ctx.fillStyle = rgba(COLORS.indigo, 0.32);
  ctx.fillRect(84, 172, W - 168, 2.5);

  // headline
  drawText(ctx, 'Thank', 72, 574, { size: 302, weight: 800, family: FONT.display, fill: INK, tracking: -11 });
  drawText(ctx, 'you', 72, 842, { size: 302, weight: 800, family: FONT.display, fill: INK, tracking: -11 });
  // brand loop mark sitting beside "you"
  drawLoopMark(ctx, 690, 766, 138, { loop: COLORS.mint, bar: INK, rotate: 0.06 });

  // note
  drawText(ctx, 'For showing up, spending boldly,', 86, 966, { size: 45, weight: 500, family: FONT.body, fill: INK, alpha: 0.9, tracking: -0.2 });
  drawText(ctx, 'and being the main character.', 86, 1026, { size: 45, weight: 500, family: FONT.body, fill: INK, alpha: 0.9, tracking: -0.2 });

  // footer
  ctx.fillStyle = rgba(COLORS.indigo, 0.28);
  ctx.fillRect(84, 1236, W - 168, 2.5);
  drawLoopMark(ctx, 110, 1320, 62, { loop: COLORS.mint, bar: INK });
  drawTracked(ctx, 'OPAY WRAPPED', 158, 1314, { size: 27, weight: 500, tracking: 6.4, fill: INK });
  drawTracked(ctx, 'WITH LOVE', 158, 1346, { size: 18, weight: 500, tracking: 4.4, fill: INK, alpha: 0.66 });
  drawText(ctx, '2026', W - 82, 1336, { size: 60, weight: 800, family: FONT.display, fill: INK, align: 'right', tracking: -1.6 });

  addPaperTexture(ctx, W, H, { seed: 33, grain: 7, grainAlpha: 0.5, fibers: 300, fiberAlpha: 0.045 });
  return c;
}

function makeLiningCanvas() {
  const S = 512;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, '#1E0D60');
  g.addColorStop(0.55, '#170950');
  g.addColorStop(1, '#11063F');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  // fine diagonal stripes
  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.rotate(-Math.PI / 4);
  for (let i = -S * 1.5; i < S * 1.5; i += 38) {
    ctx.fillStyle = 'rgba(74,52,170,0.30)';
    ctx.fillRect(i, -S, 2.2, S * 2);
  }
  ctx.restore();
  // tone-on-tone mini loop marks on a diagonal lattice
  ctx.save();
  ctx.globalAlpha = 0.55;
  for (let row = -1; row < 10; row++) {
    for (let col = -1; col < 10; col++) {
      const x = col * 86 + (row % 2 ? 43 : 0) + 20;
      const y = row * 76 + 30;
      drawLoopMark(ctx, x, y, 44, { loop: 'rgba(84,62,186,0.55)', bar: 'rgba(84,62,186,0.55)', rotate: 0.0 });
    }
  }
  ctx.restore();
  addGrain(ctx, S, S, { seed: 8, strength: 7, alpha: 0.35 });
  return c;
}

/* ------------------------------------------------------------------ */
/* seal geometry                                                       */
/* ------------------------------------------------------------------ */

const SEAL_THICKNESS = 0.08;

/**
 * Wax-style foil seal base: a gently waved disc with a fat, pillowy bevel,
 * laid flat (top faces +Y, top surface at y = SEAL_THICKNESS, bottom at y = 0).
 */
function makeSealGeometry() {
  const N = 220;
  const shape = new THREE.Shape();
  const radiusAt = (th) => 0.492 + 0.011 * Math.sin(11 * th + 0.5) + 0.006 * Math.sin(17 * th + 1.3) + 0.003 * Math.sin(29 * th + 0.2);
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    const r = radiusAt(th);
    const x = Math.cos(th) * r;
    const y = Math.sin(th) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const depth = 0.028;
  const bevelThickness = (SEAL_THICKNESS - depth) / 2;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize: 0.04,
    bevelSegments: 10,
    curveSegments: 1,
    steps: 1,
  });
  g.translate(0, 0, -depth / 2); // centre thickness on z=0
  g.rotateX(-Math.PI / 2); // lay flat: +Z -> +Y
  g.translate(0, SEAL_THICKNESS / 2, 0); // bottom at y=0, top at y=SEAL_THICKNESS
  g.computeBoundingBox();
  return g;
}

/* ------------------------------------------------------------------ */
/* scene                                                               */
/* ------------------------------------------------------------------ */

export const thankyouAsset = {
  id: 'thankyou',
  fov: 24,
  camera: [1.3, 6.9, 8.6],
  target: [0.08, 0.92, -0.26],
  lighting: { envIntensity: 0.78, keyIntensity: 1.85, rimIntensity: 1.1, fillIntensity: 0.26, shadowRadius: 8.5, shadowOpacity: 0.5, shadowExtent: 5.4 },
  framing: { contentFraction: 0.84, threshold: 22 },

  async build({ scene }) {
    const topC = makeEnvelopeTopCanvas();
    const cardC = makeCardFrontCanvas();
    const liningC = makeLiningCanvas();

    const topTex = toTexture(topC, { flipY: false });
    const cardTex = toTexture(cardC);
    const liningTex = toTexture(liningC);

    /* ---- materials ---- */
    const mintMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#17C091'),
      roughness: 0.56,
      metalness: 0.0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.4,
      envMapIntensity: 0.86,
    });
    const mintDeepMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#13B788'),
      roughness: 0.56,
      metalness: 0.0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.4,
      envMapIntensity: 0.86,
    });
    const topMat = new THREE.MeshPhysicalMaterial({
      map: topTex,
      roughness: 0.56,
      metalness: 0.0,
      clearcoat: 0.2,
      clearcoatRoughness: 0.42,
      envMapIntensity: 0.9,
    });
    const ivoryMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#F7F1E3'),
      roughness: 0.6,
      metalness: 0.0,
      clearcoat: 0.15,
      clearcoatRoughness: 0.45,
      envMapIntensity: 0.85,
    });
    const cardFaceMat = new THREE.MeshPhysicalMaterial({
      map: cardTex,
      color: new THREE.Color('#FFF8EC'),
      roughness: 0.52,
      metalness: 0.0,
      clearcoat: 0.2,
      clearcoatRoughness: 0.35,
      envMapIntensity: 0.86,
    });
    const liningMat = new THREE.MeshPhysicalMaterial({
      map: liningTex,
      roughness: 0.45,
      metalness: 0.0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.3,
      envMapIntensity: 0.85,
    });
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#F1C152'),
      metalness: 1.0,
      roughness: 0.31,
      envMapIntensity: 1.22,
    });

    /* ---- envelope assembly ---- */
    const env = new THREE.Group();
    env.rotation.order = 'YXZ';
    env.rotation.set(0.0, -0.24, 0.035);
    env.position.set(0, 0.045, 0.0);
    scene.add(env);

    // body: 6 face groups -> +x, -x, +y (printed back), -y, +z (near), -z (far)
    const bodyGeo = new RoundedBoxGeometry(ENV.W, ENV.T, ENV.D, 5, 0.045);
    const body = new THREE.Mesh(bodyGeo, [mintMat, mintMat, topMat, mintMat, mintMat, mintMat]);
    body.position.set(0, ENV.T / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    env.add(body);

    // raised pocket-mouth band along the far edge
    const lipGeo = new RoundedBoxGeometry(LIP.W, LIP.H, LIP.D, 4, 0.03);
    const lip = new THREE.Mesh(lipGeo, mintDeepMat);
    lip.position.set(0, ENV.T - 0.002 + LIP.H / 2, -ENV.D / 2 + LIP.D / 2);
    lip.castShadow = true;
    lip.receiveShadow = true;
    env.add(lip);

    // open flap with indigo lining
    const flapCmds = [
      ['M', -1.68, 0.045],
      ['C', -1.66, 0.68, -1.06, 1.36, 0, 1.74],
      ['C', 1.06, 1.36, 1.66, 0.68, 1.68, 0.045],
      ['Q', 1.69, 0.0, 1.64, 0.0],
      ['L', -1.64, 0.0],
      ['Q', -1.69, 0.0, -1.68, 0.045],
      ['Z'],
    ];
    const FLAP_T = 0.046;
    const flapShape = shapeFromCommands(flapCmds);
    const flapGeo = new THREE.ExtrudeGeometry(flapShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 3,
      curveSegments: 40,
      steps: 1,
    });
    flapGeo.translate(0, 0, -0.015);

    const hinge = new THREE.Group();
    hinge.position.set(0, 0.152, -ENV.D / 2 - 0.012);
    hinge.rotation.x = -0.5; // opened: tip up and leaning away, lining faces the camera
    env.add(hinge);
    const flap = new THREE.Mesh(flapGeo, mintDeepMat);
    flap.castShadow = true;
    flap.receiveShadow = true;
    hinge.add(flap);

    // lining: inset copy of the flap shape on the camera-facing side
    const insetCmds = flapCmds.map((c, i) => {
      if (i === 0) return c;
      const out = [c[0]];
      for (let k = 1; k < c.length; k += 2) {
        out.push(c[k] * 0.935, 0.075 + (c[k + 1] - 0.0) * 0.9);
      }
      return out;
    });
    const liningShape = shapeFromCommands(insetCmds);
    const liningGeo = new THREE.ShapeGeometry(liningShape, 40);
    {
      liningGeo.computeBoundingBox();
      const bb = liningGeo.boundingBox;
      const p = liningGeo.attributes.position;
      const uv = liningGeo.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        uv.setXY(i, (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
      }
      uv.needsUpdate = true;
    }
    const lining = new THREE.Mesh(liningGeo, liningMat);
    lining.position.z = 0.023 + 0.0018;
    lining.receiveShadow = true;
    hinge.add(lining);

    // subtle flap-edge highlight: thin mint backing visible behind the lining is the flap's own caps

    // ivory "Thank you" card emerging from the pocket
    const cardGroup = new THREE.Group();
    const s0 = 0.1; // how far the card is tucked behind the lip
    const lipInnerZ = -ENV.D / 2 + LIP.D; // -0.835
    const yAtLip = 0.12; // underside height where it meets the lip's inner face
    const bottom = new THREE.Vector3(0.3, yAtLip - s0 * Math.cos(BETA), lipInnerZ + s0 * Math.sin(BETA));
    cardGroup.position.copy(bottom);
    cardGroup.rotation.order = 'YXZ';
    cardGroup.rotation.set(-BETA, 0.15, 0.03);
    env.add(cardGroup);

    const cardGeo = slabGeometry({ w: CARD.W, h: CARD.H, thickness: 0.05, corner: 0.1, bevel: 0.016, bevelDepth: 0.012, bevelSegments: 5, curveSegments: 28 });
    const cardBody = new THREE.Mesh(cardGeo, ivoryMat);
    cardBody.position.set(0, CARD.H / 2, 0);
    cardBody.castShadow = true;
    cardBody.receiveShadow = true;
    cardGroup.add(cardBody);

    const f = cardGeo.userData.face;
    const cardFaceGeo = roundedDecal(f.w - 0.006, f.h - 0.006, Math.max(0.02, f.corner - 0.004), 24);
    const cardFace = new THREE.Mesh(cardFaceGeo, cardFaceMat);
    cardFace.position.set(0, CARD.H / 2, 0.025 + 0.0014);
    cardFace.receiveShadow = true;
    cardGroup.add(cardFace);

    // gold wax-style foil seal on the envelope back
    const seal = new THREE.Group();
    seal.position.set(-0.16, ENV.T, 0.4);
    seal.rotation.y = 0.08;
    env.add(seal);
    const sealBase = new THREE.Mesh(makeSealGeometry(), goldMat);
    sealBase.castShadow = true;
    sealBase.receiveShadow = true;
    seal.add(sealBase);

    // raised outer ring, half embedded in the seal face so it reads as struck relief
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.352, 0.019, 14, 128), goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = SEAL_THICKNESS - 0.003;
    ring.castShadow = true;
    seal.add(ring);

    // embossed loop mark (official loop + bar) laid flat on the seal face
    const MS = 0.43 / 23.74; // loop height 0.43 world units
    const markDepth = 0.34;
    const markBevel = 0.95;
    const loopGeo = extrudeSvgPath(LOGO_PATHS.loop, { depth: markDepth, bevelThickness: markBevel, bevelSize: 0.66, bevelSegments: 6, curveSegments: 32, scale: MS, center: true });
    const barGeo = extrudeSvgPath(LOGO_PATHS.bar, { depth: markDepth, bevelThickness: markBevel, bevelSize: 0.66, bevelSegments: 6, curveSegments: 20, scale: MS, center: true });
    const markLoopCx = (2.21 + 24.3) / 2;
    const markLoopCy = (6.0 + 29.74) / 2;
    const markBarCx = (2.0 + 7.8) / 2;
    const markBarCy = (15.36 + 19.53) / 2;
    const markHalf = ((markDepth + 2 * markBevel) * MS) / 2;
    const markGroup = new THREE.Group();
    markGroup.position.set(0.0, SEAL_THICKNESS - 0.012 + markHalf, -0.006);
    markGroup.rotation.x = -Math.PI / 2; // lie flat: relief along +Y, logo upright toward -Z
    seal.add(markGroup);
    const mark1 = new THREE.Mesh(loopGeo, goldMat);
    mark1.castShadow = true;
    markGroup.add(mark1);
    const mark2 = new THREE.Mesh(barGeo, goldMat);
    mark2.position.set((markBarCx - markLoopCx) * MS, -(markBarCy - markLoopCy) * MS, 0.003);
    mark2.castShadow = true;
    markGroup.add(mark2);

    // soft contact shadow on the invisible table
    scene.add(makeBlob(5.6, 4.6, { opacity: 0.45, x: 0.12, y: 0.004, z: 0.1, rotY: -0.24 }));
    // subtle darkness hugging the seal edge (sits on the envelope back, peeks out around the puddle)
    env.add(makeBlob(1.5, 1.5, { opacity: 0.55, x: -0.14, y: ENV.T + 0.0025, z: 0.44, rotY: 0.08 }));

    return { debug: { 'env-top': topC, 'card-front': cardC, lining: liningC } };
  },
};
