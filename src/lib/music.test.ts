import { describe, expect, it } from 'vitest';
import { getTrack, isMusicTrack, isTrackId, MUSIC_TRACKS, normalizeTrack } from './music';

describe('theme music catalogue', () => {
  it('offers five real, distinct tracks with Deezer preview ids', () => {
    expect(MUSIC_TRACKS).toHaveLength(5);
    expect(new Set(MUSIC_TRACKS.map((track) => track.id)).size).toBe(5);
    expect(new Set(MUSIC_TRACKS.map((track) => track.deezerId)).size).toBe(5);
    for (const track of MUSIC_TRACKS) {
      expect(track.title.length).toBeGreaterThan(2);
      expect(track.artist.length).toBeGreaterThan(2);
      expect(track.deezerId).toBeGreaterThan(0);
    }
    expect(MUSIC_TRACKS.map((track) => track.title)).toContain('Calm Down');
    expect(MUSIC_TRACKS.map((track) => track.title)).toContain('Essence');
  });

  it('validates stored ids and resolves tracks safely', () => {
    expect(isTrackId('rush')).toBe(true);
    expect(isTrackId('not-a-track')).toBe(false);
    expect(isTrackId(null)).toBe(false);
    expect(getTrack('rush')?.artist).toBe('Ayra Starr');
    expect(getTrack(null)).toBeUndefined();
  });

  it('accepts searched Deezer tracks and folds matching curated results back onto curated ids', () => {
    const searched = { id: 'deezer-4242', title: 'Some Song', artist: 'Some Artist', deezerId: 4242 };
    expect(isMusicTrack(searched)).toBe(true);
    expect(isMusicTrack({ id: 'x', title: 'x', artist: 'x', deezerId: 0 })).toBe(false);
    expect(isMusicTrack(null)).toBe(false);
    const rush = MUSIC_TRACKS.find((track) => track.id === 'rush')!;
    expect(normalizeTrack({ id: 'deezer-999', title: 'Rush', artist: 'Ayra Starr', deezerId: rush.deezerId })).toEqual(rush);
    expect(normalizeTrack(searched)).toEqual(searched);
  });
});
