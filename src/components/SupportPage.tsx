import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { AuthorCredit, BrandLockup } from './Brand';
import { Icon } from './Icon';
import { trackPageView } from '../lib/analytics';
import { BRAND } from '../lib/brand';
import { RENDERS, renderSrcSet } from '../lib/renders';
import {
  clampBlessAmount,
  isValidEmail,
  loadPaystackInline,
  MAX_BLESS_NGN,
  MIN_BLESS_NGN,
  startBlessPayment,
  submitSupportNote,
  SUPPORT_CATEGORY_OPTIONS,
  SUPPORT_EMAIL,
  verifyBlessPayment,
  type SupportCategory,
} from '../lib/support';

const PRESETS = [500, 1000, 2000, 5000];
const HOME_URL = '../';

interface BlessReceipt {
  amount: number;
  reference: string;
  verified: boolean;
}

function naira(value: number): string {
  return `₦${Math.round(value).toLocaleString('en-NG')}`;
}

function categoryLabel(id: SupportCategory): string {
  return SUPPORT_CATEGORY_OPTIONS.find((option) => option.id === id)?.label ?? 'Note';
}

export function SupportPage() {
  const [amount, setAmount] = useState('1000');
  const [email, setEmail] = useState('');
  const [blessBusy, setBlessBusy] = useState(false);
  const [blessStatus, setBlessStatus] = useState('');
  const [blessError, setBlessError] = useState('');
  const [blessFieldErrors, setBlessFieldErrors] = useState<{ amount?: string; email?: string }>({});
  const [blessReceipt, setBlessReceipt] = useState<BlessReceipt | null>(null);

  const [category, setCategory] = useState<SupportCategory>('talk');
  const [name, setName] = useState('');
  const [noteEmail, setNoteEmail] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteStatus, setNoteStatus] = useState('');
  const [noteError, setNoteError] = useState('');
  const [noteFieldErrors, setNoteFieldErrors] = useState<{ message?: string; email?: string }>({});
  const [noteSent, setNoteSent] = useState(false);

  const blessReceiptRef = useRef<HTMLHeadingElement>(null);
  const noteReceiptRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    trackPageView('/support/');
  }, []);

  useEffect(() => {
    if (blessReceipt) blessReceiptRef.current?.focus({ preventScroll: true });
  }, [blessReceipt]);
  useEffect(() => {
    if (noteSent) noteReceiptRef.current?.focus({ preventScroll: true });
  }, [noteSent]);

  const amountNumber = Number(amount);
  const previewAmount = clampBlessAmount(amount);
  const amountLabel = previewAmount ? naira(previewAmount) : 'Paystack';

  const choosePreset = (value: number) => {
    setAmount(String(value));
    setBlessFieldErrors((previous) => ({ ...previous, amount: undefined }));
    setBlessError('');
  };

  const handleBlessSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (blessBusy) return;
    setBlessError('');
    setBlessStatus('');
    const errors: { amount?: string; email?: string } = {};
    if (!Number.isFinite(amountNumber) || amountNumber < MIN_BLESS_NGN || amountNumber > MAX_BLESS_NGN) {
      errors.amount = 'Choose an amount from ₦100 to ₦100,000.';
    }
    if (!isValidEmail(email)) {
      errors.email = 'Add a valid email so Paystack can send your receipt.';
    }
    if (Object.keys(errors).length > 0) {
      setBlessFieldErrors(errors);
      return;
    }
    setBlessFieldErrors({});
    setBlessBusy(true);
    try {
      setBlessStatus('Starting Paystack checkout...');
      await loadPaystackInline();
      const payment = await startBlessPayment({ amountNGN: amountNumber, email });
      setBlessStatus('Opening secure Paystack checkout...');
      const paystack = new window.PaystackPop!();
      paystack.resumeTransaction(payment.accessCode, {
        onSuccess: () => {
          setBlessStatus('Confirming your blessing...');
          void verifyBlessPayment(payment.reference).then((result) => {
            setBlessBusy(false);
            setBlessStatus('');
            setBlessReceipt({
              amount: result.amountNGN ?? payment.amount,
              reference: payment.reference,
              verified: result.verified,
            });
          });
        },
        onCancel: () => {
          setBlessBusy(false);
          setBlessStatus('Checkout closed. No charge was made.');
        },
        onError: () => {
          setBlessBusy(false);
          setBlessStatus('');
          setBlessError('Checkout could not finish. Please try again.');
        },
      });
    } catch (error) {
      setBlessBusy(false);
      setBlessStatus('');
      setBlessError(error instanceof Error ? error.message : 'Checkout could not start. Please try again.');
    }
  };

  const handleNoteSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (noteBusy) return;
    setNoteError('');
    setNoteStatus('');
    const errors: { message?: string; email?: string } = {};
    if (message.trim().length < 5) errors.message = 'Write a little more so the note makes sense.';
    if (noteEmail.trim() && !isValidEmail(noteEmail)) errors.email = 'That email does not look valid.';
    if (Object.keys(errors).length > 0) {
      setNoteFieldErrors(errors);
      return;
    }
    setNoteFieldErrors({});
    setNoteBusy(true);
    setNoteStatus('Sending your note...');
    try {
      await submitSupportNote({
        category,
        name,
        email: noteEmail,
        message,
        page: '/support/',
        website: honeypot,
      });
      setNoteBusy(false);
      setNoteStatus('');
      setNoteSent(true);
      setMessage('');
    } catch (error) {
      setNoteBusy(false);
      setNoteStatus('');
      setNoteError(error instanceof Error ? error.message : `The note could not be sent. Email ${SUPPORT_EMAIL} directly.`);
    }
  };

  return (
    <div className="support-page">
      <section className="support-hero">
        <div className="support-hero__rings" aria-hidden="true">
          <span />
          <span />
        </div>
        <header className="support-bar">
          <a className="support-bar__brand" href={HOME_URL} aria-label="OPay Wrapped home">
            <BrandLockup variant="light" showEdition />
          </a>
          <a className="support-bar__back" href={HOME_URL}>
            <Icon name="arrow-left" size={17} /> Back to Wrapped
          </a>
        </header>

        <div className="support-hero__inner">
          <div className="support-hero__copy">
            <p className="support-eyebrow">Support the project</p>
            <h1 className="support-title">
              Bless my <span className="support-title__mark">OPay</span>{' '}
              <span className="support-emoji" role="img" aria-label="laughing face">
                😂
              </span>
            </h1>
            <p className="support-lead">
              OPay Wrapped is free, independent and made to turn a boring statement into something worth sharing. If it made
              you smile, you can bless the pot. No pressure: passing it on is support too.
            </p>
            <ul className="support-pills" aria-label="Support highlights">
              <li>Paystack checkout</li>
              <li>Naira amounts</li>
              <li>No account needed</li>
            </ul>
          </div>
          <div className="support-hero__art" aria-hidden="true">
            <div className="support-hero__disc" />
            <img
              src={RENDERS.card}
              srcSet={renderSrcSet(RENDERS.card, RENDERS.cardSm)}
              sizes="(max-width: 720px) 66vw, 430px"
              width={1400}
              height={1400}
              alt=""
              draggable={false}
            />
            <span className="support-hero__sticker">😂</span>
            <span className="support-hero__tag">With receipts, and gratitude</span>
          </div>
        </div>
      </section>

      <main className="support-main">
        <div className="support-grid">
          <article className="support-card support-card--tip" aria-labelledby="bless-title">
            <div className="support-card__top">
              <span className="support-tag support-tag--mint">
                <Icon name="heart" size={15} /> Bless the pot
              </span>
              <span className="support-mini">Paystack</span>
            </div>

            {blessReceipt ? (
              <div className="support-receipt" role="status">
                <span className="support-receipt__icon" aria-hidden="true">
                  <Icon name="check" size={22} />
                </span>
                <p className="support-receipt__kicker">{blessReceipt.verified ? 'Blessing received' : 'Payment sent'}</p>
                <h2 ref={blessReceiptRef} tabIndex={-1}>
                  Thank you for blessing my OPay. 😂
                </h2>
                <p>
                  {blessReceipt.verified
                    ? `${naira(blessReceipt.amount)} went through. Paystack is sending your receipt to ${email.trim()}.`
                    : 'Your payment was sent. If confirmation is still pending, your Paystack receipt is your proof.'}
                </p>
                <div className="support-receipt__rows">
                  <div>
                    <span>Amount</span>
                    <strong>{naira(blessReceipt.amount)}</strong>
                  </div>
                  <div>
                    <span>Status</span>
                    <strong>{blessReceipt.verified ? 'Confirmed' : 'Pending confirmation'}</strong>
                  </div>
                  <div>
                    <span>Reference</span>
                    <strong>{blessReceipt.reference}</strong>
                  </div>
                </div>
                <div className="support-receipt__actions">
                  <button
                    type="button"
                    className="support-btn support-btn--primary"
                    onClick={() => {
                      setBlessReceipt(null);
                      setBlessError('');
                      setBlessStatus('');
                    }}
                  >
                    Bless again
                  </button>
                  <a className="support-btn" href={HOME_URL}>
                    Back to Wrapped
                  </a>
                </div>
              </div>
            ) : (
              <form className="support-form" onSubmit={(event) => void handleBlessSubmit(event)} noValidate>
                <h2 id="bless-title">Drop a blessing.</h2>
                <p className="support-card__lead">Pick an amount, add the email for your receipt, and Paystack handles the rest.</p>

                <fieldset className="support-field">
                  <legend>Amount</legend>
                  <div className="support-amounts" role="group" aria-label="Quick amounts">
                    {PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className={`support-amount${previewAmount === preset ? ' is-active' : ''}`}
                        aria-pressed={previewAmount === preset}
                        onClick={() => choosePreset(preset)}
                      >
                        {naira(preset)}
                      </button>
                    ))}
                  </div>
                  <label htmlFor="bless-amount">Or enter an amount (₦)</label>
                  <div className={`support-money${blessFieldErrors.amount ? ' has-error' : ''}`}>
                    <span aria-hidden="true">₦</span>
                    <input
                      id="bless-amount"
                      name="amount"
                      type="number"
                      inputMode="numeric"
                      min={MIN_BLESS_NGN}
                      max={MAX_BLESS_NGN}
                      step={100}
                      value={amount}
                      onChange={(event) => {
                        setAmount(event.target.value);
                        setBlessFieldErrors((previous) => ({ ...previous, amount: undefined }));
                      }}
                      onBlur={() => {
                        const normalized = clampBlessAmount(amount);
                        if (normalized !== null) setAmount(String(normalized));
                      }}
                      aria-invalid={Boolean(blessFieldErrors.amount)}
                      aria-describedby={`bless-amount-hint${blessFieldErrors.amount ? ' bless-amount-error' : ''}`}
                    />
                  </div>
                  <p className="support-hint" id="bless-amount-hint">
                    From ₦100 to ₦100,000. Amounts round to the nearest ₦100.
                  </p>
                  {blessFieldErrors.amount ? (
                    <p className="support-error" id="bless-amount-error" role="alert">
                      {blessFieldErrors.amount}
                    </p>
                  ) : null}
                </fieldset>

                <div className="support-field">
                  <label htmlFor="bless-email">Email for receipt</label>
                  <input
                    id="bless-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    className="support-input"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setBlessFieldErrors((previous) => ({ ...previous, email: undefined }));
                    }}
                    aria-invalid={Boolean(blessFieldErrors.email)}
                    aria-describedby={blessFieldErrors.email ? 'bless-email-error' : undefined}
                    required
                  />
                  {blessFieldErrors.email ? (
                    <p className="support-error" id="bless-email-error" role="alert">
                      {blessFieldErrors.email}
                    </p>
                  ) : null}
                </div>

                {blessStatus ? (
                  <p className="support-status" role="status" aria-live="polite">
                    {blessStatus}
                  </p>
                ) : null}
                {blessError ? (
                  <p className="support-alert" role="alert">
                    <Icon name="alert" size={16} /> {blessError}
                  </p>
                ) : null}

                <button type="submit" className="support-btn support-btn--primary support-btn--large" disabled={blessBusy}>
                  <Icon name="heart" size={19} /> {blessBusy ? 'Starting checkout...' : `Bless with ${amountLabel}`}
                </button>
                <p className="support-note">
                  <Icon name="lock" size={15} /> Payments are processed by Paystack. I never see your card details.
                </p>
              </form>
            )}
          </article>

          <article className="support-card support-card--note" aria-labelledby="note-title">
            <div className="support-card__top">
              <span className="support-tag support-tag--gold">
                <Icon name="receipt" size={15} /> Send a note
              </span>
              <span className="support-mini">To {SUPPORT_EMAIL}</span>
            </div>

            {noteSent ? (
              <div className="support-receipt" role="status">
                <span className="support-receipt__icon" aria-hidden="true">
                  <Icon name="check" size={22} />
                </span>
                <p className="support-receipt__kicker">Note sent</p>
                <h2 ref={noteReceiptRef} tabIndex={-1}>
                  Got it. Thank you.
                </h2>
                <p>
                  Your {categoryLabel(category).toLowerCase()} note is in the inbox. If you left an email, a reply can find you.
                </p>
                <div className="support-receipt__actions">
                  <button
                    type="button"
                    className="support-btn support-btn--primary"
                    onClick={() => {
                      setNoteSent(false);
                      setNoteError('');
                      setNoteStatus('');
                    }}
                  >
                    Send another note
                  </button>
                  <a className="support-btn" href={HOME_URL}>
                    Back to Wrapped
                  </a>
                </div>
              </div>
            ) : (
              <form className="support-form" onSubmit={(event) => void handleNoteSubmit(event)} noValidate>
                <h2 id="note-title">Say something back.</h2>
                <p className="support-card__lead">Pick the closest lane. Notes land straight in the inbox, not on a public wall.</p>

                <fieldset className="support-field">
                  <legend>What is this about?</legend>
                  <div className="support-categories" role="group" aria-label="Note category">
                    {SUPPORT_CATEGORY_OPTIONS.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        className={`support-category${category === option.id ? ' is-active' : ''}`}
                        aria-pressed={category === option.id}
                        onClick={() => setCategory(option.id)}
                      >
                        <strong>{option.label}</strong>
                        <span>{option.hint}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>

                <div className="support-field-row">
                  <div className="support-field">
                    <label htmlFor="note-name">Name (optional)</label>
                    <input
                      id="note-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      maxLength={80}
                      className="support-input"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </div>
                  <div className="support-field">
                    <label htmlFor="note-email">Email (optional)</label>
                    <input
                      id="note-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      maxLength={254}
                      className="support-input"
                      placeholder="you@example.com"
                      value={noteEmail}
                      onChange={(event) => {
                        setNoteEmail(event.target.value);
                        setNoteFieldErrors((previous) => ({ ...previous, email: undefined }));
                      }}
                      aria-invalid={Boolean(noteFieldErrors.email)}
                      aria-describedby={noteFieldErrors.email ? 'note-email-error' : undefined}
                    />
                    {noteFieldErrors.email ? (
                      <p className="support-error" id="note-email-error" role="alert">
                        {noteFieldErrors.email}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="support-field">
                  <label htmlFor="note-message">Message</label>
                  <textarea
                    id="note-message"
                    name="message"
                    rows={5}
                    maxLength={4000}
                    className="support-input support-textarea"
                    placeholder={`Write your ${categoryLabel(category).toLowerCase()} note here.`}
                    value={message}
                    onChange={(event) => {
                      setMessage(event.target.value);
                      setNoteFieldErrors((previous) => ({ ...previous, message: undefined }));
                    }}
                    aria-invalid={Boolean(noteFieldErrors.message)}
                    aria-describedby={noteFieldErrors.message ? 'note-message-error' : undefined}
                    required
                  />
                  {noteFieldErrors.message ? (
                    <p className="support-error" id="note-message-error" role="alert">
                      {noteFieldErrors.message}
                    </p>
                  ) : null}
                </div>

                <label className="support-honeypot" aria-hidden="true">
                  Website
                  <input
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(event) => setHoneypot(event.target.value)}
                  />
                </label>

                {noteStatus ? (
                  <p className="support-status" role="status" aria-live="polite">
                    {noteStatus}
                  </p>
                ) : null}
                {noteError ? (
                  <p className="support-alert" role="alert">
                    <Icon name="alert" size={16} /> {noteError}
                  </p>
                ) : null}

                <button type="submit" className="support-btn support-btn--primary support-btn--large" disabled={noteBusy}>
                  <Icon name="receipt" size={19} /> {noteBusy ? 'Sending...' : 'Send note'}
                </button>
                <p className="support-note">
                  <Icon name="lock" size={15} /> No statement data needed. Prefer email? {SUPPORT_EMAIL}
                </p>
              </form>
            )}
          </article>
        </div>

        <section className="support-fine" aria-label="About support">
          <div>
            <p className="support-fine__title">A small note on money.</p>
            <p>
              Blessings are voluntary and go toward keeping OPay Wrapped free and improving it. Payments are handled by
              Paystack. Prices are in naira. This project is independent and not affiliated with OPay.
            </p>
          </div>
          <div className="support-fine__brand">
            <BrandLockup variant="official" showEdition={false} credit={false} />
            <AuthorCredit />
          </div>
        </section>
      </main>

      <footer className="support-footer">
        <div className="support-footer__inner">
          <span>{BRAND.fullName}</span>
          <span>{BRAND.unofficial}</span>
        </div>
      </footer>
    </div>
  );
}
