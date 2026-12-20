import { describe, expect, it } from 'vitest';
import { getTrack, isMusicTrack, isTrackId, MUSIC_TRACKS, normalizeTrack } from './music';

describe('theme music catalogue', () => {
  it('has no bundled starter tracks, so music only comes from search', () => {
    expect(MUSIC_TRACKS).toHaveLength(0);
    expect(getTrack('calm-down')).toBeUndefined();
    expect(getTrack(null)).toBeUndefined();
    expect(isTrackId('rush')).toBe(false);
    expect(isTrackId('not-a-track')).toBe(false);
    expect(isTrackId(null)).toBe(false);
  });

  it('accepts searched Deezer tracks and keeps their ids', () => {
    const searched = { id: 'deezer-4242', title: 'Some Song', artist: 'Some Artist', deezerId: 4242 };
    expect(isMusicTrack(searched)).toBe(true);
    expect(isMusicTrack({ id: 'x', title: 'x', artist: 'x', deezerId: 0 })).toBe(false);
    expect(isMusicTrack(null)).toBe(false);
    expect(normalizeTrack(searched)).toEqual(searched);
  });
});
