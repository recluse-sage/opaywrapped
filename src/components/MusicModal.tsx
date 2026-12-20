import { useCallback, useEffect, useRef } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { Icon } from './Icon';

/**
 * The Wrapped soundtrack. A single, official YouTube embed loaded only when the
 * listener opens the mini player — nothing loads from YouTube before that click.
 */
export const SOUNDTRACK = {
  videoId: 'CQLsdm1ZYAw',
  title: 'Calm Down',
  artist: 'Rema',
  url: 'https://www.youtube.com/watch?v=CQLsdm1ZYAw',
} as const;

interface MusicModalProps {
  onClose: () => void;
}

export function MusicModal({ onClose }: MusicModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closedRef = useRef(false);

  const requestClose = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    onClose();
  }, [onClose]);

  const closeDialog = useCallback(() => {
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
    requestClose();
  }, [requestClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ('closedBy' in dialog) dialog.setAttribute('closedby', 'any');
    else dialog.setAttribute('closedby', 'none');
    if (!dialog.open) dialog.showModal();
    // No cleanup close here: removing the open dialog from the DOM tears down the tab-layer
    // entry and stops the iframe, and avoids StrictMode's setup→cleanup→setup firing onClose.
  }, []);

  const onDialogClick = (event: ReactMouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside =
      event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
    if (outside) closeDialog();
  };

  const origin = typeof window !== 'undefined' ? `&origin=${encodeURIComponent(window.location.origin)}` : '';
  const embedUrl = `https://www.youtube-nocookie.com/embed/${SOUNDTRACK.videoId}?autoplay=1&rel=0&modestbranding=1&playsinline=1${origin}`;

  return (
    <dialog
      ref={dialogRef}
      className="music-modal"
      aria-labelledby="music-title"
      onClick={onDialogClick}
      onClose={requestClose}
      onCancel={(event) => {
        event.preventDefault();
        closeDialog();
      }}
    >
      <div className="music-modal__body">
        <div className="music-modal__head">
          <div>
            <p className="music-modal__eyebrow">Wrapped soundtrack</p>
            <h2 className="music-modal__title" id="music-title">
              {SOUNDTRACK.title}
            </h2>
            <p className="music-modal__artist">{SOUNDTRACK.artist}</p>
          </div>
          <button type="button" className="story-icon-btn music-modal__close" onClick={closeDialog} aria-label="Close soundtrack player" title="Close">
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className="music-modal__frame">
          <iframe
            src={embedUrl}
            title={`${SOUNDTRACK.title} — ${SOUNDTRACK.artist} (official video)`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>

        <div className="music-modal__foot">
          <p>
            <Icon name="info" size={14} /> Plays from YouTube when this opens — needs internet. Your statement never leaves this tab.
          </p>
          <a href={SOUNDTRACK.url} target="_blank" rel="noopener noreferrer" className="text-link music-modal__link">
            Open on YouTube <Icon name="arrow-up-right" size={15} />
          </a>
        </div>
      </div>
    </dialog>
  );
}
