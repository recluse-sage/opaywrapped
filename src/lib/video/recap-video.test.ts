import { describe, expect, it } from 'vitest';
import type { ShareOptions, Statement } from '../types';
import { recapVideoDurationMs, recapVideoFileName, VIDEO_FORMATS, VIDEO_FORMAT_ORDER } from './recap-video';

const statement = { period: { yearLabel: '2026' } } as unknown as Statement;

describe('recap video', () => {
  it('offers phone portrait and laptop landscape framings', () => {
    expect(VIDEO_FORMAT_ORDER).toEqual(['portrait', 'landscape']);
    expect(VIDEO_FORMATS.portrait).toMatchObject({ width: 1080, height: 1920, ratio: '9:16', label: 'Mobile' });
    expect(VIDEO_FORMATS.landscape).toMatchObject({ width: 1920, height: 1080, ratio: '16:9', label: 'Laptop' });
  });

  it('plans a roughly one-minute reel for a full statement', () => {
    const full = recapVideoDurationMs(11);
    expect(full).toBeGreaterThanOrEqual(54000);
    expect(full).toBeLessThanOrEqual(60000);
    const short = recapVideoDurationMs(4);
    expect(short).toBeLessThan(full);
    expect(short).toBeGreaterThanOrEqual(15000);
  });

  it('names files clearly and mirrors privacy options', () => {
    const plain: ShareOptions = { hideAmounts: false, hideNames: false };
    const masked: ShareOptions = { hideAmounts: true, hideNames: true };
    expect(recapVideoFileName(statement, 'portrait', plain, 'mp4')).toBe('opay-wrapped-2026-recap-video-portrait.mp4');
    expect(recapVideoFileName(statement, 'landscape', masked, 'webm')).toBe(
      'opay-wrapped-2026-recap-video-landscape-no-amounts-no-names.webm',
    );
  });
});
