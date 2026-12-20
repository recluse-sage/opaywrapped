import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { EDITION_THEMES, getTheme, type ThemeId } from '../lib/themes';
import { Icon } from './Icon';

interface ThemePickerProps {
  theme: ThemeId;
  onChange: (theme: ThemeId) => void;
  /** `dark` sits in the indigo story header; `light` sits on paper headers. */
  tone?: 'dark' | 'light';
  /** Lets the host pause auto-play while the palette panel is open. */
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

/**
 * Edition palette picker: a compact swatch button that opens a popover of
 * named colour stories. Choosing one recolours the Wrapped story and summary
 * live behind the panel, so it doubles as a preview.
 */
export function ThemePicker({ theme, onChange, tone = 'dark', onOpenChange, className }: ThemePickerProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const active = getTheme(theme);

  const setOpenState = useCallback(
    (next: boolean) => {
      setOpen(next);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );

  const close = useCallback(
    (restoreFocus = false) => {
      setOpenState(false);
      if (restoreFocus) window.requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
    },
    [setOpenState],
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) close(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    const focusTimer = window.setTimeout(() => {
      const selected =
        wrapRef.current?.querySelector<HTMLButtonElement>('.theme-option.is-selected') ??
        wrapRef.current?.querySelector<HTMLButtonElement>('.theme-option');
      selected?.focus({ preventScroll: true });
    }, 40);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, close]);

  /* Roving focus inside the radio group with the arrow keys. */
  const onPanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const options = [...(wrapRef.current?.querySelectorAll<HTMLButtonElement>('.theme-option') ?? [])];
    if (options.length === 0) return;
    event.preventDefault();
    const current = options.indexOf(document.activeElement as HTMLButtonElement);
    let next = current;
    if (event.key === 'ArrowDown') next = (current + 1 + options.length) % options.length;
    if (event.key === 'ArrowUp') next = (current - 1 + options.length) % options.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = options.length - 1;
    options[next]?.focus();
  };

  return (
    <div className={`theme-picker theme-picker--${tone}${className ? ` ${className}` : ''}`} ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className="theme-picker__trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`Colour palette. Current: ${active.name}. Change theme`}
        title={`Colour palette · ${active.name}`}
        onClick={() => setOpenState(!open)}
      >
        <Icon name="palette" size={19} />
      </button>

      {open ? (
        <div id={panelId} className="theme-picker__panel" role="dialog" aria-label="Edition palette" onKeyDown={onPanelKeyDown}>
          <div className="theme-picker__head">
            <span className="theme-picker__eyebrow">Edition palette</span>
            <p className="theme-picker__title">Choose your colour story</p>
            <p className="theme-picker__note">
              Recolours your Wrapped story and summary live. Share cards and the PDF keep the official OPay edition palette.
            </p>
          </div>

          <div className="theme-picker__list" role="radiogroup" aria-label="Colour themes">
            {EDITION_THEMES.map((item) => {
              const selected = item.id === theme;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`theme-option${selected ? ' is-selected' : ''}`}
                  onClick={() => onChange(item.id)}
                >
                  <span className="theme-option__swatch" aria-hidden="true">
                    {item.swatches.map((color) => (
                      <i key={color} style={{ background: color }} />
                    ))}
                  </span>
                  <span className="theme-option__copy">
                    <strong>{item.name}</strong>
                    <span>{item.tagline}</span>
                  </span>
                  <span className="theme-option__check" aria-hidden="true">
                    {selected ? <Icon name="check" size={15} /> : null}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="theme-picker__foot">
            <Icon name="spark" size={14} /> Saved for your next visit on this device. No statement data is stored.
          </p>
        </div>
      ) : null}
    </div>
  );
}
