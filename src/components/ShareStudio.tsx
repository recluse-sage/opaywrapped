import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { buildChapters } from '../lib/analyze';
import { BRAND } from '../lib/brand';
import { RENDERS } from '../lib/renders';
import { preloadShareRenders, renderShareCard, SHARE_FORMATS, SLIDE_TITLES, type ShareFormat } from '../lib/share/cards';
import {
  buildCaption,
  buildRecapPdf,
  canNativeShareFiles,
  canvasToBlob,
  copyText,
  downloadBlob,
  downloadCanvas,
  openIntent,
  shareCanvasFile,
  shareFileName,
  whatsappIntentUrl,
  xIntentUrl,
} from '../lib/share/export';
import {
  isVideoRecordingSupported,
  recapVideoDurationMs,
  recordRecapVideo,
  renderRecapVideoPoster,
  VIDEO_FORMATS,
  VIDEO_FORMAT_ORDER,
  type VideoFormatId,
} from '../lib/video/recap-video';
import type { ThemeMusicController } from '../hooks/useThemeMusic';
import type { Analysis, ShareOptions, SlideId, Statement } from '../lib/types';
import { AuthorCredit } from './Brand';
import { Asterisk, Icon, type IconName } from './Icon';
import { MusicPicker } from './MusicPicker';
import { PostSharePrompt, type PostShareKind } from './PostSharePrompt';

export type ShareStudioMode = 'card' | 'recap' | 'video';

interface ShareStudioProps {
  initialSlide: SlideId;
  initialMode?: ShareStudioMode;
  statement: Statement;
  analysis: Analysis;
  music: ThemeMusicController;
  onClose: () => void;
}

type Platform = 'x' | 'whatsapp' | 'instagram' | 'tiktok';

interface RecapState {
  state: 'idle' | 'working' | 'ready' | 'error';
  current: number;
  total: number;
  label: string;
  blob: Blob | null;
  fileName: string;
  error?: string;
}

interface VideoState {
  phase: 'idle' | 'preparing' | 'recording' | 'ready' | 'error';
  percent: number;
  label: string;
  blob?: Blob | null;
  fileName?: string;
  url?: string | null;
  meta?: string;
  error?: string;
}

const FORMAT_ORDER: ShareFormat[] = ['portrait', 'square', 'story'];

const PLATFORMS: Array<{ id: Platform; label: string; icon: IconName; hint: string }> = [
  { id: 'x', label: 'X', icon: 'x-social', hint: 'Opens X with your caption' },
  { id: 'whatsapp', label: 'WhatsApp', icon: 'whatsapp', hint: 'Opens WhatsApp with your caption' },
  { id: 'instagram', label: 'Instagram', icon: 'instagram', hint: 'Saves the card for your camera roll' },
  { id: 'tiktok', label: 'TikTok', icon: 'tiktok', hint: 'Saves the card to upload as a photo post' },
];

function errorText(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function ShareStudio({ initialSlide, initialMode = 'card', statement, analysis, music, onClose }: ShareStudioProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const closedRef = useRef(false);

  const chapters = useMemo(() => buildChapters(analysis), [analysis]);
  const slideIds = useMemo(() => chapters.map((chapter) => chapter.id), [chapters]);
  const startSlide: SlideId = slideIds.includes(initialSlide) ? initialSlide : (slideIds[0] ?? 'cover');

  const [mode, setMode] = useState<ShareStudioMode>(initialMode);
  const [slide, setSlide] = useState<SlideId>(startSlide);
  const [format, setFormat] = useState<ShareFormat>('portrait');
  const [options, setOptions] = useState<ShareOptions>({ hideAmounts: false, hideNames: false });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [nativeShareSupported, setNativeShareSupported] = useState(false);
  const [recap, setRecap] = useState<RecapState>({
    state: 'idle',
    current: 0,
    total: chapters.length + 2,
    label: '',
    blob: null,
    fileName: '',
  });
  const [videoFormat, setVideoFormat] = useState<VideoFormatId>('portrait');
  const [video, setVideo] = useState<VideoState>({ phase: 'idle', percent: 0, label: '' });
  const videoCanvasRef = useRef<HTMLCanvasElement>(null);
  const videoUrlRef = useRef<string | null>(null);
  const videoAbortRef = useRef<AbortController | null>(null);
  const videoSupported = useMemo(() => (typeof window !== 'undefined' ? isVideoRecordingSupported() : false), []);
  const videoDurationMs = useMemo(() => recapVideoDurationMs(chapters.length), [chapters.length]);
  const videoBusy = video.phase === 'preparing' || video.phase === 'recording';
  const [postShareKind, setPostShareKind] = useState<PostShareKind | null>(null);
  const closePostShare = useCallback(() => setPostShareKind(null), []);

  const caption = useMemo(() => buildCaption(statement, analysis, slide, options), [statement, analysis, slide, options]);
  const currentFormat = SHARE_FORMATS[format];
  const currentSlideTitle = SLIDE_TITLES[slide];
  const totalRecapPages = chapters.length + 2;
  const maskedLabel = [options.hideAmounts ? 'amounts hidden' : null, options.hideNames ? 'names hidden' : null].filter(Boolean).join(', ');

  /* Open as a native modal on mount, lock page scroll, clean up preview URLs. */
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ('closedBy' in dialog) dialog.setAttribute('closedby', 'any');
    else dialog.setAttribute('closedby', 'none');
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    setNativeShareSupported(canNativeShareFiles());
    return () => {
      document.documentElement.style.overflow = previousOverflow;
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      videoAbortRef.current?.abort();
      if (videoUrlRef.current) {
        URL.revokeObjectURL(videoUrlRef.current);
        videoUrlRef.current = null;
      }
    };
  }, []);

  const requestClose = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    music.pause();
    onClose();
  }, [music, onClose]);

  const closeDialog = useCallback(() => {
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
    requestClose();
  }, [requestClose]);

  /* Render the card preview whenever the slide, format or privacy options change. */
  useEffect(() => {
    let cancelled = false;
    canvasRef.current = null;
    setRendering(true);
    setRenderError(null);
    void preloadShareRenders().catch(() => undefined);
    renderShareCard({ slide, format, statement, analysis, options })
      .then(async (canvas) => {
        if (cancelled) return;
        const blob = await canvasToBlob(canvas);
        if (cancelled) return;
        canvasRef.current = canvas;
        const url = URL.createObjectURL(blob);
        const previous = previewUrlRef.current;
        previewUrlRef.current = url;
        setPreviewUrl(url);
        // Let React swap the <img> src to the fresh blob before releasing the old URL,
        // so aspect-ratio switches never flash a broken image.
        if (previous) window.setTimeout(() => URL.revokeObjectURL(previous), 600);
        setRendering(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setRendering(false);
        setRenderError(errorText(error, 'The card could not be rendered in this browser.'));
      });
    return () => {
      cancelled = true;
    };
  }, [slide, format, options, statement, analysis]);

  /* A ready recap PDF belongs to the options it was built with. */
  useEffect(() => {
    setRecap((previous) => {
      if (previous.state === 'working' && previous.current > 0) return previous;
      return { state: 'idle', current: 0, total: chapters.length + 2, label: '', blob: null, fileName: '' };
    });
  }, [options, statement, analysis, chapters.length]);

  /* Reset a recorded reel whenever the inputs it was made from change. */
  useEffect(() => {
    if (video.phase === 'preparing' || video.phase === 'recording') return;
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
    setVideo({ phase: 'idle', percent: 0, label: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, videoFormat, statement, analysis, music.trackId]);

  /* Draw an opening-frame poster on the canvas while the video tab is idle. */
  useEffect(() => {
    if (mode !== 'video' || video.phase !== 'idle') return;
    const canvas = videoCanvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    void renderRecapVideoPoster({ statement, analysis, options, format: videoFormat, canvas }).catch(() => {
      if (!cancelled) setVideo({ phase: 'idle', percent: 0, label: '' });
    });
    return () => {
      cancelled = true;
    };
  }, [mode, videoFormat, video.phase, statement, analysis, options]);

  const cancelVideoRecording = () => {
    videoAbortRef.current?.abort();
  };

  const handleVideo = async () => {
    if (videoBusy) return;
    if (video.phase === 'ready' && video.blob && video.fileName) {
      downloadBlob(video.blob, video.fileName);
      setStatus(`Recap video downloaded again (${video.fileName}).`);
      setPostShareKind('video');
      return;
    }
    if (!music.track) {
      setVideo({ phase: 'error', percent: 0, label: '', error: 'Pick a theme track for your video first.' });
      return;
    }
    const canvas = videoCanvasRef.current;
    if (!canvas) {
      setVideo({ phase: 'error', percent: 0, label: '', error: 'The video preview is not ready yet. Try closing and reopening this tab.' });
      return;
    }
    if (!videoSupported) {
      setVideo({ phase: 'error', percent: 0, label: '', error: 'This browser cannot encode video. Try Chrome, Edge or Safari.' });
      return;
    }
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
    music.pause();
    const controller = new AbortController();
    videoAbortRef.current = controller;
    setStatus('');
    setVideo({ phase: 'preparing', percent: 0, label: 'Composing the chapters…' });
    try {
      const recorded = await recordRecapVideo({
        statement,
        analysis,
        options,
        format: videoFormat,
        musicTrack: music.track,
        canvas,
        signal: controller.signal,
        onProgress: (progress) => {
          setVideo((previous) => ({ ...previous, phase: progress.phase, percent: progress.percent, label: progress.label }));
        },
      });
      const url = URL.createObjectURL(recorded.blob);
      videoUrlRef.current = url;
      setVideo({
        phase: 'ready',
        percent: 100,
        label: 'Recap video ready',
        blob: recorded.blob,
        fileName: recorded.fileName,
        url,
        meta: `${VIDEO_FORMATS[videoFormat].label} · ${VIDEO_FORMATS[videoFormat].ratio} · ${recorded.width}×${recorded.height} · ${(recorded.durationMs / 1000).toFixed(1)}s · .${recorded.extension}`,
        error: undefined,
      });
      downloadBlob(recorded.blob, recorded.fileName);
      setStatus(`Recap video downloaded — ${Math.round(recorded.durationMs / 1000)}s, ${Math.max(0.1, recorded.blob.size / (1024 * 1024)).toFixed(1)} MB (.${recorded.extension}).`);
      setPostShareKind('video');
    } catch (error) {
      if ((error as DOMException | null)?.name === 'AbortError') {
        setVideo({ phase: 'idle', percent: 0, label: '' });
        setStatus('Export cancelled. Nothing was saved.');
        return;
      }
      setVideo({
        phase: 'error',
        percent: 0,
        label: '',
        error: errorText(error, 'The recap video could not be encoded in this browser.'),
      });
    } finally {
      videoAbortRef.current = null;
    }
  };

  const onDialogClick = (event: ReactMouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside =
      event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
    if (outside) closeDialog();
  };

  const getCanvas = useCallback(async (): Promise<HTMLCanvasElement> => {
    if (canvasRef.current) return canvasRef.current;
    const canvas = await renderShareCard({ slide, format, statement, analysis, options });
    canvasRef.current = canvas;
    return canvas;
  }, [slide, format, statement, analysis, options]);

  const handleDownload = async () => {
    if (busyAction || rendering) return;
    setBusyAction('download');
    setStatus('Preparing your PNG…');
    try {
      const canvas = await getCanvas();
      await downloadCanvas(canvas, shareFileName(statement, slide, format, options));
      setStatus(`Downloaded ${currentFormat.label} (${currentFormat.ratio}) PNG.`);
      setPostShareKind('card');
    } catch (error) {
      setStatus(errorText(error, 'The image could not be downloaded. Try again.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleNativeShare = async () => {
    if (busyAction || rendering) return;
    setBusyAction('native');
    try {
      const canvas = await getCanvas();
      const outcome = await shareCanvasFile(canvas, shareFileName(statement, slide, format, options), caption);
      if (outcome === 'shared') {
        setStatus('Shared.');
        setPostShareKind('card');
      } else if (outcome === 'unsupported') setStatus('This browser cannot attach the image directly. Download the card, or use X / WhatsApp below.');
    } catch (error) {
      setStatus(errorText(error, 'Sharing was not available. Download the card instead.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyCaption = async () => {
    const ok = await copyText(caption);
    setStatus(ok ? 'Caption copied to clipboard.' : 'We could not copy automatically. Select the caption text and copy it.');
  };

  const handlePlatform = async (platform: Platform) => {
    if (busyAction) return;
    setBusyAction(platform);
    try {
      if (platform === 'x' || platform === 'whatsapp') {
        await copyText(caption);
        openIntent(platform === 'x' ? xIntentUrl(caption) : whatsappIntentUrl(caption));
        setStatus(
          platform === 'x'
            ? 'Caption copied and X opened in a new tab. Attach your downloaded card to the post.'
            : 'Caption copied and WhatsApp opened in a new tab. Attach your downloaded card in the chat.',
        );
        setPostShareKind('card');
        return;
      }
      if (rendering) {
        setStatus('One moment — the card is still rendering.');
        return;
      }
      const canvas = await getCanvas();
      const fileName = shareFileName(statement, slide, format, options);
      if (nativeShareSupported) {
        const outcome = await shareCanvasFile(canvas, fileName, caption);
        if (outcome === 'shared') {
          setStatus(platform === 'instagram' ? 'Shared to Instagram from your share sheet.' : 'Shared to TikTok from your share sheet.');
          setPostShareKind('card');
          return;
        }
        if (outcome === 'cancelled') return;
      }
      await downloadCanvas(canvas, fileName);
      await copyText(caption);
      setStatus(
        platform === 'instagram'
          ? 'Card saved and caption copied. Open Instagram, choose the saved image, and paste the caption.'
          : 'Card saved and caption copied. In TikTok, add the saved image as a photo post (Story 9:16 looks best) and paste the caption.',
      );
      setPostShareKind('card');
    } catch (error) {
      setStatus(errorText(error, 'That did not work. Try downloading the card instead.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRecap = async () => {
    if (recap.state === 'working') return;
    if (recap.state === 'ready' && recap.blob) {
      downloadBlob(recap.blob, recap.fileName);
      setStatus(`Recap PDF downloaded again (${recap.total} pages).`);
      setPostShareKind('pdf');
      return;
    }
    setRecap({ state: 'working', current: 0, total: totalRecapPages, label: 'Warming up the press…', blob: null, fileName: '' });
    try {
      const result = await buildRecapPdf({
        statement,
        analysis,
        options,
        onProgress: (progress) => {
          setRecap((previous) => ({ ...previous, current: progress.current, total: progress.total, label: progress.label }));
        },
      });
      setRecap({
        state: 'ready',
        current: result.pages,
        total: result.pages,
        label: 'Recap PDF ready',
        blob: result.blob,
        fileName: result.fileName,
      });
      downloadBlob(result.blob, result.fileName);
      setStatus(`Recap PDF downloaded — ${result.pages} pages, about ${Math.max(0.1, result.blob.size / (1024 * 1024)).toFixed(1)} MB.`);
      setPostShareKind('pdf');
    } catch (error) {
      setRecap((previous) => ({
        ...previous,
        state: 'error',
        error: errorText(error, 'The recap PDF could not be built in this browser.'),
      }));
    }
  };

  const privacyControls = (disabled = false) => (
    <fieldset className="studio-fieldset" disabled={disabled}>
      <legend className="studio-label">Privacy before sharing</legend>
      <label className="studio-switch">
        <input
          type="checkbox"
          checked={options.hideAmounts}
          disabled={disabled}
          onChange={(event) => setOptions((previous) => ({ ...previous, hideAmounts: event.target.checked }))}
        />
        <span className="studio-switch__track" aria-hidden="true">
          <span className="studio-switch__thumb" />
        </span>
        <span className="studio-switch__text">
          <strong>Hide amounts</strong>
          <small>Swap every naira figure for ₦••••••.</small>
        </span>
      </label>
      <label className="studio-switch">
        <input
          type="checkbox"
          checked={options.hideNames}
          disabled={disabled}
          onChange={(event) => setOptions((previous) => ({ ...previous, hideNames: event.target.checked }))}
        />
        <span className="studio-switch__track" aria-hidden="true">
          <span className="studio-switch__thumb" />
        </span>
        <span className="studio-switch__text">
          <strong>Hide names</strong>
          <small>Swap people, shops and your first name for placeholders.</small>
        </span>
      </label>
    </fieldset>
  );

  return (
    <dialog
      ref={dialogRef}
      className="studio"
      aria-labelledby="studio-title"
      onClick={onDialogClick}
      onClose={requestClose}
    >
      <div className="studio__shell">
        <header className="studio__bar">
          <div className="studio__bar-title">
            <Asterisk size={18} />
            <h2 id="studio-title">Share your Wrapped</h2>
          </div>
          <div className="studio__modes" role="group" aria-label="What to export">
            <button
              type="button"
              className={`studio__mode${mode === 'card' ? ' is-active' : ''}`}
              aria-pressed={mode === 'card'}
              onClick={() => setMode('card')}
            >
              Share card
            </button>
            <button
              type="button"
              className={`studio__mode${mode === 'recap' ? ' is-active' : ''}`}
              aria-pressed={mode === 'recap'}
              onClick={() => setMode('recap')}
            >
              Recap PDF
            </button>
            <button
              type="button"
              className={`studio__mode${mode === 'video' ? ' is-active' : ''}`}
              aria-pressed={mode === 'video'}
              onClick={() => setMode('video')}
            >
              Recap video
            </button>
          </div>
          <button type="button" className="studio__close" onClick={closeDialog} aria-label="Close share studio">
            <Icon name="close" size={20} />
          </button>
        </header>

        {mode === 'card' ? (
          <div className="studio__body">
            <div className="studio__stage" aria-busy={rendering}>
              <div
                className={`studio__preview${format === 'square' ? ' is-square' : format === 'story' ? ' is-story' : ''}${rendering ? ' is-updating' : ''}`}
              >
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={`Share card preview: ${currentSlideTitle}, ${currentFormat.label} ${currentFormat.ratio} format${maskedLabel ? `, ${maskedLabel}` : ''}`}
                    draggable={false}
                  />
                ) : null}
                {rendering ? (
                  <span className="studio__preview-chip" role="status">
                    <span className="studio__spinner" aria-hidden="true" /> Setting the type…
                  </span>
                ) : null}
                {renderError ? (
                  <p className="studio__preview-error" role="alert">
                    <Icon name="alert" size={18} /> {renderError}
                  </p>
                ) : null}
              </div>
              <p className="studio__stage-note">
                <span>
                  {String(chapters.findIndex((chapter) => chapter.id === slide) + 1).padStart(2, '0')} · {currentSlideTitle}
                </span>
                <span>
                  {currentFormat.width} × {currentFormat.height}px · {currentFormat.ratio}
                </span>
              </p>
            </div>

            <div className="studio__side">
              <div className="studio__panel">
                <section className="studio-section" aria-labelledby="studio-format-label">
                  <p className="studio-label" id="studio-format-label">
                    Format
                  </p>
                  <div className="studio-formats" role="radiogroup" aria-labelledby="studio-format-label">
                    {FORMAT_ORDER.map((key) => {
                      const item = SHARE_FORMATS[key];
                      return (
                        <label key={key} className={`studio-format${format === key ? ' is-selected' : ''}`}>
                          <input
                            type="radio"
                            name="share-format"
                            value={key}
                            checked={format === key}
                            onChange={() => setFormat(key)}
                          />
                          <span className="studio-format__shape" aria-hidden="true" data-shape={key} />
                          <span className="studio-format__name">{item.label}</span>
                          <span className="studio-format__ratio">{item.ratio}</span>
                          <span className="studio-format__hint">{item.hint}</span>
                        </label>
                      );
                    })}
                  </div>
                </section>

                {privacyControls()}

                <section className="studio-section" aria-labelledby="studio-slide-label">
                  <div className="studio-section__head">
                    <p className="studio-label" id="studio-slide-label">
                      Card
                    </p>
                    <span className="mono-label studio-count">
                      {chapters.length} card{chapters.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="studio-slides">
                    {chapters.map((chapter) => (
                      <button
                        key={chapter.id}
                        type="button"
                        className={`studio-slide${slide === chapter.id ? ' is-selected' : ''}`}
                        aria-pressed={slide === chapter.id}
                        onClick={() => setSlide(chapter.id)}
                      >
                        <span className="studio-slide__num">{String(chapter.number).padStart(2, '0')}</span>
                        <span className="studio-slide__name">{SLIDE_TITLES[chapter.id]}</span>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="studio-section" aria-labelledby="studio-caption-label">
                  <div className="studio-section__head">
                    <label className="studio-label" id="studio-caption-label" htmlFor="studio-caption">
                      Caption
                    </label>
                    <button type="button" className="studio-copy" onClick={handleCopyCaption}>
                      <Icon name="copy" size={15} /> Copy caption
                    </button>
                  </div>
                  <textarea id="studio-caption" className="studio-caption" readOnly rows={4} value={caption} />
                </section>
              </div>

              <div className="studio__dock">
                <p className="studio-status" role="status" aria-live="polite">
                  {status}
                </p>
                <div className="studio-actions">
                  <button
                    type="button"
                    className="btn btn--primary studio-actions__main"
                    onClick={handleDownload}
                    disabled={rendering || busyAction !== null}
                  >
                    <Icon name="download" size={19} /> {busyAction === 'download' ? 'Preparing…' : 'Download PNG'}
                  </button>
                  {nativeShareSupported ? (
                    <button
                      type="button"
                      className="btn btn--ghost studio-actions__main studio-actions__native"
                      onClick={handleNativeShare}
                      disabled={rendering || busyAction !== null}
                    >
                      <Icon name="share" size={19} /> {busyAction === 'native' ? 'Opening…' : 'Share image'}
                    </button>
                  ) : null}
                </div>
                <div className="studio-platforms" role="group" aria-label="Post to">
                  {PLATFORMS.map((platform) => (
                    <button
                      key={platform.id}
                      type="button"
                      className={`studio-platform studio-platform--${platform.id}`}
                      onClick={() => handlePlatform(platform.id)}
                      disabled={rendering || busyAction !== null}
                      title={platform.hint}
                      aria-label={`${platform.label} — ${platform.hint}`}
                    >
                      <Icon name={platform.icon} size={19} />
                      <span>{platform.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : mode === 'recap' ? (
          <div className="studio__body">
            <div className="studio__stage studio__stage--recap">
              <div className="studio__recap-art">
                <span className="studio__recap-tag">PDF · {totalRecapPages} pages · 9:16</span>
                <img src={RENDERS.thankyou} alt="" width={1400} height={1400} draggable={false} />
                <p className="studio__recap-quote">“Every chapter. Every number. One clean PDF.”</p>
                <AuthorCredit prefix="A keepable recap by" />
              </div>
            </div>

            <div className="studio__side">
              <div className="studio__panel">
                <section className="studio-section">
                  <p className="studio-label">Full recap PDF</p>
                  <h3 className="studio-recap-title">The whole year, ready for the group chat.</h3>
                  <p className="studio-recap-lead">
                    All {chapters.length} story chapters rendered as full-resolution pages, followed by two appendix pages with
                    the monthly table, categories, top recipients, habits, fees, savings, observations, method and statement
                    check.
                  </p>
                </section>

                {privacyControls()}

                <section className="studio-section" aria-labelledby="studio-recap-contents">
                  <div className="studio-section__head">
                    <p className="studio-label" id="studio-recap-contents">
                      Inside the PDF
                    </p>
                    <span className="mono-label studio-count">{totalRecapPages} pages</span>
                  </div>
                  <ol className="studio-toc">
                    {chapters.map((chapter) => (
                      <li key={chapter.id}>
                        <span>{String(chapter.number).padStart(2, '0')}</span>
                        {SLIDE_TITLES[chapter.id]}
                      </li>
                    ))}
                    <li>
                      <span>{String(chapters.length + 1).padStart(2, '0')}</span>
                      The full recap · numbers &amp; monthly table
                    </li>
                    <li>
                      <span>{String(chapters.length + 2).padStart(2, '0')}</span>
                      The fine print · method, check &amp; disclaimer
                    </li>
                  </ol>
                </section>

                <p className="studio-hint">
                  <Icon name="info" size={15} /> Building happens locally and can take a few seconds for all {totalRecapPages}{' '}
                  pages. Keep this tab open until the download starts.
                </p>

                <p className="studio-foot">
                  Your statement stays in this tab · the PDF is assembled on this device. {BRAND.creatorDisplayUrl} · unofficial
                </p>
              </div>

              <div className="studio__dock">
                {recap.state === 'working' ? (
                  <div className="studio-progress" role="status" aria-live="polite">
                    <progress max={recap.total} value={recap.current} aria-label="Recap PDF progress" />
                    <div className="studio-progress__meta">
                      <span>
                        Page {Math.max(1, recap.current)} of {recap.total}
                      </span>
                      <span>{recap.label}</span>
                    </div>
                  </div>
                ) : null}

                {recap.state === 'error' ? (
                  <p className="studio-error" role="alert">
                    <Icon name="alert" size={17} /> {recap.error}
                  </p>
                ) : null}

                <p className="studio-status" role="status" aria-live="polite">
                  {status}
                </p>

                <button
                  type="button"
                  className="btn btn--primary btn--large studio-recap-btn"
                  onClick={handleRecap}
                  disabled={recap.state === 'working'}
                >
                  <Icon name="download" size={20} />
                  {recap.state === 'working'
                    ? 'Building your recap…'
                    : recap.state === 'ready'
                      ? 'Download again'
                      : recap.state === 'error'
                        ? 'Try again'
                        : 'Download recap PDF'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="studio__body studio__body--video">
            <div className="studio__stage studio__stage--video">
              <div
                className={`studio__videostage studio__videostage--${videoFormat}${video.phase === 'ready' ? ' is-ready' : ''}`}
              >
                <canvas ref={videoCanvasRef} className="studio__video-canvas" aria-label="Recap video preview" />
                {video.phase === 'ready' && video.url ? (
                  <video className="studio__video-result" src={video.url} controls playsInline preload="metadata" />
                ) : null}
                {videoBusy ? (
                  <div className="studio__video-overlay" role="status" aria-live="polite">
                    <span className="studio__video-rec" aria-hidden="true" />
                    <strong>{video.phase === 'preparing' ? 'Preparing video' : `Encoding ${Math.round(video.percent)}%`}</strong>
                    <span>{video.label}</span>
                  </div>
                ) : null}
              </div>
              <p className="studio__stage-note">
                <span>
                  {VIDEO_FORMATS[videoFormat].label} · {VIDEO_FORMATS[videoFormat].ratio}
                </span>
                <span>
                  {VIDEO_FORMATS[videoFormat].width} × {VIDEO_FORMATS[videoFormat].height}px · {(videoDurationMs / 1000).toFixed(1)}s
                </span>
              </p>
            </div>

            <div className="studio__side">
              <div className="studio__panel">
                <section className="studio-section">
                  <p className="studio-label">Recap video</p>
                  <h3 className="studio-recap-title">The whole year, in motion.</h3>
                  <p className="studio-recap-lead">
                    A {(videoDurationMs / 1000).toFixed(1)}-second recap of all {chapters.length} chapters, set to your theme music
                    and ready to share.
                  </p>
                </section>

                <section className="studio-section" aria-labelledby="studio-video-format-label">
                  <p className="studio-label" id="studio-video-format-label">
                    Frame
                  </p>
                  <div className="studio-formats studio-formats--video" role="radiogroup" aria-labelledby="studio-video-format-label">
                    {VIDEO_FORMAT_ORDER.map((key) => {
                      const item = VIDEO_FORMATS[key];
                      return (
                        <label key={key} className={`studio-format${videoFormat === key ? ' is-selected' : ''}`}>
                          <input
                            type="radio"
                            name="video-format"
                            value={key}
                            checked={videoFormat === key}
                            disabled={videoBusy}
                            onChange={() => setVideoFormat(key)}
                          />
                          <span className="studio-format__shape" aria-hidden="true" data-video-shape={key} />
                          <span className="studio-format__name">{item.label}</span>
                          <span className="studio-format__ratio">{item.ratio}</span>
                          <span className="studio-format__hint">{item.hint}</span>
                        </label>
                      );
                    })}
                  </div>
                </section>

                <section className="studio-section" aria-labelledby="studio-video-music-label">
                  <div className="studio-section__head">
                    <p className="studio-label" id="studio-video-music-label">
                      Theme music
                    </p>
                    <span className="mono-label studio-count">30s preview</span>
                  </div>
                  {!music.track ? (
                    <p className="studio-music-helper">
                      <Icon name="music" size={15} /> Pick a track to give your video sound — tap one to preview it, or search Deezer.
                    </p>
                  ) : (
                    <p className="studio-music-picked">
                      <span className="studio-music-picked__dot" aria-hidden="true" />
                      {music.track?.title} — {music.track?.artist}
                      <span> · {music.playing ? 'playing preview' : 'tap to preview'}</span>
                    </p>
                  )}
                  <MusicPicker music={music} disabled={videoBusy} compact label="Video theme music" />
                  {music.error ? (
                    <p className="studio-error" role="alert">
                      <Icon name="alert" size={16} /> {music.error}
                    </p>
                  ) : null}
                </section>

                {privacyControls(videoBusy)}

                <p className="studio-hint">
                  <Icon name="info" size={15} /> An opening title, every chapter with animated transitions and your theme music,
                  then a closing card. Saved as a video file you can post or send.
                  {!videoSupported ? ' Video export is not available in this browser.' : ''}
                </p>
              </div>

              <div className="studio__dock">
                {videoBusy ? (
                  <div className="studio-progress" role="status" aria-live="polite">
                    <progress max={100} value={video.percent} aria-label={video.phase === 'preparing' ? 'Preparing recap video' : 'Recap video recording progress'} />
                    <div className="studio-progress__meta">
                      <span>{video.phase === 'preparing' ? 'Preparing video' : `Encoding · ${Math.round(video.percent)}%`}</span>
                      <span>{video.label}</span>
                    </div>
                  </div>
                ) : null}

                {video.phase === 'error' && video.error ? (
                  <p className="studio-error" role="alert">
                    <Icon name="alert" size={17} /> {video.error}
                  </p>
                ) : null}

                {video.phase === 'ready' && video.meta ? (
                  <p className="studio-video-meta">
                    <Icon name="check" size={15} /> {video.meta}
                  </p>
                ) : null}

                <p className="studio-status" role="status" aria-live="polite">
                  {status}
                </p>

                <div className="studio-actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--large studio-recap-btn studio-actions__main"
                    onClick={() => void handleVideo()}
                    disabled={videoBusy || !videoSupported || !music.track}
                  >
                    <Icon name="video" size={20} />
                    {video.phase === 'preparing'
                      ? 'Preparing…'
                      : video.phase === 'recording'
                        ? `Encoding ${Math.round(video.percent)}%`
                        : video.phase === 'ready'
                          ? 'Download video again'
                          : video.phase === 'error'
                            ? 'Try again'
                            : 'Make my video'}
                  </button>
                  {videoBusy ? (
                    <button
                      type="button"
                      className="btn btn--ghost studio-actions__main studio-actions__native"
                      onClick={cancelVideoRecording}
                    >
                      Cancel export
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      <PostSharePrompt open={postShareKind !== null} kind={postShareKind} onClose={closePostShare} />
    </dialog>
  );
}
