// Browser entry for the OPay Wrapped 3D still-life renderer.
// Bundled by scripts/render-assets.mjs with esbuild and executed inside headless Chromium.
import { loadFonts } from './render-assets/fonts.js';
import { createRenderer, createStudioEnvironment, renderAsset } from './render-assets/studio.js';
import { buildContactSheet } from './render-assets/sheet.js';
import { ASSETS } from './render-assets/index.js';

let state = null;

async function init() {
  if (state) return state.gpu;
  await loadFonts();
  const renderer = createRenderer();
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = {
    vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    version: gl.getParameter(gl.VERSION),
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
  };
  const env = createStudioEnvironment(renderer);
  state = { renderer, env, gpu };
  return gpu;
}

window.__RW = {
  ready: async () => {
    const gpu = await init();
    return { gpu, assets: ASSETS.map((a) => a.id) };
  },

  renderAsset: async (id, opts = {}) => {
    await init();
    const def = ASSETS.find((a) => a.id === id);
    if (!def) throw new Error(`Unknown asset: ${id}`);
    const t0 = performance.now();
    const res = await renderAsset(state.renderer, { env: state.env }, def, opts);
    const out = {
      id: res.id,
      webp: res.webp,
      webpSmall: res.webpSmall,
      stats: res.stats,
      size: res.size,
      small: res.small,
      rawPng: res.rawPng || null,
      ms: Math.round(performance.now() - t0),
    };
    if (opts.debugTextures && res.debug) {
      out.debug = {};
      for (const [k, cv] of Object.entries(res.debug)) out.debug[k] = cv.toDataURL('image/png');
    }
    return out;
  },

  contactSheet: async (payload) => {
    await init();
    return buildContactSheet(payload);
  },
};
