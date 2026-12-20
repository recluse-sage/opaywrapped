import { describe, expect, it } from 'vitest';
import { analyzeStatement } from '../analyze';
import { BRAND } from '../brand';
import { buildDemoStatement } from '../parse';
import { MASKED_AMOUNT } from '../money';
import type { ShareOptions, SlideId } from '../types';
import { SHARE_FORMATS, SLIDE_TITLES, type ShareFormat } from './cards';
import { buildCaption, recapFileName, safeFileSlug, shareFileName, whatsappIntentUrl, xIntentUrl } from './export';
import { maskCopy, recipientPlaceholder, shareAmount, shareName } from './mask';

const statement = buildDemoStatement();
const analysis = analyzeStatement(statement);
const open: ShareOptions = { hideAmounts: false, hideNames: false };
const privateOptions: ShareOptions = { hideAmounts: true, hideNames: true };

describe('share formats', () => {
  it('uses the expected social dimensions', () => {
    const dimensions = Object.fromEntries(
      (Object.keys(SHARE_FORMATS) as ShareFormat[]).map((key) => [key, [SHARE_FORMATS[key].width, SHARE_FORMATS[key].height]]),
    );
    expect(dimensions).toEqual({
      portrait: [1080, 1350],
      square: [1080, 1080],
      story: [1080, 1920],
    });
  });

  it('has a human title for every slide', () => {
    const slides: SlideId[] = ['cover', 'overview', 'biggest', 'month', 'recipients', 'categories', 'active-day', 'fees', 'personality', 'observations', 'finale'];
    for (const slide of slides) {
      expect(SLIDE_TITLES[slide].length).toBeGreaterThan(2);
    }
  });
});

describe('file names', () => {
  it('slugifies labels safely', () => {
    expect(safeFileSlug('Jan – Dec 2026')).toBe('jan-dec-2026');
    expect(safeFileSlug('  ***  ')).toBe('');
    expect(safeFileSlug('a'.repeat(80)).length).toBe(48);
  });

  it('builds descriptive share and recap file names with privacy suffixes', () => {
    expect(shareFileName(statement, 'overview', 'portrait', open)).toBe('opay-wrapped-2026-overview-portrait.png');
    expect(shareFileName(statement, 'overview', 'story', privateOptions)).toBe(
      'opay-wrapped-2026-overview-story-no-amounts-no-names.png',
    );
    expect(shareFileName(statement, 'fees', 'square', { hideAmounts: true, hideNames: false })).toBe(
      'opay-wrapped-2026-fees-square-no-amounts.png',
    );
    expect(recapFileName(statement, open)).toBe('opay-wrapped-2026-recap.pdf');
    expect(recapFileName(statement, { hideAmounts: false, hideNames: true })).toBe('opay-wrapped-2026-recap-no-names.pdf');
  });
});

describe('masking', () => {
  it('masks Naira figures, recipient names and the account holder first name', () => {
    const raw = 'Adaeze sent ₦850,000 to Chinedu Okafor in Dec 2026.';
    const masked = maskCopy(raw, statement, analysis, privateOptions);
    expect(masked).not.toContain('Adaeze');
    expect(masked).not.toContain('Chinedu');
    expect(masked).not.toContain('850,000');
    expect(masked).toContain('You');
    expect(masked).toContain(MASKED_AMOUNT);
    expect(masked).toContain('2026');
  });

  it('leaves copy untouched when nothing is hidden', () => {
    const raw = 'Adaeze sent ₦850,000 to Chinedu Okafor.';
    expect(maskCopy(raw, statement, analysis, open)).toBe(raw);
  });

  it('only masks the dimension that is switched on', () => {
    const raw = 'Adaeze sent ₦850,000 to Chinedu Okafor.';
    const amountsOnly = maskCopy(raw, statement, analysis, { hideAmounts: true, hideNames: false });
    expect(amountsOnly).toContain('Adaeze');
    expect(amountsOnly).toContain('Chinedu Okafor');
    expect(amountsOnly).not.toContain('850,000');

    const namesOnly = maskCopy(raw, statement, analysis, { hideAmounts: false, hideNames: true });
    expect(namesOnly).not.toContain('Adaeze');
    expect(namesOnly).not.toContain('Chinedu');
    expect(namesOnly).toContain('₦850,000');
  });

  it('uses distinct placeholders for people and merchants', () => {
    const person = analysis.recipients.find((r) => r.kind === 'person');
    const merchant = analysis.recipients.find((r) => r.kind === 'merchant');
    expect(person).toBeDefined();
    expect(merchant).toBeDefined();
    expect(recipientPlaceholder(person!, 0)).toMatch(/person/i);
    expect(recipientPlaceholder(merchant!, 0)).toMatch(/spot|merchant|bill|suspect|stop/i);
  });

  it('masks share amounts and falls back to a generic placeholder name', () => {
    expect(shareAmount(123456, open)).toBe('₦123,456');
    expect(shareAmount(123456, { hideAmounts: true, hideNames: false })).toBe(MASKED_AMOUNT);
    expect(shareName('Chinedu Okafor', analysis.recipients[0], 0, privateOptions)).toBe(recipientPlaceholder(analysis.recipients[0], 0));
    expect(shareName('Chinedu Okafor', undefined, 0, privateOptions)).toBe('A favourite person');
    expect(shareName('Chinedu Okafor', analysis.recipients[0], 0, open)).toBe('Chinedu Okafor');
  });
});

describe('captions', () => {
  it('writes natural lowercase copy with only the website as credit', () => {
    const caption = buildCaption(statement, analysis, 'finale', open);
    expect(caption).toContain(BRAND.siteUrl);
    expect(caption).not.toContain('Selim Abdulsalam');
    expect(caption).not.toContain('money personality');
    expect(caption).not.toContain('—');
    expect(caption).toContain('sample demo');
    expect(caption).toContain('that is a wrap');
  });

  it('never leaks hidden amounts, names or the account holder when privacy is on', () => {
    for (const slide of Object.keys(SLIDE_TITLES) as SlideId[]) {
      const caption = buildCaption(statement, analysis, slide, privateOptions);
      expect(caption.length).toBeGreaterThan(40);
      expect(caption).not.toMatch(/₦\s?[\d,]/);
      expect(caption).not.toContain('Adaeze');
      expect(caption).not.toContain('Chinedu');
      expect(caption).not.toContain('Chinedu Okafor');
      expect(caption).toContain(BRAND.siteUrl);
    }
  });

  it('gives each slide a distinct caption', () => {
    const captions = (Object.keys(SLIDE_TITLES) as SlideId[]).map((slide) => buildCaption(statement, analysis, slide, open));
    expect(new Set(captions).size).toBe(captions.length);
  });
});

describe('platform intents', () => {
  it('encodes captions for X and WhatsApp', () => {
    const text = 'Hello ₦ & "quoted" #wrapped';
    const x = xIntentUrl(text);
    const wa = whatsappIntentUrl(text);
    expect(x.startsWith('https://twitter.com/intent/tweet?text=')).toBe(true);
    expect(wa.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(x.split('text=')[1])).toBe(text);
    expect(decodeURIComponent(wa.split('text=')[1])).toBe(text);
  });
});
