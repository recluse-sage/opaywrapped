import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { BrandLockup, AuthorCredit, OPayLogo } from './Brand';
import { Asterisk, Icon } from './Icon';
import { Reveal } from './Motion';
import { UploadDesk } from './UploadDesk';
import { BRAND } from '../lib/brand';
import { FEATURE_FLAGS } from '../lib/feature-flags';
import type { FriendlyError } from '../lib/parse';
import { RENDERS, renderSrcSet } from '../lib/renders';

interface LandingProps {
  onFile: (file: File) => void;
  onDemo: () => void;
  uploadError: FriendlyError | null;
  onDismissError: () => void;
  hasSession: boolean;
  sessionFileName?: string;
  onResume: () => void;
}

const CHAPTER_TOC: Array<[string, string, string]> = [
  ['01', 'Cover', 'Your name, your year, your opening line.'],
  ['02', 'The big picture', 'Money in, money out and what stayed.'],
  ['03', 'Main character', 'The single biggest transaction.'],
  ['04', 'The month that went harder', 'Your peak month, with the graph to prove it.'],
  ['05', 'Your VIPs', 'Who kept showing up on your statement.'],
  ['06', 'Where it went', 'Categories, minus the spreadsheet energy.'],
  ['07', 'Your busiest day', 'The calendar knows what you did.'],
  ['08', 'Fees, honestly', 'What convenience actually cost.'],
  ['09', 'Money personality', 'Eight types. One is uncomfortably you.'],
  ['10', 'Things we noticed', 'The patterns hiding in plain sight.'],
  ['11', 'The wrap', 'One shareable summary and a clean exit.'],
];

const TICKER = [
  'Biggest month',
  'Favourite people',
  'Money personality',
  'Fees, honestly',
  'Things you didn’t notice',
  'Your busiest day',
];

const TICKER_LOOP = [...TICKER, ...TICKER, ...TICKER];

/** Mobile-only affordance under the horizontal swipe decks; hidden on desktop. */
function SwipeCue({ label }: { label: string }) {
  return (
    <p className="swipe-cue" aria-hidden="true">
      <span>{label}</span>
      <Icon name="arrow-right" size={15} />
    </p>
  );
}

function HeroLoop() {
  return (
    <svg className="hero-loop" viewBox="0 0 520 520" aria-hidden="true">
      <defs>
        <mask id="hero-loop-gap">
          <rect width="520" height="520" fill="white" />
          <rect x="-10" y="236" width="128" height="48" fill="black" />
        </mask>
      </defs>
      <circle cx="260" cy="260" r="196" fill="none" stroke="#1DCF9F" strokeWidth="58" mask="url(#hero-loop-gap)" />
      <rect x="24" y="244" width="96" height="32" rx="2" fill="#F4C95D" transform="rotate(-8 24 244)" />
      <circle cx="260" cy="260" r="262" fill="none" stroke="#F6F2E7" strokeOpacity="0.2" strokeWidth="1.25" strokeDasharray="3 9" />
    </svg>
  );
}

function FeatureReceipt() {
  return (
    <div className="feature-visual feature-visual--indigo">
      <img
        className="feature-visual__object feature-visual__object--receipt"
        src={RENDERS.receipt}
        srcSet={renderSrcSet(RENDERS.receipt, RENDERS.receiptSm)}
        sizes="(max-width: 900px) 88vw, 44vw"
        width={1400}
        height={1400}
        loading="lazy"
        decoding="async"
        alt="A curling printed receipt reading OPay Wrapped, edition 2026"
      />
      <div className="feature-visual__stamp" aria-hidden="true">
        <Asterisk size={16} /> EVERY NAIRA HAS A STORY
      </div>
    </div>
  );
}

function FeatureLoop() {
  return (
    <div className="feature-visual feature-visual--mint">
      <img
        className="feature-visual__object feature-visual__object--loop"
        src={RENDERS.loop}
        srcSet={renderSrcSet(RENDERS.loop, RENDERS.loopSm)}
        sizes="(max-width: 900px) 88vw, 44vw"
        width={1400}
        height={1400}
        loading="lazy"
        decoding="async"
        alt="A glossy mint OPay loop sculpture with an indigo bar, lit like a collectible award"
      />
    </div>
  );
}

function FeatureCoins() {
  return (
    <div className="feature-visual feature-visual--paper">
      <img
        className="feature-visual__object feature-visual__object--coins"
        src={RENDERS.coins}
        srcSet={renderSrcSet(RENDERS.coins, RENDERS.coinsSm)}
        sizes="(max-width: 900px) 88vw, 44vw"
        width={1400}
        height={1400}
        loading="lazy"
        decoding="async"
        alt="Stacks of gold Naira coins embossed with OPay Wrapped 2026"
      />
      <div className="feature-visual__bars" aria-hidden="true">
        {[38, 64, 48, 86, 58, 100, 72, 54].map((height, index) => (
          <span key={index} style={{ height: `${height}%` }} />
        ))}
      </div>
    </div>
  );
}

export function Landing({ onFile, onDemo, uploadError, onDismissError, hasSession, sessionFileName, onResume }: LandingProps) {
  const [uploadOpen, setUploadOpen] = useState(false);
  const uploadDialogRef = useRef<HTMLDialogElement>(null);

  const openUpload = () => {
    onDismissError();
    setUploadOpen(true);
  };

  const closeUpload = () => {
    setUploadOpen(false);
    onDismissError();
  };

  useEffect(() => {
    if (!uploadOpen) return undefined;
    const dialog = uploadDialogRef.current;
    if (!dialog) return undefined;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = previousOverflow;
    };
  }, [uploadOpen]);

  const onUploadDialogClick = (event: ReactMouseEvent<HTMLDialogElement>) => {
    const dialog = uploadDialogRef.current;
    if (!dialog || event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside =
      event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
    if (outside) closeUpload();
  };

  return (
    <div className="landing">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <header className="site-header">
        <div className="site-header__inner">
          <div className="site-header__brand">
            <BrandLockup />
          </div>
          <div className="site-header__actions">
            {hasSession ? (
              <button type="button" className="btn btn--primary btn--small" onClick={onResume}>
                Resume Wrapped <Icon name="arrow-right" size={18} />
              </button>
            ) : (
              <button type="button" className="btn btn--primary btn--small header-cta" onClick={openUpload} aria-haspopup="dialog">
                <span className="header-cta__full">Start my Wrapped</span>
                <span className="header-cta__short">Start</span>
                <Icon name="arrow-right" size={18} />
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="main">
        <section className="hero" id="top" aria-labelledby="hero-title">
          <div className="hero__grid">
            <div className="hero__copy">
              <h1 className="hero__title" id="hero-title">
                <span className="hero__title-line">Your money</span>
                <span className="hero__title-line">
                  went <mark className="hero__mark">places.</mark>
                </span>
              </h1>

              <p className="hero__lead">
                Turn your OPay statement into a personal year-in-review: your biggest month, your favourite people, your money
                personality, and all the receipts.
              </p>

              <div className="hero__actions">
                <button type="button" className="btn btn--primary btn--large" onClick={openUpload} aria-haspopup="dialog">
                  Start my Wrapped <Icon name="arrow-right" size={22} />
                </button>
                <button type="button" className="btn btn--ghost btn--large" onClick={onDemo}>
                  <Icon name="play" size={18} /> Try the sample demo
                </button>
              </div>

              <ul className="hero__trust" aria-label="Privacy and format highlights">
                <li>
                  <Icon name="lock" size={16} /> Stays on your device
                </li>
                <li>No OPay login</li>
                <li>PDF, Excel or CSV</li>
              </ul>
              {/* Visually first on mobile via CSS order; display:none on desktop so the hero
                  cascade keeps its original child positions. */}
              <p className="hero__byline">
                <span className="hero__byline-issue">OPay Wrapped ’26</span>
                <AuthorCredit prefix="by" />
              </p>
            </div>

            <div className="hero__stage" aria-label="OPay Wrapped 2026 cover art">
              <span className="hero__stage-top">Issue 01 / Money &amp; Memory</span>
              <HeroLoop />
              <div className="hero__card-wrap">
                <img
                  className="hero__card"
                  src={RENDERS.card}
                  srcSet={renderSrcSet(RENDERS.card, RENDERS.cardSm)}
                  sizes="(max-width: 900px) 88vw, 46vw"
                  width={1400}
                  height={1400}
                  alt="3D OPay Wrapped debit card in mint with an indigo edge and gold chip, floating over a soft shadow"
                  fetchPriority="high"
                  decoding="async"
                />
              </div>
              <div className="hero__strip" aria-hidden="true">
                <div className="hero__strip-head">
                  <span>OPay Wrapped</span>
                  <span>2026</span>
                </div>
                <div className="hero__strip-rule" />
                <p>Admit one to your own receipts</p>
                <dl>
                  <div>
                    <dt>Valid for</dt>
                    <dd>One honest reckoning</dd>
                  </div>
                  <div>
                    <dt>Chapters</dt>
                    <dd>All of them</dd>
                  </div>
                  <div>
                    <dt>Vibe</dt>
                    <dd>Main character</dd>
                  </div>
                </dl>
                <span className="hero__strip-serial">No. 0026 · 2026 · 001</span>
              </div>
              <div className="hero__seal" aria-hidden="true">
                <Asterisk size={22} />
                <span>
                  Your year
                  <br />
                  with receipts
                  <br />
                  2026
                </span>
              </div>
            </div>
          </div>

        </section>

        <div className="ticker" aria-label="Inside every Wrapped">
          <div className="ticker__track">
            <div className="ticker__group">
              {TICKER_LOOP.map((item, index) => (
                <span key={`ticker-a-${index}`} className="ticker__item" aria-hidden={index >= TICKER.length ? true : undefined}>
                  {item}
                  <Asterisk size={14} />
                </span>
              ))}
            </div>
            <div className="ticker__group" aria-hidden="true">
              {TICKER_LOOP.map((item, index) => (
                <span key={`ticker-b-${index}`} className="ticker__item">
                  {item}
                  <Asterisk size={14} />
                </span>
              ))}
            </div>
          </div>
        </div>

        <section className="how" id="how-it-works" aria-labelledby="how-title">
          <div className="shell how__grid">
            <Reveal className="how__copy">
              <h2 id="how-title">Three steps. Zero passwords.</h2>

              <ol className="steps">
                <li className="step">
                  <span className="step__num">01</span>
                  <div>
                    <h3>Get your statement from OPay</h3>
                    <p>
                      Open the OPay app and go to <strong>Me → Account Statement</strong> (on some versions,{' '}
                      <strong>Transaction History → Download</strong>). Pick a date range, choose PDF or Excel, confirm your email,
                      and request it. It can take up to two hours to arrive.
                    </p>
                  </div>
                </li>
                <li className="step">
                  <span className="step__num">02</span>
                  <div>
                    <h3>Bring the original file here</h3>
                    <p>
                      Upload the PDF, XLSX or CSV from your email. No screenshots or scans. If your PDF is locked, enter its password
                      when asked. Image-only PDFs need an Excel or CSV export. Balances are checked first.
                    </p>
                  </div>
                </li>
                <li className="step">
                  <span className="step__num">03</span>
                  <div>
                    <h3>Open your Wrapped, share the receipts</h3>
                    <p>
                      Flip through eleven chapters, meet your money personality, then share cards in portrait, square or story. Hide
                      amounts or names before sharing, or grab the full recap PDF.
                    </p>
                  </div>
                </li>
              </ol>
              <SwipeCue label="Swipe the three steps" />

              <div className="how__actions">
                <button type="button" className="btn btn--mint btn--large" onClick={openUpload} aria-haspopup="dialog">
                  Choose a statement <Icon name="arrow-up-right" size={20} />
                </button>
                <button type="button" className="btn btn--outline-light btn--large" onClick={onDemo}>
                  <Icon name="play" size={17} /> Try the sample demo
                </button>
              </div>
              <p className="how__warning">
                <Icon name="shield" size={18} /> Never share your OPay password, PIN or OTP with anyone, including us. We will never
                ask for them.
              </p>
            </Reveal>

            <Reveal className="how__guide" delay={80}>
              <div className="guide-slip">
                <div className="guide-slip__top">
                  <span>OPay app · quick path</span>
                  <span>01 / 01</span>
                </div>
                <div className="guide-slip__dash" />
                <p className="guide-slip__title">Me → Account Statement → Download</p>
                <p className="guide-slip__sub">Labels can shift slightly between app versions. Look for “Statement” or “Download”.</p>
                <div className="guide-slip__rows">
                  <div>
                    <span>Best range</span>
                    <span>A full year</span>
                  </div>
                  <div>
                    <span>Best format</span>
                    <span>PDF, or Excel / CSV</span>
                  </div>
                  <div>
                    <span>Arrives by</span>
                    <span>Email, often within 2 hours</span>
                  </div>
                  <div>
                    <span>What we ask for</span>
                    <span>Just the file</span>
                  </div>
                  <div>
                    <span>What we never ask for</span>
                    <span>Password, PIN, OTP</span>
                  </div>
                </div>
                <div className="guide-slip__dash" />
                <div className="guide-slip__barcode" aria-hidden="true" />
                <p className="guide-slip__serial">KEEP THIS SLIP · IT STAYS ON YOUR DEVICE</p>
              </div>
              <div className="how__guide-note">
                <Asterisk size={18} />
                <p>Your file never leaves this browser. No upload endpoint, no account, no cloud copy.</p>
              </div>
            </Reveal>
          </div>
        </section>

        <section className="upload-section" id="upload" aria-labelledby="upload-title">
          <div className="shell">
            <h2 id="upload-title" className="sr-only">
              Upload your OPay statement
            </h2>
            <UploadDesk
              onFile={onFile}
              onDemo={onDemo}
              error={uploadError}
              onDismissError={onDismissError}
              hasSession={hasSession}
              sessionFileName={sessionFileName}
              onResume={onResume}
            />
          </div>
        </section>

        <section className="chapters" id="chapters" aria-labelledby="chapters-title">
          <div className="shell">
            <h2 id="chapters-title" className="sr-only">
              The chapters
            </h2>

            {/* Chapter-marker chrome: eleven ticks for the eleven chapters, the first three in
                the colours of the three feature spreads (indigo receipt, mint loop, gold coins). */}
            <div className="chapters__chrome" aria-hidden="true">
              <div className="chapters__rail">
                {Array.from({ length: 11 }, (_, index) => (
                  <i key={index} />
                ))}
              </div>
              <Asterisk className="chapters__mark" size={22} />
            </div>

            <div className="features">
              <Reveal as="article" className="feature">
                <FeatureReceipt />
                <div className="feature__copy">
                  <h3>The big picture, then the main character.</h3>
                  <p>
                    See what came in, what went out, the single transaction that wore a suit, and the month your account refused to
                    sit still. Every figure gets a headline and every headline gets a receipt.
                  </p>
                  <ul className="feature__list">
                    <li>
                      <span>Money in &amp; money out</span>
                      <span>Counted once, never twice</span>
                    </li>
                    <li>
                      <span>Biggest single transaction</span>
                      <span>The main character</span>
                    </li>
                    <li>
                      <span>Highest spending month</span>
                      <span>With the graph to prove it</span>
                    </li>
                  </ul>
                  <button type="button" className="text-link" onClick={onDemo}>
                    See it with the demo <Icon name="arrow-right" size={18} />
                  </button>
                </div>
              </Reveal>

              <Reveal as="article" className="feature feature--flip" delay={60}>
                <div className="feature__copy">
                  <h3>Checkout who you became.</h3>
                  <p>
                    The names that kept showing up, the places that always got your card, and the category that quietly ran the whole
                    operation. We turn the pattern into a personality you can argue with.
                  </p>
                  <ul className="feature__list">
                    <li>
                      <span>Most frequent recipients</span>
                      <span>A thank-you card is overdue</span>
                    </li>
                    <li>
                      <span>Spending categories</span>
                      <span>Follow the money</span>
                    </li>
                    <li>
                      <span>Money personality</span>
                      <span>Eight types, one mirror</span>
                    </li>
                  </ul>
                  <button type="button" className="text-link" onClick={onDemo}>
                    Meet the demo personality <Icon name="arrow-right" size={18} />
                  </button>
                </div>
                <FeatureLoop />
              </Reveal>

              <Reveal as="article" className="feature" delay={80}>
                <FeatureCoins />
                <div className="feature__copy">
                  <h3>The receipts you didn’t expect.</h3>
                  <p>
                    Your busiest money day, the fees in plain sight, and the observations hiding between the lines. Round-number
                    habits, after-midnight transfers, payday pulses: the things you never thought to check.
                  </p>
                  <ul className="feature__list">
                    <li>
                      <span>Most financially active day</span>
                      <span>The calendar knows</span>
                    </li>
                    <li>
                      <span>Fees &amp; charges</span>
                      <span>No small print</span>
                    </li>
                    <li>
                      <span>Things we noticed</span>
                      <span>Kind, funny, data-backed</span>
                    </li>
                  </ul>
                  <button type="button" className="text-link" onClick={onDemo}>
                    Try the sample demo <Icon name="arrow-right" size={18} />
                  </button>
                </div>
              </Reveal>
            </div>
            <SwipeCue label="Swipe the chapter cards" />

            {FEATURE_FLAGS.landingChapterToc ? (
              <Reveal className="toc" aria-label="Inside the issue">
                <div className="toc__head">
                  <h3>Inside the issue</h3>
                  <span className="mono-label">11 chapters · 3 share formats · 1 full recap PDF</span>
                </div>
                <ol className="toc__list">
                  {CHAPTER_TOC.map(([number, title, note]) => (
                    <li key={number}>
                      <span className="toc__num">{number}</span>
                      <span className="toc__title">{title}</span>
                      <span className="toc__note">{note}</span>
                    </li>
                  ))}
                </ol>
              </Reveal>
            ) : null}
          </div>
        </section>

        <section className="privacy" id="privacy" aria-labelledby="privacy-title">
          <div className="shell">
            <Reveal className="privacy__head">
              <div>
                <h2 id="privacy-title">Your statement stays yours.</h2>
              </div>
              <p>
                Financial statements are personal. OPay Wrapped is built so the most sensitive thing you do here, opening your
                statement, happens entirely inside your own browser tab.
              </p>
            </Reveal>

            <div className="privacy__principles">
              <Reveal className="principle">
                <span className="principle__num">A</span>
                <Icon name="lock" size={28} />
                <h3>Read on your device</h3>
                <p>
                  Parsing, categorising and every calculation happen locally in this tab. There is no upload endpoint and no
                  database holding your statement. A small cookieless counter records page views and completed Wrapped runs without
                  your statement, file name, amounts or names. Refreshing or closing the tab clears your data.
                </p>
              </Reveal>
              <Reveal className="principle" delay={70}>
                <span className="principle__num">B</span>
                <Icon name="eye-off" size={28} />
                <h3>No login. Ever.</h3>
                <p>
                  We never ask for your OPay password, PIN, OTP, BVN or card details. The only thing OPay Wrapped needs is the
                  statement file you downloaded yourself. If anything or anyone asks for your OPay credentials, it is not us.
                </p>
              </Reveal>
              <Reveal className="principle" delay={140}>
                <span className="principle__num">C</span>
                <Icon name="info" size={28} />
                <h3>Unofficial, and Open</h3>
                <p>
                  OPay Wrapped is an independent project by{' '}
                  <a className="inline-author-link inline-author-link--light" href={BRAND.creatorUrl} target="_blank" rel="noopener noreferrer">
                    Selim Abdulsalam
                  </a>
                  . It is not affiliated with, endorsed by or connected to OPay. “OPay” and the OPay logo belong to their respective
                  owner and are used here only to identify the statements being wrapped.
                </p>
              </Reveal>
            </div>
            <SwipeCue label="Swipe the three promises" />

            <div className="privacy__faq">
              <h3 className="privacy__faq-title">The fine print, minus the fine print</h3>
              <details>
                <summary>
                  <span>Which OPay statement formats work?</span>
                  <Icon name="chevron-down" size={20} />
                </summary>
                <p>
                  PDF, XLSX and CSV files downloaded from OPay. The PDF should be the original text-based statement, not a scan or
                  screenshot. Very old .xls files usually work; if one does not, re-save it as .xlsx or CSV.
                </p>
              </details>
              <details>
                <summary>
                  <span>Does it have to cover a full calendar year?</span>
                  <Chevron />
                </summary>
                <p>
                  No. A full year gives the richest Wrapped, but any date range works. The cover and copy adapt to the period in your
                  statement, and monthly averages are based on the months the statement spans. Tiny statements still get a short story.
                </p>
              </details>
              <details>
                <summary>
                  <span>Why are some OWealth transfers left out of money in and money out?</span>
                  <Chevron />
                </summary>
                <p>
                  In OPay PDF statements, moving money between your wallet and OWealth can appear in both account sections. Counting
                  both sides would inflate your totals, so mirrored internal transfers are matched by reference and time, then left out
                  of money in and money out. They still count toward your savings habits.
                </p>
              </details>
              <details>
                <summary>
                  <span>How accurate are the categories and insights?</span>
                  <Chevron />
                </summary>
                <p>
                  Totals, fees, dates and frequencies come straight from the transaction rows and are checked against statement
                  balances when those are included. Categories are assigned from the narration using careful rules, and a few unusual
                  merchants can land in “Everything else”. Every number behind a headline is shown in the full summary.
                </p>
              </details>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="shell">
          <div className="site-footer__top">
            <div className="site-footer__brand">
              <div className="site-footer__lockup">
                <OPayLogo variant="light" />
                <span className="brand-lockup__slash" aria-hidden="true" />
                <span className="site-footer__wrapped">Wrapped</span>
              </div>
              <AuthorCredit className="site-footer__credit" prefix="by" />
              <p className="site-footer__line">Share to the group chat and let your friends show you how they made their money move this year.</p>
            </div>
            <nav className="site-footer__nav" aria-label="Footer">
              <a href="#chapters">The chapters</a>
              <a href="#how-it-works">How it works</a>
              <a
                href="#upload"
                onClick={(event) => {
                  event.preventDefault();
                  openUpload();
                }}
              >
                Start my Wrapped
              </a>
              <a href="#privacy">Privacy &amp; data</a>
              <a href={`${import.meta.env.BASE_URL}support/`}>Bless my OPay 😂</a>
            </nav>
          </div>
          <p className="site-footer__legal">
            {BRAND.unofficial} Built by{' '}
            <a href={BRAND.creatorUrl} target="_blank" rel="noopener noreferrer" className="inline-author-link inline-author-link--light">
              Selim Abdulsalam
            </a>
            . © 2026 OPay Wrapped by Selim Abdulsalam.
          </p>
          <div className="site-footer__word" aria-hidden="true">
            WRAPPED
          </div>
        </div>
      </footer>

      {uploadOpen ? (
        <dialog
          ref={uploadDialogRef}
          className="upload-modal"
          aria-labelledby="upload-modal-title"
          onClick={onUploadDialogClick}
          onClose={closeUpload}
        >
          <div className="upload-modal__body">
            <span className="upload-modal__handle" aria-hidden="true" />
            <div className="upload-modal__bar">
              <p className="kicker kicker--ink" id="upload-modal-title">
                Start your Wrapped
              </p>
              <button
                type="button"
                className="upload-modal__close"
                onClick={closeUpload}
                aria-label="Close upload dialog"
                title="Close"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <UploadDesk
              onFile={onFile}
              onDemo={onDemo}
              error={uploadError}
              onDismissError={onDismissError}
              hasSession={hasSession}
              sessionFileName={sessionFileName}
              onResume={onResume}
              inOverlay
            />
          </div>
        </dialog>
      ) : null}
    </div>
  );
}

function Chevron() {
  return <Icon name="chevron-down" size={20} />;
}
