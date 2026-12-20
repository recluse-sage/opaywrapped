import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ErrorScreen, ProcessingScreen, ValidationScreen } from './components/FlowScreens';
import { Landing } from './components/Landing';
import { PdfPasswordModal } from './components/PdfPasswordModal';
import type { ShareStudioMode } from './components/ShareStudio';
import { useThemeMusic } from './hooks/useThemeMusic';
import { trackPageView, trackWrappedCreated } from './lib/analytics';
import { analyzeStatement } from './lib/analyze';
import { DEMO_FILE_NAME } from './lib/demo-data';
import { loadStoredTheme, storeTheme, type ThemeId } from './lib/themes';
import {
  buildDemoStatement,
  friendlyParseError,
  parseStatementFile,
  validateFileBasics,
  type FriendlyError,
} from './lib/parse';
import type { Analysis, SlideId, Statement } from './lib/types';

/* Heavy screens are code-split so a first visit only downloads the landing bundle. They are
   prefetched while the statement is processing/validated, so the hand-off feels instant. */
const StoryScreen = lazy(() => import('./components/story/StoryScreen').then((module) => ({ default: module.StoryScreen })));
const SummaryScreen = lazy(() => import('./components/SummaryScreen').then((module) => ({ default: module.SummaryScreen })));
const ShareStudio = lazy(() => import('./components/ShareStudio').then((module) => ({ default: module.ShareStudio })));

type Stage = 'landing' | 'processing' | 'error' | 'validated' | 'story' | 'summary';
type SessionView = 'validated' | 'story' | 'summary';

interface ProcessingUI {
  fileName: string;
  isDemo: boolean;
  progress: number;
  stage: number;
}

interface RunTrack {
  run: number;
  file: File | null;
  fileName: string;
  isDemo: boolean;
  started: number;
  target: number;
  current: number;
  done: boolean;
  payload: { statement: Statement; analysis: Analysis } | null;
  demoBuilt: boolean;
}

interface ShareRequest {
  slide: SlideId;
  mode: ShareStudioMode;
}

const DEMO_DURATION_MS = 1500;
const TICK_MS = 50;

function stageForProgress(progress: number): number {
  if (progress < 20) return 0;
  if (progress < 42) return 1;
  if (progress < 62) return 2;
  if (progress < 84) return 3;
  return 4;
}

export function App() {
  const [stage, setStage] = useState<Stage>('landing');
  const [statement, setStatement] = useState<Statement | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [processing, setProcessing] = useState<ProcessingUI>({ fileName: '', isDemo: false, progress: 0, stage: 0 });
  const [error, setError] = useState<{ friendly: FriendlyError; fileName?: string } | null>(null);
  const [uploadError, setUploadError] = useState<FriendlyError | null>(null);
  const [pdfPrompt, setPdfPrompt] = useState<{ file: File; fileName: string; error?: string } | null>(null);
  const [share, setShare] = useState<ShareRequest | null>(null);
  const [storyIndex, setStoryIndex] = useState(0);
  const [lastView, setLastView] = useState<SessionView>('story');
  const [theme, setTheme] = useState<ThemeId>(() => loadStoredTheme());

  useEffect(() => {
    trackPageView('/');
  }, []);

  useEffect(() => {
    if (stage !== 'processing' && stage !== 'validated' && !(stage === 'landing' && statement)) return;
    void import('./components/story/StoryScreen');
    void import('./components/SummaryScreen');
    void import('./components/ShareStudio');
  }, [stage, statement]);
  const music = useThemeMusic(share !== null);

  useEffect(() => {
    if (stage !== 'story' && share === null) music.pause();
  }, [stage, share, music.pause]);

  const changeTheme = useCallback((next: ThemeId) => {
    setTheme(next);
    storeTheme(next);
  }, []);

  const runRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const trackRef = useRef<RunTrack | null>(null);
  const scrollTargetRef = useRef<string | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  /* Keep the document in sync with the active stage; jump to the top of each new screen. */
  useEffect(() => {
    document.body.dataset.stage = stage;
    const scrollTarget = scrollTargetRef.current;
    scrollTargetRef.current = null;
    if (scrollTarget) {
      const id = window.setTimeout(() => {
        document.getElementById(scrollTarget)?.scrollIntoView({ behavior: 'auto', block: 'start' });
      }, 80);
      return () => window.clearTimeout(id);
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [stage]);

  useEffect(
    () => () => {
      runRef.current += 1;
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    },
    [],
  );

  const failRun = useCallback(
    (run: number, cause: unknown, fileName?: string, file?: File | null) => {
      if (runRef.current !== run) return;
      runRef.current += 1;
      clearTimer();
      trackRef.current = null;
      const friendly = friendlyParseError(cause);
      if (friendly.code === 'PASSWORD_PDF' && file) {
        const wrongPassword = cause instanceof Error && /did not open/i.test(cause.message);
        setPdfPrompt({
          file,
          fileName: file.name,
          error: wrongPassword ? 'That password did not open this PDF. Check it and try again.' : undefined,
        });
        setStage('landing');
        return;
      }
      setError({ friendly, fileName });
      setStage('error');
    },
    [clearTimer],
  );

  const startProcessing = useCallback(
    (fileName: string, isDemo: boolean, file: File | null, password?: string) => {
      clearTimer();
      const run = runRef.current + 1;
      runRef.current = run;
      const track: RunTrack = {
        run,
        file,
        fileName,
        isDemo,
        started: performance.now(),
        target: 6,
        current: 0,
        done: false,
        payload: null,
        demoBuilt: false,
      };
      trackRef.current = track;
      setPdfPrompt(null);
      setUploadError(null);
      setError(null);
      setShare(null);
      setStoryIndex(0);
      setProcessing({ fileName, isDemo, progress: 0, stage: 0 });
      setStage('processing');

      timerRef.current = window.setInterval(() => {
        if (runRef.current !== run) return;
        const elapsed = performance.now() - track.started;

        if (isDemo && !track.done) {
          if (elapsed < DEMO_DURATION_MS) {
            track.target = 6 + (elapsed / DEMO_DURATION_MS) * 88;
          } else if (!track.demoBuilt) {
            track.demoBuilt = true;
            try {
              const demoStatement = buildDemoStatement();
              track.payload = { statement: demoStatement, analysis: analyzeStatement(demoStatement) };
              track.done = true;
              track.target = 100;
            } catch (cause) {
              failRun(run, cause, fileName);
              return;
            }
          }
        }

        const gap = track.target - track.current;
        if (gap > 0) track.current += Math.max(0.5, gap * 0.15);
        if (track.done && track.current > 99.2) track.current = 100;
        track.current = Math.min(100, track.current);

        if (track.done && track.current >= 100 && track.payload) {
          clearTimer();
          runRef.current = run + 1;
          trackRef.current = null;
          setStatement(track.payload.statement);
          setAnalysis(track.payload.analysis);
          setLastView('validated');
          setStoryIndex(0);
          setStage('validated');
          trackWrappedCreated(isDemo ? 'demo' : 'file');
          return;
        }

        setProcessing({
          fileName,
          isDemo,
          progress: track.current,
          stage: stageForProgress(track.current),
        });
      }, TICK_MS);

      if (file) {
        void parseStatementFile(
          file,
          (fraction) => {
            if (runRef.current !== run || track.done) return;
            track.target = Math.max(track.target, 8 + fraction * 84);
          },
          { password },
        )
          .then((parsed) => {
            if (runRef.current !== run) return;
            track.payload = { statement: parsed, analysis: analyzeStatement(parsed) };
            track.done = true;
            track.target = 100;
          })
          .catch((cause: unknown) => {
            if (runRef.current !== run) return;
            failRun(run, cause, file.name, file);
          });
      }
    },
    [clearTimer, failRun],
  );

  const runFile = useCallback(
    (file: File) => {
      try {
        validateFileBasics(file);
      } catch (cause) {
        setUploadError(friendlyParseError(cause));
        return;
      }
      startProcessing(file.name, false, file);
    },
    [startProcessing],
  );

  const runDemo = useCallback(() => {
    startProcessing(DEMO_FILE_NAME, true, null);
  }, [startProcessing]);

  const cancelProcessing = useCallback(() => {
    runRef.current += 1;
    clearTimer();
    trackRef.current = null;
    setStage('landing');
  }, [clearTimer]);

  const unlockPdf = useCallback(
    (password: string) => {
      if (!pdfPrompt) return;
      const { file, fileName } = pdfPrompt;
      setPdfPrompt(null);
      startProcessing(fileName, false, file, password);
    },
    [pdfPrompt, startProcessing],
  );

  const goHome = useCallback((from: SessionView, scrollTarget?: string) => {
    setLastView(from);
    if (scrollTarget) scrollTargetRef.current = scrollTarget;
    setStage('landing');
  }, []);

  const resumeSession = useCallback(() => {
    if (!statement || !analysis) return;
    setStage(lastView);
  }, [statement, analysis, lastView]);

  const startStory = useCallback(() => {
    setStoryIndex(0);
    setLastView('story');
    setStage('story');
  }, []);

  const openSummary = useCallback(() => {
    setLastView('summary');
    setStage('summary');
  }, []);

  const backToStory = useCallback(() => {
    setLastView('story');
    setStage('story');
  }, []);

  const retryFromError = useCallback(() => {
    scrollTargetRef.current = 'upload';
    setStage('landing');
  }, []);

  let screen: React.ReactNode;
  if (stage === 'processing') {
    screen = (
      <ProcessingScreen
        fileName={processing.fileName}
        isDemo={processing.isDemo}
        progress={processing.progress}
        stage={processing.stage}
        onCancel={cancelProcessing}
      />
    );
  } else if (stage === 'error' && error) {
    screen = (
      <ErrorScreen
        error={error.friendly}
        fileName={error.fileName}
        onRetry={retryFromError}
        onHome={() => goHome('story')}
      />
    );
  } else if (stage === 'validated' && statement && analysis) {
    screen = (
      <ValidationScreen
        statement={statement}
        onStart={startStory}
        onChooseAnother={() => goHome('validated', 'upload')}
        onHome={() => goHome('validated')}
      />
    );
  } else if (stage === 'story' && statement && analysis) {
    screen = (
      <StoryScreen
        statement={statement}
        analysis={analysis}
        initialIndex={storyIndex}
        onIndexChange={setStoryIndex}
        paused={share !== null}
        theme={theme}
        onThemeChange={changeTheme}
        music={music}
        onShare={(slide) => setShare({ slide, mode: 'card' })}
        onOpenSummary={openSummary}
        onOpenRecap={() => setShare({ slide: 'finale', mode: 'recap' })}
        onOpenVideo={() => setShare({ slide: 'finale', mode: 'video' })}
        onExit={() => goHome('story')}
      />
    );
  } else if (stage === 'summary' && statement && analysis) {
    screen = (
      <SummaryScreen
        statement={statement}
        analysis={analysis}
        onBackToStory={backToStory}
        onHome={() => goHome('summary')}
        onShare={(slide) => setShare({ slide, mode: 'card' })}
        onOpenRecap={() => setShare({ slide: 'finale', mode: 'recap' })}
        theme={theme}
        onThemeChange={changeTheme}
      />
    );
  } else {
    screen = (
      <Landing
        onFile={runFile}
        onDemo={runDemo}
        uploadError={uploadError}
        onDismissError={() => setUploadError(null)}
        hasSession={statement !== null && analysis !== null}
        sessionFileName={statement?.meta.fileName}
        onResume={resumeSession}
      />
    );
  }

  return (
    <>
      <Suspense fallback={<div className="lazy-screen" aria-hidden="true" />}>{screen}</Suspense>
      {share && statement && analysis ? (
        <Suspense fallback={null}>
          <ShareStudio
            initialSlide={share.slide}
            initialMode={share.mode}
            statement={statement}
            analysis={analysis}
            music={music}
            onClose={() => setShare(null)}
          />
        </Suspense>
      ) : null}
      {pdfPrompt ? (
        <PdfPasswordModal
          fileName={pdfPrompt.fileName}
          error={pdfPrompt.error}
          onUnlock={unlockPdf}
          onCancel={() => setPdfPrompt(null)}
        />
      ) : null}
    </>
  );
}

export default App;
