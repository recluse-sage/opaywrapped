import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';

const CHROMIUM = '/Users/selim/Applications/Agent Chromium.app/Contents/MacOS/Chromium';
const [, , url = 'http://127.0.0.1:5173/', name = 'landing', widthArg = '1440', heightArg = '1000', fullArg = '1'] = process.argv;
const width = Number(widthArg);
const height = Number(heightArg);
const fullPage = fullArg === '1';

const outDir = path.resolve(process.cwd(), 'qa-artifacts');
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROMIUM,
  headless: true,
  args: ['--disable-gpu', '--no-sandbox', '--hide-scrollbars'],
});
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(String(err)));
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
// Scroll through the page once so progressive reveals fire.
await page.evaluate(async () => {
  const step = Math.round(window.innerHeight * 0.8);
  for (let y = 0; y < document.body.scrollHeight; y += step) {
    window.scrollTo(0, y);
    await new Promise((resolve) => setTimeout(resolve, 70));
  }
  await new Promise((resolve) => setTimeout(resolve, 1500));
  window.scrollTo(0, 0);
  await new Promise((resolve) => setTimeout(resolve, 250));
});
const metrics = await page.evaluate(() => {
  const doc = document.documentElement;
  const overflow = [];
  const vw = doc.clientWidth;
  for (const el of document.querySelectorAll('body *')) {
    const style = getComputedStyle(el);
    if (style.position === 'fixed' || style.display === 'none' || style.visibility === 'hidden') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && (rect.right > vw + 1.5 || rect.left < -1.5)) {
      // Ignore intentionally clipped children of overflow-hidden containers.
      let clipped = false;
      let parent = el.parentElement;
      while (parent) {
        const ps = getComputedStyle(parent);
        if (/(hidden|clip|auto|scroll)/.test(ps.overflowX)) {
          clipped = true;
          break;
        }
        parent = parent.parentElement;
      }
      if (!clipped) {
        overflow.push({
          tag: el.tagName.toLowerCase(),
          cls: (el.getAttribute('class') || '').slice(0, 80),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
        });
      }
    }
  }
  return {
    scrollWidth: doc.scrollWidth,
    clientWidth: vw,
    scrollHeight: doc.scrollHeight,
    overflow: overflow.slice(0, 12),
    fonts: {
      display: getComputedStyle(document.querySelector('h1') || document.body).fontFamily,
    },
  };
});
const outPath = path.join(outDir, `${name}.png`);
await page.screenshot({ path: outPath, fullPage });
console.log(JSON.stringify({ outPath, width, height, fullPage, metrics, errors }, null, 2));
await browser.close();
