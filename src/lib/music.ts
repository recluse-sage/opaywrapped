/**
 * Native theme music for the Wrapped and the recap video.
 *
 * Previews are Deezer's official 30-second MP3 previews, fetched on demand via
 * JSONP (Deezer's JSON API has no CORS headers for browsers). Five tracks are
 * curated, and the picker can search the full Deezer catalogue. No audio is
 * bundled in the repo and nothing is requested until a listener picks or
 * searches for a track.
 */

export type TrackId = string;

export interface MusicTrack {
  id: TrackId;
  title: string;
  artist: string;
  deezerId: number;
}

/** The five curated starter tracks. */
export const MUSIC_TRACKS: MusicTrack[] = [
  { id: 'calm-down', title: 'Calm Down', artist: 'Rema', deezerId: 1645416342 },
  { id: 'rush', title: 'Rush', artist: 'Ayra Starr', deezerId: 1881003417 },
  { id: 'last-last', title: 'Last Last', artist: 'Burna Boy', deezerId: 1748620127 },
  { id: 'lonely-at-the-top', title: 'Lonely At The Top', artist: 'Asake', deezerId: 2324457305 },
  { id: 'essence', title: 'Essence', artist: 'WizKid feat. Tems', deezerId: 1102672222 },
];

const TRACK_BY_ID = new Map(MUSIC_TRACKS.map((track) => [track.id, track]));
const TRACK_BY_DEEZER_ID = new Map(MUSIC_TRACKS.map((track) => [track.deezerId, track]));

export function isMusicTrack(value: unknown): value is MusicTrack {
  if (!value || typeof value !== 'object') return false;
  const track = value as Partial<MusicTrack>;
  return (
    typeof track.id === 'string' &&
    track.id.length > 0 &&
    typeof track.title === 'string' &&
    track.title.length > 0 &&
    typeof track.artist === 'string' &&
    track.artist.length > 0 &&
    typeof track.deezerId === 'number' &&
    Number.isFinite(track.deezerId) &&
    track.deezerId > 0
  );
}

/** Keep curated ids when a search result matches one of the five starter tracks. */
export function normalizeTrack(track: MusicTrack): MusicTrack {
  return TRACK_BY_DEEZER_ID.get(track.deezerId) ?? track;
}

export function isTrackId(value: unknown): value is TrackId {
  return typeof value === 'string' && TRACK_BY_ID.has(value);
}

export function getTrack(id: TrackId | null | undefined): MusicTrack | undefined {
  return id ? TRACK_BY_ID.get(id) : undefined;
}

const STORAGE_KEY = 'opay-wrapped:theme-music-track';
const LEGACY_STORAGE_KEY = 'opay-wrapped:theme-music';

export function loadStoredTrack(): MusicTrack | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isMusicTrack(parsed)) return normalizeTrack(parsed);
    }
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (isTrackId(legacy)) return getTrack(legacy) ?? null;
    return null;
  } catch {
    return null;
  }
}

export function storeTrack(track: MusicTrack | null): void {
  try {
    if (track) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeTrack(track)));
    else window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Preference only; storage can be unavailable in private windows.
  }
}

/* -------------------------------------------------------------------------- */
/* JSONP helpers (Deezer API has no CORS headers)                              */
/* -------------------------------------------------------------------------- */

let jsonpCounter = 0;

function jsonpRequest<T>(url: string, timeoutMs = 12000): Promise<T> {
  return new Promise((resolve, reject) => {
    const callback = `__opayWrappedDeezer_${Date.now()}_${(jsonpCounter += 1)}`;
    const script = document.createElement('script');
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
      fn();
    };

    const timeout = window.setTimeout(() => {
      finish(() => reject(new Error('Deezer request timed out.')));
    }, timeoutMs);

    (window as unknown as Record<string, unknown>)[callback] = (payload: T) => {
      finish(() => resolve(payload));
    };

    script.async = true;
    script.src = `${url}${url.includes('?') ? '&' : '?'}output=jsonp&callback=${encodeURIComponent(callback)}`;
    script.onerror = () => {
      finish(() => reject(new Error('Could not reach Deezer.')));
    };
    document.head.appendChild(script);
  });
}

/* -------------------------------------------------------------------------- */
/* Preview URL lookup                                                         */
/* -------------------------------------------------------------------------- */

interface CachedPreview {
  url: string;
  expiresAt: number;
}

const PREVIEW_TTL_MS = 8 * 60 * 1000;
const previewCache = new Map<number, CachedPreview>();

interface DeezerTrackPayload {
  preview?: string;
  error?: unknown;
}

/** Resolve a fresh, playable 30-second preview URL for a track. */
export async function fetchPreviewUrl(track: MusicTrack, options: { force?: boolean } = {}): Promise<string> {
  const cached = previewCache.get(track.deezerId);
  if (!options.force && cached && Date.now() < cached.expiresAt) return cached.url;
  const payload = await jsonpRequest<DeezerTrackPayload>(`https://api.deezer.com/track/${track.deezerId}`);
  const preview = payload && typeof payload.preview === 'string' ? payload.preview : '';
  if (!/^https:\/\//.test(preview)) throw new Error('No preview available for this track.');
  previewCache.set(track.deezerId, { url: preview, expiresAt: Date.now() + PREVIEW_TTL_MS });
  return preview;
}

interface DeezerSearchPayload {
  data?: Array<{
    id?: number;
    title?: string;
    artist?: { name?: string };
    preview?: string;
  }>;
  error?: unknown;
}

/** Search the Deezer catalogue for tracks with a playable 30-second preview. */
export async function searchDeezerTracks(query: string): Promise<MusicTrack[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const payload = await jsonpRequest<DeezerSearchPayload>(
    `https://api.deezer.com/search?q=${encodeURIComponent(trimmed)}&limit=10`,
  );
  const seen = new Set<number>();
  const tracks: MusicTrack[] = [];
  for (const item of payload?.data ?? []) {
    const deezerId = typeof item.id === 'number' ? item.id : 0;
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    const artist = typeof item.artist?.name === 'string' ? item.artist.name.trim() : '';
    if (!deezerId || !title || !artist || seen.has(deezerId)) continue;
    seen.add(deezerId);
    tracks.push(
      normalizeTrack({
        id: `deezer-${deezerId}`,
        title,
        artist,
        deezerId,
      }),
    );
  }
  return tracks;
}

/* -------------------------------------------------------------------------- */
/* Audio for the local recap video (fetch → decode → loop/fade)               */
/* -------------------------------------------------------------------------- */

const audioBufferCache = new Map<string, Promise<AudioBuffer>>();

async function renderThemeAudioBuffer(track: MusicTrack, durationMs: number): Promise<AudioBuffer> {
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

/**
 * Fetch and decode the selected preview into a stereo 48 kHz AudioBuffer of the
 * exact video duration, with a gentle fade in/out and a loop if the video is
 * longer than the 30-second preview. Results (including failures) are cached
 * per track + duration so prewarming while the Wrapped plays makes export fast.
 */
export function prepareThemeAudioBuffer(track: MusicTrack, durationMs: number): Promise<AudioBuffer> {
  const key = `${track.deezerId}:${Math.round(durationMs)}`;
  const cached = audioBufferCache.get(key);
  if (cached) return cached;
  const promise = renderThemeAudioBuffer(track, durationMs);
  audioBufferCache.set(key, promise);
  promise.catch(() => audioBufferCache.delete(key));
  return promise;
}

/** Start fetching/decoding theme audio in the background (used while Wrapped plays). */
export function warmThemeAudioBuffer(track: MusicTrack, durationMs: number): void {
  if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return;
  void prepareThemeAudioBuffer(track, durationMs).catch(() => undefined);
}
