// 04 — OPay loop sculpture: chunky glossy mint ceramic loop with an indigo lacquer bar
// seated in its opening, presented on a low two-tier indigo plinth like an award object.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COLORS, LOGO_PATHS } from './palette.js';
import {
  createCanvas,
  toTexture,
  addGrain,
  drawTracked,
  drawLoopMark,
  makeBlob,
} from './textures.js';
import { extrudeSvgPath, roundedDecal } from './geometry.js';

/* ------------------------------------------------------------------ */
/* plaque print                                                        */
/* ------------------------------------------------------------------ */

function makePlaqueCanvas() {
  const W = 1280;
  const H = 76;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#F9DB80');
  g.addColorStop(0.45, '#EFC359');
  g.addColorStop(1, '#DFAC40');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // brushed streaks
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,246,205,0.10)' : 'rgba(96,60,10,0.07)';
    ctx.fillRect(0, (i / 40) * H + (i % 3), W, 1.5);
  }
  // thin engraved rules at both ends
  ctx.fillStyle = 'rgba(33,15,96,0.72)';
  ctx.fillRect(70, H / 2 - 1.6, 84, 3.2);
  ctx.fillRect(W - 154, H / 2 - 1.6, 84, 3.2);
  // engraved lettering
  drawTracked(ctx, 'OPAY WRAPPED  \u00B7  2026', W / 2, H / 2 + 13, {
    size: 40,
    weight: 500,
    tracking: 9,
    align: 'center',
    fill: COLORS.indigo,
  });
  // small embossed loop mark at left
  drawLoopMark(ctx, 112, H / 2, 46, { loop: COLORS.indigo, bar: COLORS.indigo });
  drawLoopMark(ctx, W - 112, H / 2, 46, { loop: COLORS.indigo, bar: COLORS.indigo });
  addGrain(ctx, W, H, { seed: 3, strength: 6, alpha: 0.3 });
  return c;
}

/* ------------------------------------------------------------------ */
/* scene                                                               */
/* ------------------------------------------------------------------ */

const S = 0.185; // logo SVG units -> world units for the sculpture

export const loopAsset = {
  id: 'loop',
  fov: 23,
  camera: [1.35, 5.9, 11.9],
  target: [0.0, 2.45, 0.05],
  lighting: { envIntensity: 0.8, keyIntensity: 1.65, rimIntensity: 1.15, fillIntensity: 0.24, shadowRadius: 8.5, shadowOpacity: 0.5, shadowExtent: 6.2 },
  framing: { contentFraction: 0.84, threshold: 22 },

  async build({ scene }) {
    /* ---- plinth ---- */
    const bottomMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#0F0634'),
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.7,
      clearcoatRoughness: 0.12,
      envMapIntensity: 0.8,
    });
    const topMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1B0B58'),
      roughness: 0.16,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.045,
      envMapIntensity: 1.1,
    });
    const tier1 = new THREE.Mesh(new RoundedBoxGeometry(6.0, 0.26, 2.7, 5, 0.09), bottomMat);
    tier1.position.set(0, 0.13, 0);
    tier1.castShadow = true;
    tier1.receiveShadow = true;
    scene.add(tier1);

    const TOP_H = 0.42;
    const TOP_Y = 0.26 + TOP_H / 2; // 0.47
    const TOP_TOP = 0.26 + TOP_H; // 0.68
    const tiper = new RoundedBoxGeometry(5.45, TOP_H, 2.12, 6, 0.075);
    const tier2 = new THREE.Mesh(tiper, topMat);
    tier2.position.set(0, TOP_Y, 0);
    tier2.castShadow = true;
    tier2.receiveShadow = true;
    scene.add(tier2);

    // gold plaque on the plinth front
    const plaqueC = makePlaqueCanvas();
    const plaqueTex = toTexture(plaqueC);
    const plaqueGeo = roundedDecal(2.95, 0.172, 0.024, 10);
    const plaqueMat = new THREE.MeshPhysicalMaterial({
      map: plaqueTex,
      metalness: 0.92,
      roughness: 0.28,
      clearcoat: 0.35,
      clearcoatRoughness: 0.2,
      envMapIntensity: 1.1,
    });
    const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
    plaque.position.set(0, TOP_Y, 1.06 + 0.004);
    scene.add(plaque);

    // soft contact darkness where the loop meets the plinth top
    scene.add(makeBlob(3.0, 0.95, { opacity: 0.55, x: 0.02, y: TOP_TOP + 0.004, z: 0.02, rotY: -0.14 }));

    /* ---- sculpture ---- */
    const mintMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#17C796'),
      roughness: 0.26,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.045,
      envMapIntensity: 0.85,
      specularIntensity: 1.0,
    });
    const indigoMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1B0B55'),
      roughness: 0.16,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 0.95,
      specularIntensity: 1.0,
    });

    // official mint loop path extruded with pillowy ceramic bevels
    const loopGeo = extrudeSvgPath(LOGO_PATHS.loop, {
      depth: 2.3,
      bevelThickness: 2.3,
      bevelSize: 1.08,
      bevelSegments: 12,
      curveSegments: 44,
      scale: S,
      center: true,
    });
    const indigoBarGeo = extrudeSvgPath(LOGO_PATHS.bar, {
      depth: 1.9,
      bevelThickness: 1.75,
      bevelSize: 0.68,
      bevelSegments: 10,
      curveSegments: 24,
      scale: S,
      center: true,
    });

    // the bar and loop are each centred on their own bounding boxes; align the bar
    // to the same logo origin by using the original SVG bounding boxes.
    // (loop box centre in logo units: computed from the path's geometry)
    const lb = loopGeo.boundingBox;
    const bb = indigoBarGeo.boundingBox;
    const loopH = lb.max.y - lb.min.y;
    // Offset of loop bbox centre vs. bar bbox centre in the un-centred SVG space:
    // loop spans x 2.21..24.30 (+bevel), y 6.0..29.74 (+bevel); bar spans x 2.0..7.8 (+bevel), y 15.36..19.53 (+bevel).
    const loopCx = (2.21 + 24.3) / 2;
    const loopCy = (6.0 + 29.74) / 2;
    const barCx = (2.0 + 7.8) / 2;
    const barCy = (15.36 + 19.53) / 2;
    const barOffsetX = (barCx - loopCx) * S;
    const barOffsetY = -(barCy - loopCy) * S;

    const sculpture = new THREE.Group();
    sculpture.position.set(0, TOP_TOP - 0.035 + loopH / 2, 0.0);
    sculpture.rotation.order = 'YXZ';
    sculpture.rotation.set(-0.1, -0.13, 0.025);
    scene.add(sculpture);

    const loopMesh = new THREE.Mesh(loopGeo, mintMat);
    loopMesh.castShadow = true;
    loopMesh.receiveShadow = true;
    sculpture.add(loopMesh);

    const barMesh = new THREE.Mesh(indigoBarGeo, indigoMat);
    barMesh.position.set(barOffsetX, barOffsetY, 0.05);
    barMesh.castShadow = true;
    barMesh.receiveShadow = true;
    sculpture.add(barMesh);

    // soft shadow on the invisible table under the plinth
    scene.add(makeBlob(8.2, 4.7, { opacity: 0.6, x: 0.28, z: 0.12 }));

    return { debug: { plaque: plaqueC } };
  },
};
