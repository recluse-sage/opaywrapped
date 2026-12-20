import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';

const CHROMIUM = '/Users/selim/Applications/Agent Chromium.app/Contents/MacOS/Chromium';
const BASE = process.env.QA_BASE || 'http://127.0.0.1:5173/';
const [, , widthArg = '1440', heightArg = '960', tag = 'desktop', mode = 'full'] = process.argv;
const width = Number(widthArg);
const height = Number(heightArg);
const isMobile = width < 600;

const outDir = path.resolve(process.cwd(), 'qa-artifacts');
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROMIUM,
  headless: true,
  args: ['--disable-gpu', '--no-sandbox'],
});
const context = await browser.newContext({
  viewport: { width, height },
  deviceScaleFactor: isMobile ? 2 : 1,
  hasTouch: isMobile,
  acceptDownloads: true,
});
await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
const page = await context.newPage();
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(`PAGEERROR ${err?.stack || err}`));
const log = (...args) => console.log(`[${tag}]`, ...args);
const wait = (ms) => page.waitForTimeout(ms);

async function shot(name, fullPage = false) {
  const file = path.join(outDir, `${tag}-${name}.png`);
  await page.screenshot({ path: file, fullPage });
  return file;
}

async function metrics(label) {
  const result = await page.evaluate(() => {
    const doc = document.documentElement;
    const vw = doc.clientWidth;
    const overflow = [];
    for (const el of document.querySelectorAll('body *')) {
      const style = getComputedStyle(el);
      if (style.position === 'fixed' || style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && (rect.right > vw + 1.5 || rect.left < -1.5)) {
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
            cls: (el.getAttribute('class') || '').slice(0, 70),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
          });
        }
      }
    }
    return {
      stage: document.body.dataset.stage,
      scrollWidth: doc.scrollWidth,
      clientWidth: vw,
      bodyScrollWidth: document.body.scrollWidth,
      overflow: overflow.slice(0, 8),
    };
  });
  if (result.scrollWidth > result.clientWidth + 1 || result.overflow.length) {
    log(`OVERFLOW @ ${label}:`, JSON.stringify(result));
  }
  return result;
}

async function clickText(text, opts = {}) {
  const loc = page.getByRole('button', { name: text, ...opts }).first();
  await loc.waitFor({ state: 'visible', timeout: 15000 });
  await loc.click();
}

const report = { tag, width, height, stages: {}, errors };

try {
  /* ---------------- Landing ---------------- */
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await wait(500);
  await shot('01-landing');
  report.stages.landing = await metrics('landing');

  /* ---------------- Demo → processing ---------------- */
  await clickText(/try the sample demo/i);
  await page.locator('.flow--processing').waitFor({ state: 'visible', timeout: 5000 });
  await wait(750);
  await shot('02-processing');
  await metrics('processing');

  /* ---------------- Validation ---------------- */
  const openBtn = page.getByRole('button', { name: /open my wrapped/i });
  await openBtn.waitFor({ state: 'visible', timeout: 15000 });
  await wait(300);
  await shot('03-validation');
  await shot('03-validation-full', true);
  report.stages.validation = await metrics('validation');

  /* ---------------- Story ---------------- */
  await openBtn.click();
  await page.locator('.story').waitFor({ state: 'visible', timeout: 8000 });
  await wait(650);
  const totalSegs = await page.locator('.story-progress__seg').count();
  report.chapterCount = totalSegs;
  for (let i = 0; i < totalSegs; i += 1) {
    if (i > 0) {
      await page.locator('.story-btn--next').click();
      await wait(650);
    }
    const heading = await page.locator('.story-header__where').innerText();
    log(`chapter ${i + 1}: ${heading.replace(/\s+/g, ' ')}`);
    await shot(`04-story-${String(i + 1).padStart(2, '0')}`);
    await metrics(`story-${i + 1}`);
  }

  /* ---------------- Share studio from story (card) ---------------- */
  await page.locator('.story-btn--share').click();
  const dialog = page.locator('dialog.studio[open]');
  await dialog.waitFor({ state: 'visible', timeout: 5000 });
  await wait(1400);
  await shot('05-studio-card');
  await metrics('studio-card');

  /* Render every slide in portrait / unmasked and catch any painter errors */
  const slideButtons = page.locator('.studio-slide');
  const slideCount = await slideButtons.count();
  report.slideCount = slideCount;
  const renderFailures = [];
  const renderAll = async (label) => {
    for (let i = 0; i < slideCount; i += 1) {
      await slideButtons.nth(i).click();
      await wait(120);
      await page.locator('.studio__stage[aria-busy="false"], .studio__stage:has(.studio__preview-error)').first().waitFor({ timeout: 25000 });
      await wait(140);
      const errLoc = page.locator('.studio__preview-error');
      if ((await errLoc.count()) > 0 && (await errLoc.first().isVisible())) {
        renderFailures.push({ label, i, text: (await errLoc.first().innerText()).slice(0, 200) });
      }
      await metrics(`studio-${label}-slide-${i + 1}`);
    }
  };
  await renderAll('portrait');
  await slideButtons.last().click();
  await wait(500);

  /* formats + privacy */
  await page.locator('.studio-format', { hasText: 'Square' }).click();
  await wait(900);
  await shot('06-studio-square');
  await page.locator('.studio-switch', { hasText: 'Hide amounts' }).click();
  await page.locator('.studio-switch', { hasText: 'Hide names' }).click();
  await wait(900);
  const maskedCaption = await page.locator('#studio-caption').inputValue();
  await shot('07-studio-square-masked');
  await page.locator('.studio-format', { hasText: 'Story' }).click();
  await wait(900);
  await shot('08-studio-story-masked');
  await renderAll('story-masked');
  await slideButtons.nth(1).click();
  await wait(900);
  await shot('09-studio-slide2');
  await slideButtons.last().click();
  await wait(800);
  report.renderFailures = renderFailures;
  if (renderFailures.length) log('RENDER FAILURES', JSON.stringify(renderFailures));
  if (isMobile) {
    await page.locator('.studio__panel').evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await wait(300);
    await shot('10-studio-panel-bottom');
    await page.locator('.studio__panel').evaluate((el) => el.scrollTo(0, 0));
  }

  /* download PNG */
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    page.getByRole('button', { name: /download png/i }).click(),
  ]);
  const pngName = download.suggestedFilename();
  const pngPath = path.join(outDir, `${tag}-${pngName}`);
  await download.saveAs(pngPath);
  report.png = { name: pngName, size: fs.statSync(pngPath).size };
  log('downloaded PNG', report.png);
  await wait(300);
  const statusAfterDownload = await page.locator('.studio-status').first().innerText();

  /* Escape closes dialog */
  await page.keyboard.press('Escape');
  await page.locator('dialog.studio').waitFor({ state: 'detached', timeout: 5000 });
  report.dialogClosedOnEscape = true;
  report.overflowAfterDialog = await page.evaluate(() => document.documentElement.style.overflow);
  report.maskedCaptionSnippet = maskedCaption.split('\n').slice(0, 3);
  report.statusAfterDownload = statusAfterDownload;

  /* ---------------- Back to summary ---------------- */
  await page.locator('.story-btn--next').click(); // last → Full summary
  await page.locator('.summary-page').waitFor({ state: 'visible', timeout: 8000 });
  await wait(600);
  await page.evaluate(async () => {
    const step = Math.round(window.innerHeight * 0.75);
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 70));
    }
    await new Promise((r) => setTimeout(r, 600));
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await wait(400);
  await shot('11-summary');
  await shot('11-summary-full', true);
  report.stages.summary = await metrics('summary');

  /* ---------------- Recap PDF via summary header ---------------- */
  const [recapDownload] = await Promise.all([
    page.waitForEvent('download', { timeout: 90000 }),
    page.locator('.summary-header__actions .btn--primary').click().then(async () => {
      await wait(500);
      if (isMobile) await shot('12-studio-recap-mobile');
      else await shot('12-studio-recap');
      await metrics('studio-recap');
      await page.locator('.studio-recap-btn').click();
    }),
  ]);
  const pdfName = recapDownload.suggestedFilename();
  const pdfPath = path.join(outDir, `${tag}-${pdfName}`);
  await recapDownload.saveAs(pdfPath);
  report.pdf = { name: pdfName, size: fs.statSync(pdfPath).size };
  log('downloaded PDF', report.pdf);
  await wait(600);
  await shot('13-studio-recap-done');
  await page.keyboard.press('Escape');
  await page.locator('dialog.studio').waitFor({ state: 'detached', timeout: 5000 });

  /* ---------------- Session resume + back to story ---------------- */
  /* Go home from summary, confirm resume banner, resume back to summary */
  const homeBtn = page.locator('.summary-footer button', { hasText: /home|start over|back to home/i }).first();
  report.summaryButtons = await page.locator('.summary-page button').allInnerTexts().then((t) => [...new Set(t.map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(-14));

  /* Author links audit */
  report.authorLinks = await page.evaluate(() =>
    [...document.querySelectorAll('a')]
      .filter((a) => /selim abdulsalam/i.test(a.textContent || '') || a.className.includes('author-'))
      .map((a) => ({ text: (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60), href: a.getAttribute('href'), target: a.getAttribute('target') })),
  );
} catch (error) {
  report.failure = String(error?.stack || error);
  await shot('99-failure').catch(() => undefined);
}

report.errors = errors;
const reportPath = path.join(outDir, `report-${tag}.json`);
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
log('report saved', reportPath);
log('errors:', JSON.stringify(errors.slice(0, 12), null, 2));
log('failure:', report.failure || 'none');
await browser.close();
process.exit(report.failure || errors.length ? 1 : 0);
