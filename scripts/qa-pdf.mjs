import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
const CHROMIUM = '/Users/selim/Applications/Agent Chromium.app/Contents/MacOS/Chromium';
const [, , pdfName, onlyArg = '', tag = 'pdf', widthArg = '620'] = process.argv;
const outDir = path.resolve(process.cwd(), 'qa-artifacts');
const browser = await chromium.launch({ executablePath: CHROMIUM, headless: true, args: ['--disable-gpu', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: Number(widthArg) + 40, height: 1000 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
const url = `http://127.0.0.1:5173/qa-artifacts/pdf-preview.html?file=${encodeURIComponent(pdfName)}&w=${widthArg}&only=${encodeURIComponent(onlyArg)}`;
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__pdfReady === true, null, { timeout: 60000 });
const meta = await page.evaluate(() => ({ meta: window.__pdfMeta, error: window.__pdfError }));
console.log(JSON.stringify(meta));
if (!meta.error) {
  const pages = await page.locator('canvas').evaluateAll((els) => els.map((e) => Number(e.dataset.page)));
  for (const n of pages) {
    const file = path.join(outDir, `${tag}-page-${String(n).padStart(2, '0')}.png`);
    await page.locator(`#page-${n}`).screenshot({ path: file });
    console.log('saved', file);
  }
}
await browser.close();
