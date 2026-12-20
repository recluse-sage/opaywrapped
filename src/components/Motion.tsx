import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface CounterProps {
  value: number;
  format?: (value: number) => string;
  duration?: number;
  /** Wait this long before counting so figures land after their card settles. */
  delay?: number;
  className?: string;
  start?: boolean;
}

/** Animated figure. Screen readers always receive the final value, never intermediate frames. */
export function Counter({
  value,
  format = (v) => Math.round(v).toLocaleString('en-NG'),
  duration = 1000,
  delay = 0,
  className,
  start = true,
}: CounterProps) {
  const [display, setDisplay] = useState(start && delay <= 0 ? 0 : value);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    const showFinal = () => setDisplay(value);
    if (!start) {
      setDisplay(value);
      return;
    }
    if (prefersReducedMotion() || duration <= 0 || typeof requestAnimationFrame === 'undefined') {
      showFinal();
      return;
    }
    let cancelled = false;
    let startedAt = 0;
    const tick = (now: number) => {
      if (cancelled) return;
      const progress = Math.min(1, (now - startedAt) / duration);
      // easeOutCubic: quick off the mark, long soft landing.
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(value * eased);
      if (progress < 1) frameRef.current = requestAnimationFrame(tick);
    };
    setDisplay(0);
    const begin = () => {
      if (cancelled) return;
      startedAt = performance.now();
      frameRef.current = requestAnimationFrame(tick);
    };
    let timer: number | undefined;
    if (delay > 0) timer = window.setTimeout(begin, delay);
    else begin();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
    };
  }, [value, duration, delay, start]);

  const finalText = format(value);
  return (
    <span className={['counter', className].filter(Boolean).join(' ')} data-final={finalText}>
      <span aria-hidden="true">{format(display)}</span>
      <span className="sr-only">{finalText}</span>
    </span>
  );
}

interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: 'div' | 'section' | 'article' | 'li' | 'figure';
  id?: string;
}

/**
 * Progressive scroll reveal. Content is visible by default; only elements that
 * begin below the fold are briefly prepared for an entrance, with a fallback timer.
 */
export function Reveal({ children, className, delay = 0, as = 'div', id }: RevealProps) {
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Content is always visible at rest. When an element first enters view we add
    // one restrained entrance animation; if observers never run, nothing is hidden.
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -4% 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const Tag = as;
  const style = { '--reveal-delay': `${delay}ms` } as CSSProperties;
  return (
    <Tag
      id={id}
      ref={ref as never}
      className={['reveal', shown ? 'reveal--shown' : '', className].filter(Boolean).join(' ')}
      style={style}
    >
      {children}
    </Tag>
  );
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return reduced;
}
