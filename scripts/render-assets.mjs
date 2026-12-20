#!/usr/bin/env node
/**
 * OPay Wrapped — 3D still-life asset renderer.
 *
 *   npm run render:3d            # render all five objects (1400px + 720px WebP)
 *   node scripts/render-assets.mjs --only=card,coins --debug-textures
 *
 * What it does
 *   1. bundles scripts/render-assets-entry.js (Three.js + brand fonts) with esbuild
 *   2. runs it in headless Chromium (dedicated "Agent Chromium" build, never Chrome)
 *   3. renders each scene through WebGL on a transparent canvas, auto-framed so the
 *      object + its soft shadow sit centred with a clear margin (~8-10%)
 *   4. writes transparent WebP files to src/assets/renders/ and validates them
 *   5. writes a review contact sheet to _research/renders-contact.png
 *
 * Options
 *   --only=card,receipt,...     render a subset
 *   --gl=auto|hardware|swiftshader   WebGL backend (default auto: hardware if a real
 *                               GPU is available, otherwise SwiftShader flags)
 *   --size=1400                 main square size (small variant = size * 720 / 1400)
 *   --debug-textures            also dump flat print textures (PNG) to the debug dir
 *   --raw-png                   also dump the raw WebGL frame as PNG to the debug dir
 *   --no-contact                skip the contact sheet
 *   --no-write                  render + validate without touching output files
 *
 * Env
 *   CHROMIUM_PATH               override browser binary (defaults to Agent Chromium)
 *   RENDER_GL                   default --gl mode
 *   RENDER_DEBUG_DIR            where --debug-textures / --raw-png write PNGs
 */
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ENTRY = path.join(__dirname, 'render-assets-entry.js');
const OUT_DIR = path.join(ROOT, 'src', 'assets', 'renders');
const CONTACT_PATH = path.join(ROOT, '_research', 'renders-contact.png');

const CHROMIUM_PATH =
  process.env.CHROMIUM_PATH || '/Users/selim/Applications/Agent Chromium.app/Contents/MacOS/Chromium';

const ASSET_META = [
  { id: 'card', label: 'Debit card' },
  { id: 'receipt', label: 'Curled receipt' },
  { id: 'coins', label: 'Naira coin stacks' },
  { id: 'loop', label: 'Loop sculpture' },
  { id: 'thankyou', label: 'Thank-you envelope' },
];

/* ------------------------------------------------------------------ */
/* args                                                                */
/* ------------------------------------------------------------------ */

function parseArgs(argv) {
  const opts = {
    only: null,
    gl: process.env.RENDER_GL || 'auto',
    size: 1400,
    debugTextures: !!process.env.RENDER_DEBUG_TEXTURES,
    rawPng: !!process.env.RENDER_RAW_PNG,
    contact: true,
    write: true,
  };
  for (const a of argv) {
    if (a.startsWith('--only=')) opts.only = a.slice(7).split(',').map((s) => s.trim()).filter(Boolean);
    else if (a.startsWith('--gl=')) opts.gl = a.slice(5);
    else if (a.startsWith('--size=')) opts.size = Number(a.slice(7));
    else if (a === '--debug-textures') opts.debugTextures = true;
    else if (a === '--raw-png') opts.rawPng = true;
    else if (a === '--no-contact') opts.contact = false;
    else if (a === '--no-write') opts.write = false;
    else if (a === '--help' || a === '-h') {
      console.log(
        'usage: node scripts/render-assets.mjs [--only=card,receipt,...] [--gl=auto|hardware|swiftshader] [--size=1400] [--debug-textures] [--raw-png] [--no-contact] [--no-write]'
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${a}`);
    }
  }
  if (!['auto', 'hardware', 'swiftshader'].includes(opts.gl)) throw new Error(`Unknown --gl mode: ${opts.gl}`);
  if (!Number.isFinite(opts.size) || opts.size < 400 || opts.size > 3000) throw new Error('--size must be 400..3000');
  return opts;
}

/* ------------------------------------------------------------------ */
/* webp header reader                                                  */
/* ------------------------------------------------------------------ */

function webpInfo(buf) {
  if (buf.length < 30 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const info = { width: 0, height: 0, alpha: false, chunks: [] };
  let off = 12;
  while (off + 8 <= buf.length) {
    const fourcc = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    info.chunks.push(fourcc.trim());
    if (fourcc === 'VP8X' && off + 18 <= buf.length) {
      info.alpha = (buf[off + 8] & 0x10) !== 0;
      info.width = 1 + buf.readUIntLE(off + 12, 3);
      info.height = 1 + buf.readUIntLE(off + 15, 3);
    } else if (fourcc === 'ALPH') {
      info.alpha = true;
    } else if (fourcc === 'VP8 ' && off + 26 <= buf.length && !info.width) {
      info.width = buf.readUInt16LE(off + 14) & 0x3fff;
      info.height = buf.readUInt16LE(off + 16) & 0x3fff;
      info.alpha = info.chunks.includes('ALPH');
    } else if (fourcc === 'VP8L' && off + 20 <= buf.length && !info.width) {
      const b0 = buf.readUInt32LE(off + 9);
      const b1 = buf.readUInt8(off + 13);
      info.width = ((b0 >> 8) & 0x3fff) + 1;
      info.height = (((b0 >> 22) & 0x3ff) | ((b1 & 0x0f) << 10)) + 1;
      info.alpha = ((b1 >> 4) & 1) === 1;
    }
    off += 8 + size + (size & 1);
  }
  return info;
}

function decodeDataUrl(url) {
  const m = /^data:([^;]+);base64,(.*)$/s.exec(url);
  if (!m) throw new Error('Expected a base64 data URL');
  return { mime: m[1], buffer: Buffer.from(m[2], 'base64') };
}

function fmtBytes(n) {
  if (n > 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
  return `${(n / 1024).toFixed(1)} KB`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ */
/* browser session                                                     */
/* ------------------------------------------------------------------ */

const isSoftwareRenderer = (s) => /swiftshader|llvmpipe|software|basic render/i.test(s || '');

async function openSession(mode, bundleText) {
  const args = ['--hide-scrollbars', '--force-color-profile=srgb', '--disable-lcd-text', '--no-first-run', '--mute-audio'];
  if (mode === 'swiftshader') {
    args.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist');
  } else {
    args.push('--ignore-gpu-blocklist');
  }
  const browser = await chromium.launch({ executablePath: CHROMIUM_PATH, headless: true, args });
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1500 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (err) => {
      errors.push(err.message);
      console.error('[pageerror]', err.message);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.type() === 'warning') {
        const t = msg.text();
        if (!/GPU stall|GL Driver Message|Automatic fallback to software|deprecated/i.test(t)) {
          console.error(`[page:${msg.type()}]`, t);
        }
      }
    });
    await page.setContent(
      `<!doctype html><html><head><meta charset="utf-8"><title>OPay Wrapped — 3D renders</title><style>html,body{margin:0;background:#0e0a24}</style></head><body><script>${bundleText}</script></body></html>`,
      { waitUntil: 'load', timeout: 180000 }
    );
    const info = await page.evaluate(() => window.__RW.ready());
    return { browser, page, info, mode, errors };
  } catch (err) {
    await browser.close().catch(() => {});
    throw err;
  }
}

/* ------------------------------------------------------------------ */
/* main                                                                */
/* ------------------------------------------------------------------ */

const opts = parseArgs(process.argv.slice(2));
const selected = ASSET_META.filter((m) => !opts.only || opts.only.includes(m.id));
if (!selected.length) throw new Error('No matching assets for --only');

if (!(await fs.stat(CHROMIUM_PATH).catch(() => null))) {
  throw new Error(`Dedicated Chromium not found at ${CHROMIUM_PATH}. Set CHROMIUM_PATH.`);
}

console.log('› bundling entry with esbuild…');
const bundled = await build({
  entryPoints: [ENTRY],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['chrome124'],
  write: false,
  loader: { '.woff2': 'dataurl' },
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'warning',
});
const bundleText = bundled.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

console.log(`› launching Agent Chromium (gl=${opts.gl})…`);
let session = null;
if (opts.gl === 'auto') {
  try {
    session = await openSession('hardware', bundleText);
    if (isSoftwareRenderer(session.info.gpu.renderer)) {
      console.log('  no hardware GPU detected — switching to SwiftShader');
      await session.browser.close();
      session = null;
    }
  } catch (err) {
    console.log(`  hardware GL unavailable (${String(err.message || err).split('\n')[0]}) — switching to SwiftShader`);
    session = null;
  }
  if (!session) session = await openSession('swiftshader', bundleText);
} else {
  session = await openSession(opts.gl, bundleText);
}

const { browser, page, info } = session;
const failures = [];
const results = new Map();

try {
  console.log(`  WebGL: ${info.gpu.renderer}`);
  console.log(`  version: ${info.gpu.version} · max texture ${info.gpu.maxTextureSize}px`);

  if (opts.write) await fs.mkdir(OUT_DIR, { recursive: true });

  if (opts.debugTextures || opts.rawPng) {
    opts.debugDir = process.env.RENDER_DEBUG_DIR || path.join(os.tmpdir(), 'opay-wrapped-render-debug');
    await fs.mkdir(opts.debugDir, { recursive: true });
    console.log(`› debug output → ${opts.debugDir}`);
  }

  const summary = [];
  for (const meta of selected) {
    process.stdout.write(`› rendering ${meta.id} (${meta.label})… `);
    const res = await page.evaluate(
      ([id, o]) => window.__RW.renderAsset(id, o),
      [meta.id, { size: opts.size, debugTextures: opts.debugTextures, rawPng: opts.rawPng }]
    );
    results.set(meta.id, res);
    if (res.rawPng) {
      await fs.writeFile(path.join(opts.debugDir, `${meta.id}-raw.png`), decodeDataUrl(res.rawPng).buffer);
    }

    const main = decodeDataUrl(res.webp);
    const small = decodeDataUrl(res.webpSmall);
    const expectedSmall = Math.round((opts.size * 720) / 1400);

    if (opts.write) {
      await fs.writeFile(path.join(OUT_DIR, `${meta.id}.webp`), main.buffer);
      await fs.writeFile(path.join(OUT_DIR, `${meta.id}-sm.webp`), small.buffer);
    }
    if (res.debug) {
      for (const [name, url] of Object.entries(res.debug)) {
        await fs.writeFile(path.join(opts.debugDir, `${meta.id}-${name}.png`), decodeDataUrl(url).buffer);
      }
    }

    const mainInfo = webpInfo(main.buffer);
    const smallInfo = webpInfo(small.buffer);

    // --- validation ---
    const problems = [];
    if (!mainInfo || mainInfo.width !== opts.size || mainInfo.height !== opts.size) {
      problems.push(`main webp is not ${opts.size}x${opts.size} (${mainInfo ? mainInfo.width + 'x' + mainInfo.height : 'unreadable'})`);
    }
    if (!mainInfo || !mainInfo.alpha) problems.push('main webp has no alpha channel');
    if (!smallInfo || smallInfo.width !== expectedSmall || smallInfo.height !== expectedSmall) {
      problems.push(`small webp is not ${expectedSmall}x${expectedSmall}`);
    }
    if (!smallInfo || !smallInfo.alpha) problems.push('small webp has no alpha channel');
    if (main.buffer.length < 18000) problems.push(`main webp suspiciously small (${main.buffer.length} B)`);
    if (small.buffer.length < 8000) problems.push(`small webp suspiciously small (${small.buffer.length} B)`);
    const st = res.stats;
    if (st.maxAlpha < 250) problems.push(`no opaque pixels (max alpha ${st.maxAlpha})`);
    if (st.coverage < 0.05) problems.push(`render looks almost empty (coverage ${st.coverage})`);
    if (st.coverage > 0.8) problems.push(`render looks almost full (coverage ${st.coverage})`);
    const mf = st.marginsFaint;
    if (Math.min(mf.left, mf.right, mf.top, mf.bottom) < 0.015) problems.push('content nearly touches the canvas edge');

    for (const p of problems) failures.push(`${meta.id}: ${p}`);

    summary.push({ meta, res, mainInfo, smallInfo, mainLen: main.buffer.length, smallLen: small.buffer.length, problems });
    console.log(
      `${res.ms} ms · ${(st.coverage * 100).toFixed(1)}% covered · margins(faint) L${(mf.left * 100).toFixed(1)} R${(mf.right * 100).toFixed(1)} T${(mf.top * 100).toFixed(1)} B${(mf.bottom * 100).toFixed(1)}%` +
        (problems.length ? `  ✗ ${problems.join('; ')}` : '  ✓')
    );
  }

  // --- contact sheet ---
  if (opts.contact && opts.write && results.size > 0) {
    const items = ASSET_META.filter((m) => results.has(m.id)).map((m) => {
      const r = results.get(m.id);
      return { id: m.id, title: `${m.id}.webp — ${m.label}`, short: `${m.id}.webp — ${m.label}`, webp: r.webp, stats: r.stats };
    });
    const card = results.get('card');
    const payload = {
      items,
      detail:
        card && results.size === ASSET_META.length
          ? { webp: card.webpSmall, title: 'card-sm.webp — 720px small variant', meta: '720 \u00D7 720 \u00B7 q0.88', crop: null }
          : null,
    };
    const sheetUrl = await page.evaluate((p) => window.__RW.contactSheet(p), payload);
    await fs.mkdir(path.dirname(CONTACT_PATH), { recursive: true });
    await fs.writeFile(CONTACT_PATH, decodeDataUrl(sheetUrl).buffer);
    console.log(`› contact sheet → ${path.relative(ROOT, CONTACT_PATH)}`);
  }

  // --- report ---
  console.log('\nOutput files');
  console.log('────────────');
  for (const s of summary) {
    console.log(
      `  ${s.meta.id}.webp      ${s.mainInfo?.width}x${s.mainInfo?.height}  alpha=${s.mainInfo?.alpha}  ${fmtBytes(s.mainLen)}  (${s.res.stats.zoom}x fit)`
    );
    console.log(`  ${s.meta.id}-sm.webp   ${s.smallInfo?.width}x${s.smallInfo?.height}  alpha=${s.smallInfo?.alpha}  ${fmtBytes(s.smallLen)}`);
  }
  if (failures.length) {
    console.error('\nValidation failed:');
    for (const f of failures) console.error('  ✗ ' + f);
    process.exitCode = 1;
  } else {
    console.log('\nAll assets validated ✓');
  }
} finally {
  await browser.close().catch(() => {});
  // give the headless browser a beat to release its profile lock before exiting
  await sleep(80);
}
