import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Icon } from './Icon';
import { MUSIC_TRACKS, searchDeezerTracks, type MusicTrack } from '../lib/music';
import type { ThemeMusicController } from '../hooks/useThemeMusic';

interface MusicPickerProps {
  music: ThemeMusicController;
  disabled?: boolean;
  compact?: boolean;
  label?: string;
}

const CURATED_IDS = new Set(MUSIC_TRACKS.map((track) => track.id));

interface TrackRowProps {
  track: MusicTrack;
  indexLabel: string;
  music: ThemeMusicController;
  disabled: boolean;
}

function TrackRow({ track, indexLabel, music, disabled }: TrackRowProps) {
  const selected = music.trackId === track.id;
  const loading = music.loadingId === track.id;
  const playing = selected && music.playing;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={`music-track${selected ? ' is-selected' : ''}${playing ? ' is-playing' : ''}`}
      disabled={disabled}
      onClick={() => music.choose(track)}
      title={playing ? `Pause ${track.title}` : `Play ${track.title}`}
    >
      <span className="music-track__index" aria-hidden="true">
        {indexLabel}
      </span>
      <span className="music-track__copy">
        <strong>{track.title}</strong>
        <span>{track.artist}</span>
      </span>
      <span className="music-track__state" aria-hidden="true">
        {loading ? (
          <span className="music-picker__spinner" />
        ) : (
          <Icon name={playing ? 'pause' : 'play'} size={15} />
        )}
      </span>
      {playing ? (
        <span className="music-track__bars" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      ) : null}
    </button>
  );
}

/**
 * Soundtrack picker shared by the story's music modal and the recap video
 * panel. Five curated tracks are always one tap away, and the search box can
 * pull any track from Deezer's catalogue. Each plays its official 30-second
 * native preview when picked.
 */
export function MusicPicker({ music, disabled = false, compact = false, label = 'Theme music' }: MusicPickerProps) {
  const [query, setQuery] = useState('');
  const [searchedTerm, setSearchedTerm] = useState('');
  const [results, setResults] = useState<MusicTrack[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchSeqRef = useRef(0);

  const extraSelected = music.track && !CURATED_IDS.has(music.track.id) ? music.track : null;
  const trimmed = query.trim();
  const canSubmit = !disabled && !searching && trimmed.length >= 2;

  const runSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled || searching) return;
    if (trimmed.length < 2) {
      setSearchError('Type at least two characters to search Deezer.');
      return;
    }
    const seq = searchSeqRef.current + 1;
    searchSeqRef.current = seq;
    setSearching(true);
    setSearchError(null);
    setSearchedTerm(trimmed);
    setResults(null);
    try {
      const found = await searchDeezerTracks(trimmed);
      if (searchSeqRef.current !== seq) return;
      setResults(found);
    } catch {
      if (searchSeqRef.current !== seq) return;
      setSearchError('Couldn’t search Deezer — check your connection and try again.');
      setSearchedTerm('');
    } finally {
      if (searchSeqRef.current === seq) setSearching(false);
    }
  };

  const clearSearch = () => {
    searchSeqRef.current += 1;
    setQuery('');
    setSearchedTerm('');
    setResults(null);
    setSearchError(null);
    setSearching(false);
  };

  return (
    <div className={`music-picker${compact ? ' music-picker--compact' : ''}`}>
      <form className="music-search" role="search" onSubmit={(event) => void runSearch(event)}>
        <label className="music-search__box">
          <Icon name="search" size={16} />
          <span className="sr-only">Search Deezer for a song or artist</span>
          <input
            type="search"
            className="music-search__input"
            value={query}
            disabled={disabled}
            maxLength={80}
            autoComplete="off"
            spellCheck={false}
            placeholder="Search Deezer for a song or artist"
            aria-label="Search Deezer for a song or artist"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <button type="submit" className="music-search__submit" disabled={!canSubmit}>
          {searching ? 'Searching…' : 'Search'}
        </button>
      </form>

      {searchError ? (
        <p className="music-picker__note music-picker__note--error" role="alert">
          {searchError}
        </p>
      ) : null}

      <div className="music-picker__list" role="radiogroup" aria-label={label}>
        {extraSelected ? (
          <TrackRow track={extraSelected} indexLabel="★" music={music} disabled={disabled} />
        ) : null}
        {MUSIC_TRACKS.map((track, index) => (
          <TrackRow
            key={track.id}
            track={track}
            indexLabel={String(index + 1).padStart(2, '0')}
            music={music}
            disabled={disabled}
          />
        ))}
      </div>

      {results !== null || searching ? (
        <div className="music-results" aria-label={`Deezer search results for ${searchedTerm}`}>
          <div className="music-results__head">
            <span>{searching ? `Searching “${searchedTerm}”…` : `Deezer results for “${searchedTerm}”`}</span>
            <button type="button" className="music-results__clear" onClick={clearSearch} disabled={disabled}>
              Clear
            </button>
          </div>
          {results && results.length > 0 ? (
            <div className="music-picker__list" role="radiogroup" aria-label={`Deezer results for ${searchedTerm}`}>
              {results.map((track, index) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  indexLabel={String(index + 1).padStart(2, '0')}
                  music={music}
                  disabled={disabled}
                />
              ))}
            </div>
          ) : !searching ? (
            <p className="music-picker__note">No tracks with a preview found. Try another spelling or artist.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
