import { Icon } from './Icon';
import { MUSIC_TRACKS, type TrackId } from '../lib/music';
import type { ThemeMusicController } from '../hooks/useThemeMusic';

interface MusicPickerProps {
  music: ThemeMusicController;
  disabled?: boolean;
  compact?: boolean;
  label?: string;
}

/**
 * Five-track soundtrack picker shared by the story's music modal and the recap
 * video panel. Each track plays its 30-second native preview when picked.
 */
export function MusicPicker({ music, disabled = false, compact = false, label = 'Theme music' }: MusicPickerProps) {
  return (
    <div className={`music-picker${compact ? ' music-picker--compact' : ''}`} role="radiogroup" aria-label={label}>
      {MUSIC_TRACKS.map((track: (typeof MUSIC_TRACKS)[number], index) => {
        const selected = music.trackId === track.id;
        const loading = music.loadingId === track.id;
        const playing = selected && music.playing;
        return (
          <button
            key={track.id}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`music-track${selected ? ' is-selected' : ''}${playing ? ' is-playing' : ''}`}
            disabled={disabled}
            onClick={() => music.choose(track.id as TrackId)}
            title={playing ? `Pause ${track.title}` : `Play ${track.title}`}
          >
            <span className="music-track__index" aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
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
      })}
    </div>
  );
}
