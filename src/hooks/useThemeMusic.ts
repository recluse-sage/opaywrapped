import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchPreviewUrl,
  loadStoredTrack,
  normalizeTrack,
  storeTrack,
  type MusicTrack,
  type TrackId,
} from '../lib/music';

export interface ThemeMusicController {
  trackId: TrackId | null;
  track: MusicTrack | null;
  playing: boolean;
  loadingId: TrackId | null;
  error: string | null;
  /** Select a track and start (or pause, if it is the current playing track) its preview. */
  choose: (track: MusicTrack) => void;
  pause: () => void;
}

/**
 * One lightweight HTMLAudioElement for 30-second native previews. The selected
 * track is remembered as a harmless preference; nothing is fetched until a
 * track is chosen. Pass `suspended` while an overlay (Share Studio) owns audio.
 */
export function useThemeMusic(suspended = false): ThemeMusicController {
  const [track, setTrack] = useState<MusicTrack | null>(() => loadStoredTrack());
  const [playing, setPlaying] = useState(false);
  const [loadingId, setLoadingId] = useState<TrackId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestRef = useRef(0);
  const currentIdRef = useRef<TrackId | null>(track?.id ?? null);
  const loadedIdRef = useRef<TrackId | null>(null);

  const getAudio = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0.85;
      audio.addEventListener('play', () => setPlaying(true));
      audio.addEventListener('pause', () => setPlaying(false));
      audio.addEventListener('error', () => {
        if (audio.getAttribute('src')) {
          setPlaying(false);
          setError('That preview could not play. Try the track again or pick another.');
        }
      });
      audioRef.current = audio;
    }
    return audioRef.current;
  }, []);

  const pause = useCallback(() => {
    requestRef.current += 1;
    setLoadingId(null);
    audioRef.current?.pause();
    setPlaying(false);
  }, []);

  const choose = useCallback(
    (picked: MusicTrack) => {
      const chosen = normalizeTrack(picked);
      const id = chosen.id;
      const audio = getAudio();
      const isCurrent = currentIdRef.current === id;

      if (isCurrent && playing) {
        requestRef.current += 1;
        setLoadingId(null);
        audio.pause();
        setPlaying(false);
        return;
      }

      if (isCurrent && loadedIdRef.current === id && audio.getAttribute('src')) {
        setError(null);
        void audio.play().catch(() => {
          setError('Your browser paused the preview — tap the track again to play it.');
          setPlaying(false);
        });
        return;
      }

      const request = requestRef.current + 1;
      requestRef.current = request;
      currentIdRef.current = id;
      setTrack(chosen);
      storeTrack(chosen);
      setError(null);
      setLoadingId(id);
      audio.pause();

      void (async () => {
        try {
          const url = await fetchPreviewUrl(chosen);
          if (requestRef.current !== request) return;
          audio.src = url;
          loadedIdRef.current = id;
          audio.currentTime = 0;
          audio.loop = true;
          try {
            await audio.play();
          } catch {
            if (requestRef.current === request) {
              setError('Tap the track again to start the preview.');
              setPlaying(false);
            }
          }
        } catch {
          if (requestRef.current === request) {
            setError('Couldn’t load that preview — check your connection and try again.');
            setPlaying(false);
          }
        } finally {
          if (requestRef.current === request) setLoadingId(null);
        }
      })();
    },
    [getAudio, playing],
  );

  /* Stop preview audio while Share Studio is open. */
  useEffect(() => {
    if (!suspended) return;
    requestRef.current += 1;
    setLoadingId(null);
    audioRef.current?.pause();
    setPlaying(false);
  }, [suspended]);

  useEffect(
    () => () => {
      requestRef.current += 1;
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
    },
    [],
  );

  return {
    trackId: track?.id ?? null,
    track,
    playing,
    loadingId,
    error,
    choose,
    pause,
  };
}
