import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { Icon } from './Icon';

interface PdfPasswordModalProps {
  fileName: string;
  error?: string;
  onUnlock: (password: string) => void;
  onCancel: () => void;
}

/** Password prompt for encrypted PDF statements. Everything stays in this tab. */
export function PdfPasswordModal({ fileName, error, onUnlock, onCancel }: PdfPasswordModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => {
      window.clearTimeout(timer);
      document.documentElement.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    if (error) inputRef.current?.focus();
  }, [error]);

  const onDialogClick = (event: ReactMouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside =
      event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
    if (outside) onCancel();
  };

  return (
    <dialog
      ref={dialogRef}
      className="pdf-lock"
      aria-labelledby="pdf-lock-title"
      onClick={onDialogClick}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <form
        className="pdf-lock__body"
        onSubmit={(event) => {
          event.preventDefault();
          if (!password) return;
          onUnlock(password);
        }}
      >
        <div className="pdf-lock__icon" aria-hidden="true">
          <Icon name="lock" size={22} />
        </div>
        <h2 id="pdf-lock-title">This PDF is locked.</h2>
        <p className="pdf-lock__file">
          <Icon name="file" size={15} /> {fileName}
        </p>
        <p className="pdf-lock__lead">
          Enter the password that opens this file. It stays in this tab and is never sent anywhere. Use the PDF password, not
          your OPay app PIN.
        </p>
        <label className="pdf-lock__label" htmlFor="pdf-lock-password">
          PDF password
        </label>
        <input
          ref={inputRef}
          id="pdf-lock-password"
          className="pdf-lock__input"
          type="password"
          autoComplete="off"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'pdf-lock-error' : undefined}
        />
        {error ? (
          <p className="pdf-lock__error" id="pdf-lock-error" role="alert">
            <Icon name="alert" size={15} /> {error}
          </p>
        ) : null}
        <div className="pdf-lock__actions">
          <button type="submit" className="btn btn--primary" disabled={!password}>
            Unlock PDF <Icon name="arrow-right" size={18} />
          </button>
          <button type="button" className="btn btn--ghost" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
