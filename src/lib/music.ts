/**
 * Native theme music for the Wrapped and the recap video.
 *
 * Previews are Deezer's official 30-second MP3 previews, fetched on demand via
 * JSONP (Deezer's JSON API has no CORS headers for browsers). No audio is
 * bundled in the repo and nothing is requested until a listener picks a track.
 */

export type TrackId = 'calm-down' | 'rush' | 'last-last' | 'lonely-at-the-top' | 'essence';

export interface MusicTrack {
  id: TrackId;
  title: string;
  artist: string;
  deezerId: number;
}

export const MUSIC_TRACKS: MusicTrack[] = [
  { id: 'calm-down', title: 'Calm Down', artist: 'Rema', deezerId: 1645416342 },
  { id: 'rush', title: 'Rush', artist: 'Ayra Starr', deezerId: 1881003417 },
  { id: 'last-last', title: 'Last Last', artist: 'Burna Boy', deezerId: 1748620127 },
  { id: 'lonely-at-the-top', title: 'Lonely At The Top', artist: 'Asake', deezerId: 2324457305 },
  { id: 'essence', title: 'Essence', artist: 'Wizkid feat. Tems', deezerId: 1102672222 },
];

const TRACK_BY_ID = new Map(MUSIC_TRACKS.map((track) => [track.id, track]));

export function isTrackId(value: unknown): value is TrackId {
  return typeof value === 'string' && TRACK_BY_ID.has(value as TrackId);
}

export function getTrack(id: TrackId | null | undefined): MusicTrack | undefined {
  return id ? TRACK_BY_ID.get(id) : undefined;
}

const STORAGE_KEY = 'opay-wrapped:theme-music';

export function loadStoredTrackId(): TrackId | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isTrackId(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function storeTrackId(id: TrackId | null): void {
  try {
    if (id) window.localStorage.setItem(STORAGE_KEY, id);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Preference only; storage can be unavailable in private windows.
  }
}

/* -------------------------------------------------------------------------- */
/* Preview URL lookup (Deezer JSONP)                                          */
/* -------------------------------------------------------------------------- */

interface CachedPreview {
  url: string;
  expiresAt: number;
}

const PREVIEW_TTL_MS = 8 * 60 * 1000;
const previewCache = new Map<TrackId, CachedPreview>();
let jsonpCounter = 0;

interface DeezerTrackPayload {
  preview?: string;
  error?: unknown;
}

function jsonpPreview(track: MusicTrack): Promise<string> {
  return new Promise((resolve, reject) => {
    const callback = `__opayWrappedDeezer_${Date.now()}_${(jsonpCounter += 1)}`;
    const script = document.createElement('script');
    const cleanups: Array<() => void> = [];
    let settled = false;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      script.remove();
      try {
        delete (window as unknown as Record<string, unknown>)[callback];
      } catch {
        (window as unknown as Record<string, unknown>)[callback] = undefined;
      }
      cleanups.forEach((cleanup) => cleanup());
      fn();
    };

    const timeout = window.setTimeout(() => {
      finish(() => reject(new Error('Preview lookup timed out.')));
    }, 12000);

    (window as unknown as Record<string, unknown>)[callback] = (payload: DeezerTrackPayload | undefined) => {
      const preview = payload && typeof payload.preview === 'string' ? payload.preview : '';
      if (/^https:\/\//.test(preview)) {
        finish(() => resolve(preview));
      } else {
        finish(() => reject(new Error('No preview available for this track.')));
      }
    };

    script.async = true;
    script.src = `https://api.deezer.com/track/${track.deezerId}?output=jsonp&callback=${encodeURIComponent(callback)}`;
    script.onerror = () => {
      finish(() => reject(new Error('Could not reach the preview service.')));
    };
    document.head.appendChild(script);
  });
}

/** Resolve a fresh, playable 30-second preview URL for a track. */
export async function fetchPreviewUrl(track: MusicTrack, options: { force?: boolean } = {}): Promise<string> {
  const cached = previewCache.get(track.id);
  if (!options.force && cached && Date.now() < cached.expiresAt) return cached.url;
  const url = await jsonpPreview(track);
  previewCache.set(track.id, { url, expiresAt: Date.now() + PREVIEW_TTL_MS });
  return url;
}

/* -------------------------------------------------------------------------- */
/* Audio for the local recap video (fetch → decode → loop/fade)               */
/* -------------------------------------------------------------------------- */

/**
 * Fetch and decode the selected preview into a stereo 48 kHz AudioBuffer of the
 * exact video duration, with a gentle fade in/out and a loop if the video is
 * longer than the 30-second preview.
 */
export async function prepareThemeAudioBuffer(track: MusicTrack, durationMs: number): Promise<AudioBuffer> {
  const AudioCtx: typeof AudioContext | undefined =
    typeof window !== 'undefined' ? window.AudioContext : undefined;
  if (!AudioCtx) throw new Error('This browser cannot decode audio for the video.');

  const durationSec = Math.max(1, durationMs / 1000);
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const previewUrl = await fetchPreviewUrl(track, { force: attempt > 0 });
      const response = await fetch(previewUrl, { mode: 'cors', credentials: 'omit' });
      if (!response.ok) throw new Error(`Preview audio request failed (${response.status}).`);
      const bytes = await response.arrayBuffer();

      const decodeCtx = new AudioCtx();
      let decoded: AudioBuffer;
      try {
        decoded = await decodeCtx.decodeAudioData(bytes.slice(0));
      } finally {
        void decodeCtx.close().catch(() => undefined);
      }

      const sampleRate = 48000;
      const frames = Math.max(1, Math.ceil(durationSec * sampleRate));
      const offline = new OfflineAudioContext(2, frames, sampleRate);
      const source = offline.createBufferSource();
      source.buffer = decoded;
      source.loop = true;
      source.loopStart = 0;
      source.loopEnd = Math.max(0.1, Math.min(decoded.duration, durationSec));

      const gain = offline.createGain();
      const fadeIn = Math.min(0.45, durationSec * 0.15);
      const fadeOut = Math.min(1.15, durationSec * 0.2);
      const level = 0.92;
      gain.gain.setValueAtTime(0.0001, 0);
      gain.gain.exponentialRampToValueAtTime(level, fadeIn);
      gain.gain.setValueAtTime(level, Math.max(fadeIn, durationSec - fadeOut));
      gain.gain.exponentialRampToValueAtTime(0.0001, durationSec);

      source.connect(gain);
      gain.connect(offline.destination);
      source.start(0);
      return await offline.startRendering();
    } catch (error) {
      lastError = error;
    }
  }

  const detail = lastError instanceof Error && lastError.message ? ` (${lastError.message})` : '';
  throw new Error(`Could not load “${track.title}” for the video${detail}. Check your connection and try again.`);
}
