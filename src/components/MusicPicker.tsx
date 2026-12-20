import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { searchDeezerTracks, type MusicTrack } from '../lib/music';
import type { ThemeMusicController } from '../hooks/useThemeMusic';

interface MusicPickerProps {
  music: ThemeMusicController;
  disabled?: boolean;
  compact?: boolean;
  label?: string;
}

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
 * panel. Typing searches Deezer and updates matching tracks live; there is no
 * bundled starter list. Each track plays its official 30-second preview.
 */
export function MusicPicker({ music, disabled = false, compact = false, label = 'Theme music' }: MusicPickerProps) {
  const [query, setQuery] = useState('');
  const [searchedTerm, setSearchedTerm] = useState('');
  const [results, setResults] = useState<MusicTrack[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchSeqRef = useRef(0);
  const resultsRef = useRef<HTMLDivElement>(null);
  const trimmed = query.trim();

  /* Predictive Deezer results: debounce while typing, ignore stale responses. */
  useEffect(() => {
    const seq = searchSeqRef.current + 1;
    searchSeqRef.current = seq;
    setSearchError(null);
    if (disabled) {
      setSearching(false);
      return undefined;
    }
    if (trimmed.length < 2) {
      setSearching(false);
      setResults(null);
      setSearchedTerm('');
      return undefined;
    }
    setSearching(true);
    setSearchedTerm(trimmed);
    const timer = window.setTimeout(() => {
      void searchDeezerTracks(trimmed)
        .then((found) => {
          if (searchSeqRef.current !== seq) return;
          setResults(found);
        })
        .catch(() => {
          if (searchSeqRef.current !== seq) return;
          setSearchError('Could not search Deezer. Check your connection and try again.');
          setResults(null);
          setSearchedTerm('');
        })
        .finally(() => {
          if (searchSeqRef.current === seq) setSearching(false);
        });
    }, 280);
    return () => window.clearTimeout(timer);
  }, [query, trimmed, disabled]);

  useEffect(() => {
    if (!results || results.length === 0) return;
    resultsRef.current?.scrollIntoView({ block: 'nearest' });
  }, [results]);

  const clearSearch = () => {
    searchSeqRef.current += 1;
    setQuery('');
    setSearchedTerm('');
    setResults(null);
    setSearchError(null);
    setSearching(false);
  };

  const showResults = results !== null || searching;

  return (
    <div className={`music-picker${compact ? ' music-picker--compact' : ''}`}>
      <div className="music-search" role="search">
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
            placeholder="Search a song or artist"
            aria-label="Search Deezer for a song or artist"
            aria-controls="music-search-results"
            onChange={(event) => setQuery(event.target.value)}
          />
          {query ? (
            <button
              type="button"
              className="music-search__clear"
              onClick={clearSearch}
              disabled={disabled}
              aria-label="Clear search"
              title="Clear search"
            >
              <Icon name="close" size={14} />
            </button>
          ) : null}
        </label>
      </div>

      {searchError ? (
        <p className="music-picker__note music-picker__note--error" role="alert">
          {searchError}
        </p>
      ) : null}

      {music.track ? (
        <div className="music-picker__selected" aria-label="Selected track">
          <span className="mono-label">Selected</span>
          <div className="music-picker__list" role="radiogroup" aria-label={label}>
            <TrackRow track={music.track} indexLabel="★" music={music} disabled={disabled} />
          </div>
        </div>
      ) : null}

      {showResults ? (
        <div ref={resultsRef} className="music-results" id="music-search-results" aria-live="polite" aria-label={`Deezer search results for ${searchedTerm}`}>
          <div className="music-results__head">
            <span>{searching ? `Finding matches for “${trimmed}”…` : `Suggestions for “${searchedTerm}”`}</span>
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
          ) : !searching && results ? (
            <p className="music-picker__note">No tracks with a preview found. Try another spelling or artist.</p>
          ) : null}
        </div>
      ) : null}

      {!music.track && !showResults ? (
        <p className="music-picker__note">Search for a song or artist to add theme music.</p>
      ) : null}
    </div>
  );
}
