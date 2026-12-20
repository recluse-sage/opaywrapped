// Shared photographic studio: HDR light environment, direct lights, soft-shadow
// catcher, auto-framing and transparent WebP export.
import * as THREE from 'three';
import { createCanvas } from './textures.js';

/* ------------------------------------------------------------------ */
/* environment (PMREM)                                                 */
/* ------------------------------------------------------------------ */

function addPanel(env, { w, h, pos, color, intensity = 1, lookAt = [0, 0, 0] }) {
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  mat.color.set(color).multiplyScalar(intensity);
  mat.toneMapped = false;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
  env.add(mesh);
  return mesh;
}

/**
 * A dark indigo studio room with warm softboxes upper-left, a tall mint strip
 * on the right/back and a cool front fill. Baked once into a PMREM env map.
 */
export function createStudioEnvironment(renderer) {
  const env = new THREE.Scene();

  const shellMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  shellMat.color.setRGB(0.016, 0.012, 0.045);
  const shell = new THREE.Mesh(new THREE.BoxGeometry(46, 28, 46), shellMat);
  env.add(shell);

  // warm floor bounce
  const floorMat = new THREE.MeshBasicMaterial();
  floorMat.color.setRGB(0.11, 0.09, 0.075);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(34, 48), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -7;
  env.add(floor);

  // key softbox: large, warm, upper-left front
  addPanel(env, { w: 9.5, h: 7, pos: [-8.5, 8.8, 7.2], color: '#FFE7C2', intensity: 9.0, lookAt: [0, 0, 0] });
  // smaller bright core inside the key for crisp speculars
  addPanel(env, { w: 3.2, h: 2.4, pos: [-7.6, 8.0, 8.2], color: '#FFF4E2', intensity: 14.0, lookAt: [0, 0, 0] });
  // broad, dim, cool front fill so indigo lacquer never goes flat black
  addPanel(env, { w: 11, h: 6, pos: [2.6, 4.0, 12.5], color: '#DCE6FF', intensity: 1.7, lookAt: [0, 0.5, 0] });
  // soft front-right reflector: gives metals and clearcoat something bright to mirror
  addPanel(env, { w: 7.5, h: 4.2, pos: [5.0, 6.8, 13.5], color: '#FFF6EA', intensity: 3.4, lookAt: [0, 1, 0] });
  // low frontal bounce card (wide, soft)
  addPanel(env, { w: 9, h: 2.6, pos: [-0.5, 1.6, 13.5], color: '#F2F5FF', intensity: 1.7, lookAt: [0, 1, 0] });
  // overhead ceiling canopy: soft, wide light so upward-facing metal + ceramic stay golden
  addPanel(env, { w: 17, h: 11, pos: [0.6, 14.5, 0.8], color: '#FFF3DF', intensity: 2.7, lookAt: [0, 0, 0] });
  // back-top softbox: what horizontal top faces mirror when seen from the front camera
  addPanel(env, { w: 14, h: 5.5, pos: [0.8, 9.6, -11.5], color: '#FFF1DA', intensity: 3.2, lookAt: [0, 1, 0] });
  // overhead strip: long soft highlight for ceramic tops and bevels
  addPanel(env, { w: 12, h: 1.9, pos: [0.8, 12.2, -0.6], color: '#FFF4E0', intensity: 4.2, lookAt: [0, 0.5, 0] });
  // mint rim strip, tall, right/back
  addPanel(env, { w: 1.9, h: 11, pos: [10.2, 4.2, -7.6], color: '#2BE6B4', intensity: 9.0, lookAt: [0, 1.0, 0] });
  // second narrow mint kicker on the right front
  addPanel(env, { w: 1.3, h: 7, pos: [11.0, 2.4, 3.6], color: '#3FE9BF', intensity: 3.0, lookAt: [0, 1.0, 0] });
  // warm low strip on the left for subtle edge warmth
  addPanel(env, { w: 1.2, h: 6.5, pos: [-11.0, 2.2, -1.4], color: '#FFD39A', intensity: 3.0, lookAt: [0, 1.0, 0] });
  // warm left-front reflector: gives gold + glossy faces a bright mirror to catch
  addPanel(env, { w: 3.4, h: 4.8, pos: [-10.5, 4.4, 5.0], color: '#FFF1DC', intensity: 4.6, lookAt: [0, 1.0, 0] });
  // crisp small kicker upper-right front
  addPanel(env, { w: 2.4, h: 1.5, pos: [7.0, 9.0, 6.8], color: '#FFFFFF', intensity: 5.5, lookAt: [0, 0, 0] });

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(env, 0.032, 0.1, 90);
  const envTexture = target.texture;
  pmrem.dispose();

  env.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return envTexture;
}

/* ------------------------------------------------------------------ */
/* renderer                                                            */
/* ------------------------------------------------------------------ */

export function createRenderer() {
  const canvas = createCanvas(1400, 1400);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  return renderer;
}

/* ------------------------------------------------------------------ */
/* scene rig                                                           */
/* ------------------------------------------------------------------ */

/**
 * Adds lights + an invisible shadow-catching table to a scene.
 * Key: warm, upper-left. Rim: mint, right-back. Fill: soft cool front.
 */
export function rigScene(scene, studio, opts = {}) {
  scene.environment = studio.env;
  scene.environmentIntensity = opts.envIntensity ?? 0.95;
  scene.background = null;

  const key = new THREE.DirectionalLight(opts.keyColor ?? '#FFEBD2', opts.keyIntensity ?? 2.55);
  key.position.set(-4.7, 8.8, 5.6);
  key.target.position.set(0, 0.65, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const se = opts.shadowExtent ?? 5.4;
  key.shadow.camera.left = -se;
  key.shadow.camera.right = se;
  key.shadow.camera.top = se;
  key.shadow.camera.bottom = -se;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 30;
  key.shadow.radius = opts.shadowRadius ?? 7.5;
  key.shadow.blurSamples = 18;
  key.shadow.bias = opts.shadowBias ?? -0.00025;
  key.shadow.normalBias = opts.shadowNormalBias ?? 0.018;
  scene.add(key);
  scene.add(key.target);

  const rim = new THREE.DirectionalLight(opts.rimColor ?? '#48ECC0', opts.rimIntensity ?? 1.15);
  rim.position.set(6.0, 3.8, -5.2);
  rim.target.position.set(0, 0.8, 0);
  scene.add(rim);
  scene.add(rim.target);

  const fill = new THREE.DirectionalLight(opts.fillColor ?? '#DCE6FF', opts.fillIntensity ?? 0.32);
  fill.position.set(1.2, 3.2, 7.8);
  fill.target.position.set(0, 0.8, 0);
  scene.add(fill);
  scene.add(fill.target);

  // invisible table that only shows the cast shadow
  const groundMat = new THREE.ShadowMaterial({
    color: opts.shadowColor ?? 0x0b0626,
    opacity: opts.shadowOpacity ?? 0.55,
    transparent: true,
    depthWrite: false,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.receiveShadow = true;
  ground.renderOrder = 0;
  scene.add(ground);

  return { key, rim, fill, ground };
}

/* ------------------------------------------------------------------ */
/* pixel measurement                                                   */
/* ------------------------------------------------------------------ */

function measureCanvas(canvas, w, h, threshold) {
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, x1 = -1, y0 = h, y1 = -1, count = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = data[(y * w + x) * 4 + 3];
      if (a > threshold) {
        count++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x0, x1, y0, y1, count, w, h };
}

/** Full statistics on the final transparent frame. */
function finalStats(canvas, size, png) {
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0);
  const data = ctx.getImageData(0, 0, size, size).data;
  const box = (thr) => {
    let x0 = size, x1 = -1, y0 = size, y1 = -1;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (data[(y * size + x) * 4 + 3] > thr) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    return {
      left: +(x0 / size).toFixed(4),
      right: +((size - 1 - x1) / size).toFixed(4),
      top: +(y0 / size).toFixed(4),
      bottom: +((size - 1 - y1) / size).toFixed(4),
    };
  };
  let a24 = 0, a200 = 0, lum = 0, n = 0, maxA = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a > maxA) maxA = a;
    if (a > 24) a24++;
    if (a > 200) {
      a200++;
      lum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      n++;
    }
  }
  return {
    coverage: +(a24 / (size * size)).toFixed(4),
    solid: +(a200 / (size * size)).toFixed(4),
    meanLum: n ? +(lum / n / 255).toFixed(3) : 0,
    maxAlpha: maxA,
    marginsFaint: box(12),
    marginsSolid: box(96),
  };
}

/* ------------------------------------------------------------------ */
/* auto-framed render + export                                         */
/* ------------------------------------------------------------------ */

export async function renderAsset(renderer, studio, def, opts = {}) {
  const size = opts.size ?? 1400;
  const small = opts.small ?? Math.round(size * 0.5142857); // 720 for 1400
  const quality = opts.quality ?? 0.92;
  const smallQuality = opts.smallQuality ?? 0.88;
  const PREV = 360;

  const scene = new THREE.Scene();
  rigScene(scene, studio, def.lighting ?? {});
  const camera = new THREE.PerspectiveCamera(def.fov ?? 24, 1, 0.1, 140);
  camera.position.set(...def.camera);
  camera.lookAt(new THREE.Vector3(...(def.target ?? [0, 0, 0])));

  const built = (await def.build({ scene, camera, studio, renderer, THREE })) || {};
  if (built.camera) {
    camera.position.set(...built.camera.position);
    camera.lookAt(new THREE.Vector3(...(built.camera.target ?? def.target ?? [0, 0, 0])));
    if (built.camera.fov) camera.fov = built.camera.fov;
  }

  // --- projection-only auto framing (zoom + lens shift) ---
  let zoom = 1;
  let ox = 0; // NDC shift of the framing window (x)
  let oy = 0; // NDC shift of the framing window (y)
  const applyFraming = (s) => {
    camera.aspect = 1;
    camera.zoom = zoom;
    camera.setViewOffset(s, s, (ox * s) / 2, (oy * s) / 2, s, s);
    camera.updateProjectionMatrix();
  };

  const fitThr = def.framing?.threshold ?? 20;
  const targetNdc = (def.framing?.contentFraction ?? 0.84) * 2;

  renderer.setSize(PREV, PREV, false);
  const iterations = [];
  for (let it = 0; it < 6; it++) {
    applyFraming(PREV);
    renderer.render(scene, camera);
    const m = measureCanvas(renderer.domElement, PREV, PREV, fitThr);
    if (!m) break;
    const nx0 = ((m.x0 + 0.5) / PREV) * 2 - 1;
    const nx1 = ((m.x1 + 0.5) / PREV) * 2 - 1;
    const ny0 = 1 - ((m.y1 + 0.5) / PREV) * 2;
    const ny1 = 1 - ((m.y0 + 0.5) / PREV) * 2;
    const cx = (nx0 + nx1) / 2;
    const cy = (ny0 + ny1) / 2;
    const ew = nx1 - nx0;
    const eh = ny1 - ny0;
    const e = Math.max(ew, eh);
    iterations.push({ cx: +cx.toFixed(4), cy: +cy.toFixed(4), e: +e.toFixed(4), zoom: +zoom.toFixed(4) });
    ox += cx;
    oy += -cy;
    if (e > 0.02) zoom *= targetNdc / e;
    if (Math.abs(cx) < 0.003 && Math.abs(cy) < 0.003 && Math.abs(e - targetNdc) < 0.005) break;
  }

  // --- final render at full size ---
  renderer.setSize(size, size, false);
  applyFraming(size);
  renderer.render(scene, camera);

  const stats = finalStats(renderer.domElement, size, built.png);
  stats.iterations = iterations.length;
  stats.zoom = +zoom.toFixed(4);

  const webp = renderer.domElement.toDataURL('image/webp', quality);
  const rawPng = opts.rawPng ? renderer.domElement.toDataURL('image/png') : null;

  // small variant: downsample the final frame into a 2D canvas
  const sCanvas = createCanvas(small, small);
  const sctx = sCanvas.getContext('2d');
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(renderer.domElement, 0, 0, small, small);
  const webpSmall = sCanvas.toDataURL('image/webp', smallQuality);

  // free GPU resources tied to this scene (shared env/blob textures stay alive)
  scene.traverse((o) => {
    if (o.isMesh) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) m.dispose();
      }
    }
  });

  return { id: def.id, webp, webpSmall, rawPng, stats, debug: built.debug || null, size, small };
}
