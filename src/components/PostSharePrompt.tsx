import { useCallback, useEffect, useRef, useState } from 'react';
import { submitSupportNote, type SupportCategory } from '../lib/support';
import { Icon } from './Icon';

export type PostShareKind = 'card' | 'pdf' | 'video';

interface PostSharePromptProps {
  open: boolean;
  kind: PostShareKind | null;
  onClose: () => void;
}

type PromptView = 'main' | 'support' | 'feedback';

const SHARE_URL = 'https://opaywrapped.selimabdulsalam.com/';
const SHARE_TEXT = 'I just wrapped my year in money with OPay Wrapped.';
const FEEDBACK_CATEGORIES = ['Say hello', 'Recommendation', 'Report a problem', 'Data looks off'] as const;

const FEEDBACK_MAP: Record<(typeof FEEDBACK_CATEGORIES)[number], SupportCategory> = {
  'Say hello': 'talk',
  Recommendation: 'recommendation',
  'Report a problem': 'report',
  'Data looks off': 'report',
};

function shareIntents() {
  const text = `${SHARE_TEXT} ${SHARE_URL}`;
  return {
    text,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(text)}`,
  };
}

/**
 * Tiny post-export popup: quick share actions, a support card and a short
 * feedback form. Rendered inside Share Studio so it stays in the dialog's
 * top layer above the studio UI.
 */
export function PostSharePrompt({ open, kind, onClose }: PostSharePromptProps) {
  const [view, setView] = useState<PromptView>('main');
  const [category, setCategory] = useState<(typeof FEEDBACK_CATEGORIES)[number]>('Say hello');
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [sendingNote, setSendingNote] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    setView('main');
    setNotice('');
    setMessage('');
    setSendingNote(false);
    setCategory('Say hello');
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target && target.closest('.post-share')) return;
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [open, kind, onClose]);

  /* Keep the popup tiny: auto-dismiss the main view, but stay open while the
     listener is reading support or writing a note. */
  useEffect(() => {
    if (!open || view !== 'main') return undefined;
    timerRef.current = window.setTimeout(() => onClose(), 6000);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [open, view, onClose]);

  const copyLink = useCallback(async () => {
    const { text } = shareIntents();
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Link copied.');
    } catch {
      setNotice('Could not copy automatically.');
    }
    window.setTimeout(() => onClose(), 650);
  }, [onClose]);

  const openLink = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const shareOut = (url: string) => {
    openLink(url);
    onClose();
  };

  const feedbackText = useCallback(() => {
    return `Category: ${category}\n\n${message.trim()}`;
  }, [category, message]);

  const copyFeedback = useCallback(async () => {
    if (!message.trim()) return;
    try {
      await navigator.clipboard.writeText(feedbackText());
      setNotice('Message copied.');
    } catch {
      setNotice('Could not copy automatically.');
    }
    window.setTimeout(() => onClose(), 650);
  }, [feedbackText, message, onClose]);

  const sendFeedback = async () => {
    if (!message.trim() || sendingNote) return;
    setSendingNote(true);
    setNotice('');
    try {
      await submitSupportNote({
        category: FEEDBACK_MAP[category],
        message,
        page: '/support/',
      });
      setNotice('Note sent. Thank you.');
      window.setTimeout(() => onClose(), 900);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'The note could not be sent. Try again.');
    } finally {
      setSendingNote(false);
    }
  };

  if (!open) return null;

  const intents = shareIntents();

  return (
    <aside
      className="post-share"
      role="region"
      aria-label={view === 'main' ? 'Share OPay Wrapped' : view === 'support' ? 'Support OPay Wrapped' : 'Send feedback'}
    >
      <div className="post-share__top">
        <span className="post-share__eyebrow">
          {kind === 'video' ? 'Video saved' : kind === 'pdf' ? 'Recap saved' : 'Card saved'}
        </span>
        <button
          ref={closeRef}
          type="button"
          className="post-share__close"
          onClick={onClose}
          aria-label="Close share popup"
          title="Close"
        >
          <Icon name="close" size={15} />
        </button>
      </div>

      {view === 'main' ? (
        <>
          <p className="post-share__title">Pass it on.</p>
          <p className="post-share__lead">Send OPay Wrapped to someone who would enjoy the receipts.</p>
          <div className="post-share__row" role="group" aria-label="Quick share">
            <button
              type="button"
              className="post-share__icon-btn"
              onClick={() => shareOut(intents.x)}
              aria-label="Share on X"
              title="Share on X"
            >
              <Icon name="x-social" size={16} />
            </button>
            <button
              type="button"
              className="post-share__icon-btn"
              onClick={() => shareOut(intents.whatsapp)}
              aria-label="Share on WhatsApp"
              title="Share on WhatsApp"
            >
              <Icon name="whatsapp" size={19} />
            </button>
            <button
              type="button"
              className="post-share__icon-btn"
              onClick={() => void copyLink()}
              aria-label="Copy share link"
              title="Copy share link"
            >
              <Icon name="copy" size={16} />
            </button>
            <span className="post-share__notice" role="status" aria-live="polite">
              {notice}
            </span>
          </div>
          <div className="post-share__more">
            <button
              type="button"
              className="post-share__text-btn"
              onClick={() => {
                setNotice('');
                setView('support');
              }}
              aria-label="Support the project"
              title="Support the project"
            >
              <Icon name="heart" size={16} /> Support
            </button>
            <button
              type="button"
              className="post-share__text-btn"
              onClick={() => {
                setNotice('');
                setView('feedback');
              }}
              aria-label="Send feedback"
              title="Send feedback"
            >
              <Icon name="info" size={16} /> Feedback
            </button>
          </div>
        </>
      ) : null}

      {view === 'support' ? (
        <div className="post-share__panel">
          <p className="post-share__title">
            <Icon name="heart" size={17} /> Support the project
          </p>
          <p className="post-share__lead">
            OPay Wrapped is free and independent. Pass it on to someone who would enjoy it, or bless the pot if it made you
            smile.
          </p>
          <div className="post-share__actions">
            <a className="post-share__btn post-share__btn--primary" href={`${import.meta.env.BASE_URL}support/`}>
              Bless my OPay 😂
            </a>
            <button type="button" className="post-share__btn" onClick={() => setView('main')}>
              Share it
            </button>
          </div>
          <button type="button" className="post-share__back" onClick={() => setView('main')}>
            <Icon name="arrow-left" size={14} /> Back
          </button>
        </div>
      ) : null}

      {view === 'feedback' ? (
        <div className="post-share__panel">
          <p className="post-share__title">
            <Icon name="info" size={17} /> Send a note
          </p>
          <label className="post-share__label" htmlFor="post-share-category">
            Category
          </label>
          <select
            id="post-share-category"
            className="post-share__select"
            value={category}
            onChange={(event) => setCategory(event.target.value as (typeof FEEDBACK_CATEGORIES)[number])}
          >
            {FEEDBACK_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <label className="post-share__label" htmlFor="post-share-message">
            Message
          </label>
          <textarea
            id="post-share-message"
            className="post-share__textarea"
            rows={4}
            maxLength={2000}
            value={message}
            placeholder="Write your message here."
            onChange={(event) => {
              setMessage(event.target.value);
              setNotice('');
            }}
          />
          <div className="post-share__actions">
            <button
              type="button"
              className="post-share__btn post-share__btn--primary"
              onClick={() => void sendFeedback()}
              disabled={!message.trim() || sendingNote}
            >
              {sendingNote ? 'Sending...' : 'Send note'}
            </button>
            <button type="button" className="post-share__btn" onClick={() => void copyFeedback()} disabled={!message.trim()}>
              Copy message
            </button>
          </div>
          <p className="post-share__fine" role="status" aria-live="polite">
            {notice || 'Goes to the inbox. Add an email on the support page if you want a reply.'}
          </p>
          <button type="button" className="post-share__back" onClick={() => setView('main')}>
            <Icon name="arrow-left" size={14} /> Back
          </button>
        </div>
      ) : null}
    </aside>
  );
}
