import { useEffect, useId, useRef, useState } from 'react';
import type { FriendlyError } from '../lib/parse';
import { BRAND } from '../lib/brand';
import { Icon } from './Icon';
import { prefersReducedMotion } from './Motion';

interface UploadDeskProps {
  onFile: (file: File) => void;
  onDemo: () => void;
  error: FriendlyError | null;
  onDismissError: () => void;
  hasSession: boolean;
  sessionFileName?: string;
  onResume: () => void;
  inOverlay?: boolean;
}

const ACCEPT = '.pdf,.xlsx,.xls,.csv,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';

export function UploadDesk({ onFile, onDemo, error, onDismissError, hasSession, sessionFileName, onResume, inOverlay = false }: UploadDeskProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const helpId = `${inputId}-help`;

  useEffect(() => {
    if (!error) return;
    if (!inOverlay) {
      document.getElementById('upload')?.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'start',
      });
    }
    const timer = window.setTimeout(() => errorRef.current?.focus({ preventScroll: true }), 320);
    return () => window.clearTimeout(timer);
  }, [error, inOverlay]);

  const choose = () => inputRef.current?.click();

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onFile(file);
  };

  return (
    <div className="upload-desk">
      <div className="upload-desk__intro">
        <p className="kicker kicker--ink">The upload desk</p>
        <h2 className="upload-desk__title">Drop the statement. Get the story.</h2>
        <p className="upload-desk__lead">
          Your downloaded OPay statement goes in. A year of receipts, a money personality and a few things you forgot you did come out.
        </p>
        <ul className="upload-desk__facts">
          <li>
            <Icon name="lock" size={18} />
            <span>Processed on this device. Nothing is uploaded or stored.</span>
          </li>
          <li>
            <Icon name="receipt" size={18} />
            <span>PDF, XLSX or CSV straight from the OPay app. Up to 25 MB.</span>
          </li>
          <li>
            <Icon name="shield" size={18} />
            <span>No OPay login, PIN, OTP or card details. Ever.</span>
          </li>
        </ul>
        <div className="upload-desk__sample">
          <span>No statement handy?</span>
          <button type="button" className="text-link" onClick={onDemo}>
            Try the sample demo <Icon name="arrow-right" size={18} />
          </button>
          <a
            className="text-link text-link--muted"
            href={`${import.meta.env.BASE_URL}samples/opay-wrapped-demo-2026.csv`}
            download="opay-wrapped-demo-2026.csv"
          >
            <Icon name="download" size={17} /> Download a sample CSV
          </a>
        </div>
      </div>

      <div className="upload-desk__panel">
        {hasSession ? (
          <div className="session-banner">
            <div>
              <span className="session-banner__label">Still open in this tab</span>
              <span className="session-banner__file">{sessionFileName ?? 'Your statement'}</span>
            </div>
            <button type="button" className="btn btn--ink btn--small" onClick={onResume}>
              Resume my Wrapped <Icon name="arrow-right" size={18} />
            </button>
          </div>
        ) : null}

        {error ? (
          <div className="upload-error" role="alert" aria-live="assertive" tabIndex={-1} ref={errorRef} id={errorId}>
            <div className="upload-error__head">
              <span className="upload-error__icon" aria-hidden="true">
                <Icon name="alert" size={22} />
              </span>
              <div>
                <p className="kicker kicker--error">Statement not read</p>
                <h3>{error.title}</h3>
              </div>
            </div>
            <p className="upload-error__message">{error.message}</p>
            <ul className="upload-error__hints">
              {error.hints.map((hint) => (
                <li key={hint}>{hint}</li>
              ))}
            </ul>
            <div className="upload-error__actions">
              <button type="button" className="btn btn--ink btn--small" onClick={choose}>
                Try another file <Icon name="upload" size={18} />
              </button>
              <button type="button" className="text-link text-link--muted" onClick={onDismissError}>
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        <div
          className={`dropzone${dragging ? ' dropzone--dragging' : ''}`}
          onDragEnter={(event) => {
            event.preventDefault();
            dragDepth.current += 1;
            setDragging(true);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
          }}
          onDragLeave={(event) => {
            event.preventDefault();
            dragDepth.current = Math.max(0, dragDepth.current - 1);
            if (dragDepth.current === 0) setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            dragDepth.current = 0;
            setDragging(false);
            handleFiles(event.dataTransfer.files);
          }}
        >
          <span className="dropzone__dash" aria-hidden="true" />
          <div className="dropzone__art" aria-hidden="true">
            <span className="dropzone__loop" />
            <Icon name="upload" size={34} />
          </div>
          <p className="dropzone__title">{dragging ? 'Drop it. It stays on this device.' : 'Drag your OPay statement here'}</p>
          <p className="dropzone__hint" id={helpId}>
            PDF, XLSX or CSV · one file · up to 25 MB
          </p>
          <label htmlFor={inputId} className="sr-only">
            Upload your OPay statement (PDF, XLSX or CSV)
          </label>
          <input
            ref={inputRef}
            id={inputId}
            className="dropzone__input"
            type="file"
            accept={ACCEPT}
            aria-describedby={`${helpId}${error ? ` ${errorId}` : ''}`}
            onChange={(event) => {
              handleFiles(event.target.files);
              event.target.value = '';
            }}
          />
          <button type="button" className="btn btn--paper dropzone__button" onClick={choose}>
            Choose a statement <Icon name="arrow-right" size={20} />
          </button>
          <p className="dropzone__privacy">
            <Icon name="lock" size={15} /> {BRAND.privacy}
          </p>
        </div>
        <p className="upload-desk__fineprint">
          Scanned images and screenshots saved as PDF cannot be read. If a PDF will not open, export Excel or CSV from OPay instead.
        </p>
      </div>
    </div>
  );
}
