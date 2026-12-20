import { describe, expect, it } from 'vitest';
import { analyticsSourceFrom, normalizeAnalyticsPath } from './analytics';

describe('analytics helpers', () => {
  it('normalizes only tracked pages', () => {
    expect(normalizeAnalyticsPath('/')).toBe('/');
    expect(normalizeAnalyticsPath('/index.html')).toBe('/');
    expect(normalizeAnalyticsPath('/support')).toBe('/support/');
    expect(normalizeAnalyticsPath('/support/')).toBe('/support/');
    expect(normalizeAnalyticsPath('/support/index.html')).toBe('/support/');
    expect(normalizeAnalyticsPath('/anything-else')).toBe('/');
  });

  it('uses utm_source first, then external referrer host', () => {
    expect(analyticsSourceFrom('?utm_source=WhatsApp', 'https://x.com/', 'opaywrapped.selimabdulsalam.com')).toBe('whatsapp');
    expect(analyticsSourceFrom('', 'https://www.instagram.com/post/1', 'opaywrapped.selimabdulsalam.com')).toBe('instagram.com');
    expect(analyticsSourceFrom('', 'https://opaywrapped.selimabdulsalam.com/support/', 'opaywrapped.selimabdulsalam.com')).toBeUndefined();
    expect(analyticsSourceFrom('', '', 'opaywrapped.selimabdulsalam.com')).toBeUndefined();
  });
});
