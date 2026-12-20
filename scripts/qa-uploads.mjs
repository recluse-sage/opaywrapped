import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';

const CHROMIUM = '/Users/selim/Applications/Agent Chromium.app/Contents/MacOS/Chromium';
const BASE = process.env.QA_BASE || 'http://127.0.0.1:5173/';
const root = process.cwd();
const outDir = path.join(root, 'qa-artifacts');
fs.mkdirSync(outDir, { recursive: true });
const tmpDir = path.join(outDir, 'tmp-uploads');
fs.mkdirSync(tmpDir, { recursive: true });

const fixtures = {
  csv: path.join(root, 'fixtures/opay-wrapped-demo-2026.csv'),
  xlsx: path.join(root, 'fixtures/opay-wrapped-demo-2026.xlsx'),
  pdf: path.join(root, 'fixtures/opay-wrapped-demo-2026.pdf'),
};
const empty = path.join(tmpDir, 'empty.csv');
fs.writeFileSync(empty, '');
const txt = path.join(tmpDir, 'notes.txt');
fs.writeFileSync(txt, 'not a statement');
const garbageCsv = path.join(tmpDir, 'garbage.csv');
fs.writeFileSync(garbageCsv, 'hello,world\nfoo,bar\n');
const badPdf = path.join(tmpDir, 'broken.pdf');
fs.writeFileSync(badPdf, '%PDF-1.4\nthis is not really a pdf\n');

const browser = await chromium.launch({
  executablePath: CHROMIUM,
  headless: true,
  args: ['--disable-gpu', '--no-sandbox'],
});

const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

async function newPage(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return { context, page, errors };
}

async function upload(page, file) {
  await page.locator('input[type="file"]').setInputFiles(file);
}

/* ---------------- 1. CSV / XLSX / PDF uploads ---------------- */
for (const [key, file] of Object.entries(fixtures)) {
  const { context, page, errors } = await newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await upload(page, file);
  await page.locator('.flow--check').waitFor({ state: 'visible', timeout: 30000 });
  const heading = (await page.locator('.check__copy h1').innerText()).replace(/\s+/g, ' ').trim();
  const slipStatus = (await page.locator('.check-slip__top span').last().innerText()).trim();
  const fileLabel = (await page.locator('.check-slip dd').first().innerText()).replace(/\s+/g, ' ').trim();
  await page.locator('.check__actions .btn--primary').click();
  await page.locator('.story').waitFor({ state: 'visible', timeout: 8000 });
  await page.waitForTimeout(700);
  const storyWhere = (await page.locator('.story-header__where').innerText()).replace(/\s+/g, ' ').trim();
  await page.screenshot({ path: path.join(outDir, `upload-${key}-story.png`) });
  check(`upload ${key}: validation`, /checks out|ready|line up/i.test(heading), `${heading} | ${slipStatus} | ${fileLabel}`);
  check(`upload ${key}: story opens`, /01 \/|01\//.test(storyWhere.replace(/\s+/g, ' ')) || storyWhere.includes('COVER'), storyWhere);
  check(`upload ${key}: no console errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await context.close();
}

/* ---------------- 2. Inline upload errors on landing ---------------- */
{
  const { context, page, errors } = await newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await upload(page, txt);
  await page.locator('.upload-error').waitFor({ state: 'visible', timeout: 5000 });
  const title = (await page.locator('.upload-error h3').innerText()).trim();
  check('unsupported .txt → inline error', /not a statement we can read/i.test(title), title);
  await page.locator('.upload-error .btn').click(); // opens file chooser — close instead
  await page.keyboard.press('Escape').catch(() => undefined);
  /* empty file */
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await upload(page, empty);
  await page.locator('.upload-error').waitFor({ state: 'visible', timeout: 5000 });
  const emptyTitle = (await page.locator('.upload-error h3').innerText()).trim();
  check('empty .csv → inline error', /empty/i.test(emptyTitle), emptyTitle);
  await page.screenshot({ path: path.join(outDir, 'upload-empty-error.png') });
  /* dismiss */
  await page.locator('.upload-error .text-link').click();
  await page.waitForTimeout(200);
  check('dismiss clears inline error', (await page.locator('.upload-error').count()) === 0);
  check('inline errors: no console errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await context.close();
}

/* ---------------- 3. Parse failures → ErrorScreen ---------------- */
for (const [label, file] of [
  ['garbage csv', garbageCsv],
  ['broken pdf', badPdf],
]) {
  const { context, page, errors } = await newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await upload(page, file);
  try {
    await page.locator('.flow--error').waitFor({ state: 'visible', timeout: 20000 });
    const title = (await page.locator('.error-screen h1').innerText()).trim();
    const fileShown = (await page.locator('.error-screen__file').innerText()).trim();
    await page.screenshot({ path: path.join(outDir, `error-${label.replace(/\s+/g, '-')}.png`) });
    check(`${label} → error screen`, title.length > 4, `${title} | ${fileShown}`);
    /* "Try another file" returns to landing with upload in view */
    await page.locator('.error-screen__actions .btn--primary').click();
    await page.locator('.site-header').waitFor({ state: 'visible', timeout: 5000 });
    const stage = await page.evaluate(() => document.body.dataset.stage);
    check(`${label}: back to landing`, stage === 'landing', `stage=${stage}`);
  } catch (error) {
    check(`${label} → error screen`, false, String(error).slice(0, 200));
  }
  check(`${label}: no console errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await context.close();
}

/* ---------------- 4. Cancel processing ---------------- */
{
  const { context, page, errors } = await newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /try the sample demo/i }).first().click();
  await page.locator('.flow--processing').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(500);
  await page.locator('.flow--processing .text-link').click();
  await page.locator('.site-header').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(2600);
  const stage = await page.evaluate(() => document.body.dataset.stage);
  const stillLanding = await page.locator('.site-header').isVisible();
  check('cancel processing returns to landing and stays', stage === 'landing' && stillLanding, `stage=${stage}`);
  check('cancel processing: no console errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await context.close();
}

/* ---------------- 5. Keyboard, focus, dialog, resume ---------------- */
{
  const { context, page, errors } = await newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /try the sample demo/i }).first().click();
  const openBtn = page.getByRole('button', { name: /open my wrapped/i });
  await openBtn.waitFor({ state: 'visible', timeout: 15000 });
  /* Validation → Home → landing shows resume banner */
  await page.locator('.flow__bar--light .flow__icon-btn').click();
  await page.locator('.site-header').waitFor({ state: 'visible' });
  const resumeBanner = await page.locator('.session-banner').isVisible();
  check('validation → home shows session banner', resumeBanner);
  await page.locator('.session-banner .btn').click();
  await openBtn.waitFor({ state: 'visible', timeout: 5000 });
  check('session resume returns to validation', await openBtn.isVisible());

  await openBtn.click();
  await page.locator('.story').waitFor({ state: 'visible' });
  await page.waitForTimeout(600);
  /* Arrow keys advance chapters */
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(600);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(650);
  let where = (await page.locator('.story-header__where').innerText()).replace(/\s+/g, ' ');
  check('ArrowRight advances chapters', where.includes('03') && /MAIN CHARACTER/i.test(where), where);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(650);
  where = (await page.locator('.story-header__where').innerText()).replace(/\s+/g, ' ');
  check('ArrowLeft goes back', where.includes('02'), where);

  /* Open share studio with keyboard: focus share, Enter */
  await page.locator('.story-btn--share').focus();
  await page.keyboard.press('Enter');
  const dialog = page.locator('dialog.studio[open]');
  await dialog.waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(900);
  const focusInDialog = await page.evaluate(() => Boolean(document.activeElement?.closest('dialog.studio')));
  check('studio opens with focus inside dialog', focusInDialog);
  /* Tab 25 times, focus must stay inside dialog */
  let escaped = false;
  for (let i = 0; i < 25; i += 1) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() => Boolean(document.activeElement?.closest('dialog.studio')));
    if (!inside) escaped = true;
  }
  check('focus stays trapped inside studio while tabbing', !escaped);
  /* Keyboard format change: focus Square radio then Space */
  await page.locator('input[name="share-format"][value="square"]').focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(900);
  const squareSelected = await page.locator('input[name="share-format"][value="square"]').isChecked();
  check('keyboard selects Square format', squareSelected);
  await page.screenshot({ path: path.join(outDir, 'kbd-studio-square.png') });
  /* Escape closes and returns focus to trigger */
  await page.keyboard.press('Escape');
  await page.locator('dialog.studio').waitFor({ state: 'detached', timeout: 5000 });
  const focusAfter = await page.evaluate(() => (document.activeElement?.getAttribute('class') || document.activeElement?.tagName || '').toString());
  check('Escape closes dialog and restores focus to share button', /story-btn--share/.test(focusAfter), focusAfter);
  const htmlOverflow = await page.evaluate(() => document.documentElement.style.overflow);
  check('scroll lock released after dialog close', htmlOverflow === '', JSON.stringify(htmlOverflow));

  /* Exit mid-story → landing shows Resume; resume restores chapter 2 */
  await page.getByRole('button', { name: /exit wrapped and go back/i }).click();
  await page.locator('.site-header').waitFor({ state: 'visible' });
  const headerResume = page.locator('.site-header .btn--primary');
  const headerResumeText = (await headerResume.innerText()).replace(/\s+/g, ' ').trim();
  check('story exit → landing header Resume button', /resume wrapped/i.test(headerResumeText), headerResumeText);
  await headerResume.click();
  await page.locator('.story').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(700);
  where = (await page.locator('.story-header__where').innerText()).replace(/\s+/g, ' ');
  check('resume restores the chapter you left', where.includes('02'), where);

  /* Summary → Start over → resume returns to summary */
  await page.locator('.story-pill').click();
  await page.locator('.summary-page').waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  const startOver = page.getByRole('button', { name: /start over with another statement/i }).first();
  await startOver.scrollIntoViewIfNeeded();
  await startOver.click();
  await page.locator('.site-header').waitFor({ state: 'visible' });
  await page.locator('.site-header .btn--primary').click();
  await page.locator('.summary-page').waitFor({ state: 'visible', timeout: 5000 });
  check('resume from summary returns to summary', await page.locator('.summary-page').isVisible());
  check('keyboard/resume flow: no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

/* ---------------- 6. Reduced motion ---------------- */
{
  const { context, page, errors } = await newPage({ reducedMotion: 'reduce' });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /try the sample demo/i }).first().click();
  const openBtn = page.getByRole('button', { name: /open my wrapped/i });
  await openBtn.waitFor({ state: 'visible', timeout: 15000 });
  await openBtn.click();
  await page.locator('.story').waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(200);
  const where = (await page.locator('.story-header__where').innerText()).replace(/\s+/g, ' ');
  await page.locator('.story-btn--share').click();
  await page.locator('dialog.studio[open]').waitFor({ state: 'visible' });
  await page.waitForTimeout(1200);
  const previewReady = await page.locator('.studio__preview img').isVisible();
  await page.keyboard.press('Escape');
  await page.locator('dialog.studio').waitFor({ state: 'detached' });
  check('reduced motion: story + studio work', where.includes('02') && previewReady, where);
  check('reduced motion: no console errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await context.close();
}

/* ---------------- 7. Mobile touch swipe (emulated) ---------------- */
{
  const { context, page, errors } = await newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /try the sample demo/i }).first().click();
  const openBtn = page.getByRole('button', { name: /open my wrapped/i });
  await openBtn.waitFor({ state: 'visible', timeout: 15000 });
  await openBtn.click();
  await page.locator('.story').waitFor({ state: 'visible' });
  await page.waitForTimeout(500);
  /* Synthesize pointer events for a left swipe */
  await page.evaluate(() => {
    const vp = document.querySelector('.story__viewport');
    const make = (type, x) => new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: 400, bubbles: true });
    vp.dispatchEvent(make('pointerdown', 320));
    vp.dispatchEvent(make('pointerup', 120));
  });
  await page.waitForTimeout(700);
  const where = (await page.locator('.story-header__where').innerText()).replace(/\s+/g, ' ');
  check('touch swipe advances chapter', where.includes('02'), where);
  check('mobile swipe: no console errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await context.close();
}

await browser.close();
const failed = results.filter((r) => !r.pass);
fs.writeFileSync(path.join(outDir, 'report-uploads.json'), JSON.stringify({ results, failed: failed.length }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:', failed.map((f) => f.name).join('; '));
  process.exit(1);
}
