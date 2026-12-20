import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type PointerEvent as ReactPointerEvent } from 'react';
import { buildChapters } from '../../lib/analyze';
import { displayName } from '../../lib/copy';
import { renderShareCard } from '../../lib/share/cards';
import {
  buildCaption,
  canNativeShareFiles,
  canvasToBlob,
  copyText,
  downloadBlob,
  openIntent,
  shareCanvasFile,
  shareFileName,
  whatsappIntentUrl,
  xIntentUrl,
} from '../../lib/share/export';
import type { ThemeMusicController } from '../../hooks/useThemeMusic';
import type { ThemeId } from '../../lib/themes';
import type { Analysis, SlideId, Statement, StoryChapter } from '../../lib/types';
import { BrandLockup } from '../Brand';
import { Icon } from '../Icon';
import { MusicModal } from '../MusicModal';
import { ThemePicker } from '../ThemePicker';
import { prefersReducedMotion, useReducedMotion } from '../Motion';
import {
  ActiveDayChapter,
  BiggestChapter,
  CategoriesChapter,
  CoverChapter,
  FeesChapter,
  FinaleChapter,
  ObservationsChapter,
  OverviewChapter,
  PeakMonthChapter,
  PersonalityChapter,
  RecipientsChapter,
  type ChapterProps,
} from './Chapters';

const CHAPTER_COMPONENTS: Record<SlideId, ComponentType<ChapterProps>> = {
  cover: CoverChapter,
  overview: OverviewChapter,
  biggest: BiggestChapter,
  month: PeakMonthChapter,
  recipients: RecipientsChapter,
  categories: CategoriesChapter,
  'active-day': ActiveDayChapter,
  fees: FeesChapter,
  personality: PersonalityChapter,
  observations: ObservationsChapter,
  finale: FinaleChapter,
};

/** Time each chapter stays on screen before the story turns the page by itself. */
const SLIDE_MS: Record<SlideId, number> = {
  cover: 8500,
  overview: 10500,
  biggest: 9500,
  month: 10500,
  recipients: 10500,
  categories: 11000,
  'active-day': 10500,
  fees: 9500,
  personality: 11500,
  observations: 12000,
  finale: 11000,
};

const TRANSITION_MS = 460;
/** Hover-to-pause only makes sense with a real pointer; touch uses hold-to-pause. */
const hoverPauseEnabled = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

interface StoryScreenProps {
  statement: Statement;
  analysis: Analysis;
  initialIndex?: number;
  onIndexChange?: (index: number) => void;
  /** True while an overlay (Share Studio) is open — pauses auto-play. */
  paused?: boolean;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  music: ThemeMusicController;
  onShare: (slide: SlideId) => void;
  onOpenSummary: () => void;
  onOpenRecap: () => void;
  onOpenVideo: () => void;
  onExit: () => void;
}

interface Outgoing {
  index: number;
  direction: 1 | -1;
  key: number;
}

type SocialPlatform = 'x' | 'whatsapp' | 'instagram';

export function StoryScreen({
  statement,
  analysis,
  initialIndex = 0,
  onIndexChange,
  paused = false,
  theme,
  onThemeChange,
  music,
  onShare,
  onOpenSummary,
  onOpenRecap,
  onOpenVideo,
  onExit,
}: StoryScreenProps) {
  const chapters = useMemo(() => buildChapters(analysis), [analysis]);
  const startIndex = Math.min(Math.max(0, initialIndex), Math.max(0, chapters.length - 1));
  const [index, setIndex] = useState(startIndex);
  const indexRef = useRef(startIndex);
  const [outgoing, setOutgoing] = useState<Outgoing | null>(null);
  const timerRef = useRef<number | null>(null);
  const pointerRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const currentSlideRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  /* Auto-play: on by default, off under prefers-reduced-motion (the Play button can still start it). */
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const [holding, setHolding] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [socialBusy, setSocialBusy] = useState<SocialPlatform | null>(null);
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef<number | null>(null);
  const [pageHidden, setPageHidden] = useState(() => (typeof document !== 'undefined' ? document.hidden : false));
  const progressRef = useRef(playing ? 0 : 1);
  const fillRef = useRef<HTMLSpanElement | null>(null);

  const current = chapters[index] ?? chapters[0];

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 5200);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  /* Quick-share icons in the footer. X and WhatsApp open with the caption ready (attach the
     card from Share Studio); Instagram saves the card + caption, or uses the native share sheet. */
  const handleSocialShare = useCallback(
    async (platform: SocialPlatform) => {
      if (socialBusy) return;
      setSocialBusy(platform);
      try {
        const options = { hideAmounts: false, hideNames: false };
        const caption = buildCaption(statement, analysis, current.id, options);
        if (platform === 'x' || platform === 'whatsapp') {
          const copied = await copyText(caption);
          openIntent(platform === 'x' ? xIntentUrl(caption) : whatsappIntentUrl(caption));
          const label = platform === 'x' ? 'X' : 'WhatsApp';
          showToast(copied ? `${label} opened with your caption copied. Add the card from Share Studio.` : `${label} opened.`);
          return;
        }
        const canvas = await renderShareCard({ slide: current.id, format: 'portrait', statement, analysis, options });
        const fileName = shareFileName(statement, current.id, 'portrait', options);
        if (canNativeShareFiles()) {
          const outcome = await shareCanvasFile(canvas, fileName, caption);
          if (outcome === 'shared') {
            showToast('Shared to Instagram from your share sheet.');
            return;
          }
          if (outcome === 'cancelled') {
            showToast('Share cancelled.');
            return;
          }
        }
        const blob = await canvasToBlob(canvas);
        downloadBlob(blob, fileName);
        const copied = await copyText(caption);
        showToast(copied ? 'Card saved and caption copied. Open Instagram and paste.' : 'Card saved. Open Instagram to post it.');
      } catch (error) {
        showToast(error instanceof Error && error.message ? error.message : 'That share did not work. Try Share Studio instead.');
      } finally {
        setSocialBusy(null);
      }
    },
    [analysis, current.id, showToast, socialBusy, statement],
  );

  const paintFill = useCallback((value: number) => {
    const el = fillRef.current;
    if (el) el.style.transform = `scaleX(${Math.max(0, Math.min(1, value))})`;
  }, []);

  const setFill = (el: HTMLSpanElement | null) => {
    fillRef.current = el;
    if (el) el.style.transform = `scaleX(${progressRef.current})`;
  };

  const goTo = useCallback(
    (next: number) => {
      const target = Math.min(chapters.length - 1, Math.max(0, next));
      if (target === indexRef.current) return;
      const direction: 1 | -1 = target > indexRef.current ? 1 : -1;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      progressRef.current = 0;
      paintFill(0);
      setOutgoing({ index: indexRef.current, direction, key: Date.now() });
      indexRef.current = target;
      setIndex(target);
      onIndexChange?.(target);
      timerRef.current = window.setTimeout(() => setOutgoing(null), reduced ? 30 : TRANSITION_MS);
    },
    [chapters.length, onIndexChange, reduced, paintFill],
  );

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  /* Pause auto-play whenever the tab is in the background. */
  useEffect(() => {
    const onVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  /* Warm the recap-video preparation as soon as the Wrapped starts: the heavy
     video module loads in the background, chapter cards are composed off-screen
     and cached for export. Phones only warm portrait; desktops also warm landscape. */
  useEffect(() => {
    let cancelled = false;
    let landscapeTimer = 0;
    const startTimer = window.setTimeout(() => {
      void import('../../lib/video/recap-video')
        .then(({ warmRecapVideo }) => {
          if (cancelled) return;
          void warmRecapVideo({ statement, analysis, format: 'portrait' }).catch(() => undefined);
          const mobile = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 900px)').matches;
          if (!mobile) {
            landscapeTimer = window.setTimeout(() => {
              if (!cancelled) void warmRecapVideo({ statement, analysis, format: 'landscape' }).catch(() => undefined);
            }, 1700);
          }
        })
        .catch(() => undefined);
    }, 1200);
    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      window.clearTimeout(landscapeTimer);
    };
  }, [statement, analysis]);

  /* Warm share-card fonts and renders immediately so the first preview appears at once. */
  useEffect(() => {
    void import('../../lib/share/cards')
      .then((cards) => cards.warmShareRenderAssets())
      .catch(() => undefined);
  }, []);

  /* Decode the selected theme preview for the video timeline in advance too. */
  const musicTrack = music.track;
  useEffect(() => {
    if (!musicTrack) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void Promise.all([import('../../lib/video/recap-video'), import('../../lib/music')])
        .then(([video, musicLib]) => {
          if (cancelled) return;
          musicLib.warmThemeAudioBuffer(musicTrack, video.recapVideoDurationMs(buildChapters(analysis).length));
        })
        .catch(() => undefined);
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [analysis, musicTrack]);

  /* Fit-to-viewport safety net. Desktop (>960px) gently scales a chapter down with CSS zoom
     when the window is too short for it. Mobile (≤720px) keeps its own full-viewport mobile
     layout, and this only trims a few percent when real statement copy runs long. Between
     721px and 960px chapters keep their natural size. */
  useEffect(() => {
    const viewport = viewportRef.current;
    const slide = currentSlideRef.current;
    if (!viewport || !slide) return;
    const chapter = slide.querySelector<HTMLElement>('.chapter');
    const inner = slide.querySelector<HTMLElement>('.chapter__inner');
    if (!chapter || !inner) return;
    let frame = 0;
    const fit = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        inner.style.zoom = '';
        const width = window.innerWidth;
        if (width > 720 && width <= 960) return;
        const cs = window.getComputedStyle(chapter);
        const pad = (Number.parseFloat(cs.paddingTop) || 0) + (Number.parseFloat(cs.paddingBottom) || 0);
        const mobile = width <= 720;
        const boxHeight = mobile ? chapter.clientHeight : viewport.clientHeight;
        const available = boxHeight - pad;
        /* On mobile, offsetHeight ignores the page-turn transform on the slide, so the
           measurement is already settled on the first frame. Desktop keeps its original
           measurement so the layout there stays byte-for-byte the same. */
        const natural = mobile ? inner.offsetHeight : inner.getBoundingClientRect().height;
        if (available > 0 && natural > available + 1) {
          const floor = mobile ? 0.55 : 0.6;
          const scale = Math.max(floor, Math.min(1, (available - 2) / natural));
          inner.style.zoom = String(Math.floor(scale * 1000) / 1000);
        }
      });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(viewport);
    let cancelled = false;
    /* One beat after the page turn, re-check the settled chapter (mobile only). */
    const settleTimer = window.setTimeout(() => {
      if (!cancelled && window.innerWidth <= 720) fit();
    }, TRANSITION_MS + 60);
    document.fonts?.ready.then(() => {
      if (!cancelled) fit();
    });
    return () => {
      cancelled = true;
      window.clearTimeout(settleTimer);
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      inner.style.zoom = '';
    };
  }, [index]);

  const goNext = useCallback(() => {
    if (indexRef.current >= chapters.length - 1) {
      onOpenSummary();
      return;
    }
    goTo(indexRef.current + 1);
  }, [chapters.length, goTo, onOpenSummary]);

  const goPrev = useCallback(() => {
    if (indexRef.current <= 0) return;
    goTo(indexRef.current - 1);
  }, [goTo]);

  const togglePlaying = useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      if (next && progressRef.current >= 0.999) {
        progressRef.current = 0;
        paintFill(0);
      }
      return next;
    });
  }, [paintFill]);

  /* The heart of the motion: one requestAnimationFrame loop drives both the progress
     line and the auto-advance, so pausing (hold, controls, dialog, hidden tab) resumes
     from the exact same spot. The stroke is painted straight to the DOM — no 60fps React
     re-renders while a chapter plays. */
  const slideMs = SLIDE_MS[current.id] ?? 10000;
  const autoActive = playing && !holding && !paletteOpen && !musicOpen && !paused && !pageHidden;

  useEffect(() => {
    if (index >= chapters.length - 1) {
      progressRef.current = 1;
      paintFill(1);
      return;
    }
    if (!autoActive) return;
    let raf = 0;
    let startedAt = performance.now() - progressRef.current * slideMs;
    const tick = (now: number) => {
      // Hovering the header, progress rail or footer (including the palette popover) holds
      // the timer without state: CSS :hover reflects the real pointer position even after
      // a popover unmounts under a stationary cursor. Touch devices skip this and rely on
      // hold-to-pause instead.
      if (hoverPauseEnabled && document.querySelector('.story-header:hover, .story-progress:hover, .story-controls:hover')) {
        startedAt = now - progressRef.current * slideMs;
        raf = window.requestAnimationFrame(tick);
        return;
      }
      const progress = Math.min(1, (now - startedAt) / slideMs);
      progressRef.current = progress;
      paintFill(progress);
      if (progress >= 1) {
        progressRef.current = 0;
        goNext();
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [autoActive, index, slideMs, chapters.length, goNext, paintFill]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (document.querySelector('dialog[open]') || document.querySelector('.theme-picker__panel')) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        goNext();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goPrev();
      } else if (event.key === ' ' || event.key === 'Spacebar') {
        // Let buttons and links keep their native Space activation.
        if (target?.closest('button, a, summary, [role="button"]')) return;
        if (indexRef.current >= chapters.length - 1) return;
        event.preventDefault();
        togglePlaying();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chapters.length, goNext, goPrev, togglePlaying]);

  const renderChapter = (chapter: StoryChapter) => {
    const Component = CHAPTER_COMPONENTS[chapter.id];
    if (!Component) return null;
    return (
      <Component
        statement={statement}
        analysis={analysis}
        onShare={onShare}
        onOpenSummary={onOpenSummary}
        onOpenRecap={onOpenRecap}
        onOpenVideo={onOpenVideo}
      />
    );
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    setHolding(true);
    if (event.pointerType === 'mouse') return;
    const target = event.target as HTMLElement;
    if (target.closest('button, a, summary, input, [data-no-swipe]')) return;
    pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const releaseHold = () => {
    setHolding(false);
    pointerRef.current = null;
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    setHolding(false);
    const start = pointerRef.current;
    if (!start || start.id !== event.pointerId) return;
    pointerRef.current = null;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const outgoingChapter = outgoing ? chapters[outgoing.index] : null;
  const isLast = index === chapters.length - 1;
  const personName = displayName(statement);

  return (
    <div className="story" role="region" aria-label="OPay Wrapped story" data-theme={theme}>
      <h1 className="sr-only">
        OPay Wrapped by Selim Abdulsalam{personName ? ` for ${personName}` : ''} · {statement.period.label}
      </h1>

      <header className="story-header">
        <div className="story-header__brand">
          <BrandLockup variant="light" showEdition={false} />
        </div>
        <p className="story-header__where" aria-live="polite">
          <span className="story-header__count">
            {String(current.number).padStart(2, '0')} / {String(chapters.length).padStart(2, '0')}
          </span>
          <span className="story-header__title">{current.title}</span>
        </p>
        <div className="story-header__actions">
          <button type="button" className="story-pill" onClick={onOpenSummary} aria-label="Open full summary" title="Full summary">
            <Icon name="grid" size={17} />
            <span className="story-pill__label">Full summary</span>
          </button>
          <button
            type="button"
            className={`story-icon-btn story-icon-btn--music${music.track ? ' has-track' : ' needs-track'}`}
            onClick={() => setMusicOpen(true)}
            aria-label={music.track ? `Theme music: ${music.track.title} by ${music.track.artist}. Change track` : 'Choose your theme music'}
            title={music.track ? `Theme music: ${music.track.title} by ${music.track.artist}` : 'Choose your theme music'}
            aria-haspopup="dialog"
          >
            <Icon name="music" size={18} />
            {music.playing ? <span className="story-music-dot" aria-hidden="true" /> : null}
          </button>
          <ThemePicker theme={theme} onChange={onThemeChange} tone="dark" onOpenChange={setPaletteOpen} />
          <button type="button" className="story-icon-btn" onClick={onExit} aria-label="Exit Wrapped and go back to the home page" title="Exit">
            <Icon name="close" size={20} />
          </button>
        </div>
      </header>

      <nav className="story-progress" aria-label="Chapters">
        {chapters.map((chapter, chapterIndex) => (
          <button
            key={chapter.id}
            type="button"
            className={`story-progress__seg${chapterIndex === index ? ' is-current' : ''}${chapterIndex < index ? ' is-done' : ''}`}
            aria-label={`Chapter ${chapter.number}: ${chapter.title}`}
            aria-current={chapterIndex === index ? 'step' : undefined}
            onClick={() => goTo(chapterIndex)}
          >
            <span aria-hidden="true">
              {chapterIndex === index ? <span ref={setFill} className="story-progress__fill" /> : null}
            </span>
          </button>
        ))}
      </nav>

      <div
        ref={viewportRef}
        className="story__viewport"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={releaseHold}
        onPointerLeave={releaseHold}
      >
        {outgoing && outgoingChapter ? (
          <div
            key={`out-${outgoing.key}`}
            className={`story__slide story__slide--outgoing story__slide--out-${outgoing.direction === 1 ? 'forward' : 'back'}`}
            aria-hidden="true"
            inert
          >
            {renderChapter(outgoingChapter)}
          </div>
        ) : null}
        <div
          key={current.id}
          ref={currentSlideRef}
          className={`story__slide story__slide--current${outgoing ? ` story__slide--in-${outgoing.direction === 1 ? 'forward' : 'back'}` : ''}`}
        >
          {renderChapter(current)}
        </div>
      </div>

      <footer className="story-controls">
        <div className="story-controls__left">
          <button type="button" className="story-btn story-btn--ghost" onClick={goPrev} disabled={index === 0} aria-label="Back to previous chapter">
            <Icon name="arrow-left" size={20} />
            <span className="story-btn__label">Back</span>
          </button>
          {!isLast ? (
            <button
              type="button"
              className="story-btn story-btn--play"
              onClick={togglePlaying}
              aria-label={playing ? 'Pause auto-play' : 'Play auto-play'}
              title={playing ? 'Pause auto-play (Space)' : 'Play auto-play (Space)'}
            >
              <Icon name={playing ? 'pause' : 'play'} size={15} />
              <span className="story-btn__label">{playing ? 'Pause' : 'Play'}</span>
            </button>
          ) : null}
        </div>
        <div className="story-sharebar" role="group" aria-label="Share this chapter">
          <button
            type="button"
            className="story-btn story-btn--icon story-btn--share"
            onClick={() => onShare(current.id)}
            aria-label="Open Share Studio for this card"
            title="Share this card"
          >
            <Icon name="share" size={19} />
          </button>
          <button
            type="button"
            className="story-btn story-btn--icon story-btn--platform"
            onClick={() => void handleSocialShare('x')}
            disabled={socialBusy !== null}
            aria-label="Share on X"
            title="Share on X"
          >
            <Icon name="x-social" size={16} />
          </button>
          <button
            type="button"
            className="story-btn story-btn--icon story-btn--platform"
            onClick={() => void handleSocialShare('whatsapp')}
            disabled={socialBusy !== null}
            aria-label="Share on WhatsApp"
            title="Share on WhatsApp"
          >
            <Icon name="whatsapp" size={19} />
          </button>
          <button
            type="button"
            className="story-btn story-btn--icon story-btn--platform"
            onClick={() => void handleSocialShare('instagram')}
            disabled={socialBusy !== null}
            aria-label="Share on Instagram"
            title="Share on Instagram"
          >
            <Icon name="instagram" size={19} />
          </button>
        </div>
        <button type="button" className="story-btn story-btn--next" onClick={goNext}>
          <span>{isLast ? 'Full summary' : 'Next'}</span>
          <Icon name={isLast ? 'grid' : 'arrow-right'} size={20} />
        </button>
        <p className={`story-toast${toast ? ' is-visible' : ''}`} role="status" aria-live="polite">
          {toast}
        </p>
      </footer>

      {musicOpen ? <MusicModal music={music} onClose={() => setMusicOpen(false)} /> : null}
    </div>
  );
}
