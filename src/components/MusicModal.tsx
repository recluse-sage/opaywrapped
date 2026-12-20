import { useCallback, useEffect, useRef } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { ThemeMusicController } from '../hooks/useThemeMusic';
import { Icon } from './Icon';
import { MusicPicker } from './MusicPicker';

interface MusicModalProps {
  music: ThemeMusicController;
  onClose: () => void;
}

/**
 * Native theme-music picker. Deezer results appear as the listener types, and
 * 30-second previews stream only after a track is chosen. No YouTube iframe,
 * no autoplay.
 */
export function MusicModal({ music, onClose }: MusicModalProps) {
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
    // No cleanup close here: removing the open dialog from the DOM tears down the
    // tab-layer entry, and avoids StrictMode's setup→cleanup→setup firing onClose.
  }, []);

  const onDialogClick = (event: ReactMouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside =
      event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
    if (outside) closeDialog();
  };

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
            <p className="music-modal__eyebrow">Your Wrapped, scored</p>
            <h2 className="music-modal__title" id="music-title">
              Pick your theme music
            </h2>
            <p className="music-modal__artist">Search for a song or artist. It plays on repeat while you flip through, and comes with your recap video.</p>
          </div>
          <button
            type="button"
            className="music-modal__close"
            onClick={closeDialog}
            aria-label="Close theme music picker"
            title="Close"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <MusicPicker music={music} label="Theme music" />

        {music.error ? (
          <p className="music-modal__error" role="alert">
            <Icon name="alert" size={15} /> {music.error}
          </p>
        ) : null}

        <div className="music-modal__foot">
          <p>
            <Icon name="info" size={14} /> 30-second previews stream from Deezer only when you pick a track. Needs
            internet; your statement never leaves this tab.
          </p>
          {music.track ? (
            <p className="music-modal__selected" role="status" aria-live="polite">
              <span className="music-modal__dot" aria-hidden="true" />
              {music.playing ? 'Now playing' : 'Selected'}: <strong>{music.track.title}</strong> by {music.track.artist}
            </p>
          ) : (
            <p className="music-modal__helper">
              <Icon name="spark" size={14} /> Pick a theme track to bring your Wrapped to life.
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
