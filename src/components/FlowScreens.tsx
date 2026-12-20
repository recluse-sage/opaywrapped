import { useEffect, useRef, useState } from 'react';
import { BRAND } from '../lib/brand';
import type { FriendlyError } from '../lib/parse';
import { RENDERS } from '../lib/renders';
import type { Statement } from '../lib/types';
import { BrandLockup, AuthorCredit } from './Brand';
import { Asterisk, Icon } from './Icon';

/* -------------------------------------------------------------------------- */
/* Processing                                                                 */
/* -------------------------------------------------------------------------- */

export const PROCESSING_STAGES = [
  { label: 'Opening the envelope', detail: 'Reading the file, one page at a time.' },
  { label: 'Checking every row', detail: 'Dates, amounts, directions, references.' },
  { label: 'Reconciling the balances', detail: 'Opening + money in − money out = closing.' },
  { label: 'Reading between the transactions', detail: 'Categorising, counting, noticing.' },
  { label: 'Setting the type', detail: 'Building your chapters and share cards.' },
] as const;

interface ProcessingScreenProps {
  fileName: string;
  isDemo: boolean;
  progress: number;
  stage: number;
  onCancel: () => void;
}

export function ProcessingScreen({ fileName, isDemo, progress, stage, onCancel }: ProcessingScreenProps) {
  const safeProgress = Math.min(100, Math.max(0, Math.round(progress)));
  const activeStage = Math.min(PROCESSING_STAGES.length - 1, Math.max(0, stage));
  const current = PROCESSING_STAGES[activeStage];

  return (
    <div className="flow flow--processing on-dark" role="region" aria-label="Processing your statement">
      <header className="flow__bar">
        <BrandLockup variant="light" showEdition={false} credit />
        <span className="flow__secure">
          <Icon name="lock" size={15} /> 100% on this device
        </span>
      </header>

      <div className="processing">
        <div className="processing__art" aria-hidden="true">
          <div className="processing__ring" />
          <img src={RENDERS.card} alt="" width={1400} height={1400} className="processing__card" />
          <div className="processing__ticker">
            <Asterisk size={15} /> No uploads · No accounts · No funny business
          </div>
        </div>

        <div className="processing__panel">
          <p className="kicker kicker--gold">Processing locally · {isDemo ? 'Sample demo' : 'Your statement'}</p>
          <h1 className="processing__title">
            {stage >= 4 ? 'Your Wrapped is ready.' : activeStage >= 3 ? 'Finding the plot.' : 'Reading your statement.'}
          </h1>
          <p className="processing__file">
            <Icon name="file" size={17} /> <span>{fileName}</span>
          </p>

          <div className="processing__meter">
            <div className="processing__percent" aria-hidden="true">
              {safeProgress}
              <span>%</span>
            </div>
            <progress max={100} value={safeProgress} aria-label="Statement processing progress">
              {safeProgress}%
            </progress>
          </div>

          <div className="processing__stage" aria-live="polite">
            <p className="mono-label">
              Step {activeStage + 1} of {PROCESSING_STAGES.length}
            </p>
            <strong key={`label-${activeStage}`}>{current.label}</strong>
            <span key={`detail-${activeStage}`}>{current.detail}</span>
          </div>

          <ol className="processing__list" aria-label="Processing stages">
            {PROCESSING_STAGES.map((item, index) => {
              const state = index < activeStage ? 'done' : index === activeStage ? 'active' : 'upcoming';
              return (
                <li key={item.label} className={`processing__step is-${state}`}>
                  <span className="processing__step-mark" aria-hidden="true">
                    {state === 'done' ? <Icon name="check" size={15} /> : String(index + 1).padStart(2, '0')}
                  </span>
                  <span>{item.label}</span>
                </li>
              );
            })}
          </ol>

          <div className="processing__foot">
            <p>
              <Icon name="shield" size={16} /> Nothing is being uploaded. Turn off your Wi-Fi and this still works.
            </p>
            <button type="button" className="text-link text-link--on-dark" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Error                                                                      */
/* -------------------------------------------------------------------------- */

interface ErrorScreenProps {
  error: FriendlyError;
  fileName?: string;
  onRetry: () => void;
  onHome: () => void;
}

export function ErrorScreen({ error, fileName, onRetry, onHome }: ErrorScreenProps) {
  const retryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    retryRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="flow flow--error">
      <header className="flow__bar flow__bar--light">
        <BrandLockup />
        <button type="button" className="flow__icon-btn" onClick={onHome} aria-label="Back to home" title="Back to home">
          <Icon name="arrow-left" size={19} />
        </button>
      </header>

      <div className="error-screen">
        <div className="error-screen__copy">
          <div className="error-screen__badge" aria-hidden="true">
            <Icon name="alert" size={30} />
          </div>
          <p className="kicker kicker--error">Statement not read</p>
          <h1>{error.title}</h1>
          <p className="error-screen__message">{error.message}</p>
          {fileName ? (
            <p className="error-screen__file">
              <Icon name="file" size={16} /> {fileName}
            </p>
          ) : null}
          <div className="error-screen__hints">
            <span className="mono-label">What to try</span>
            <ul>
              {error.hints.map((hint) => (
                <li key={hint}>{hint}</li>
              ))}
            </ul>
          </div>
          <div className="error-screen__actions">
            <button ref={retryRef} type="button" className="btn btn--primary btn--large" onClick={onRetry}>
              Try another file <Icon name="upload" size={20} />
            </button>
            <button type="button" className="btn btn--ghost btn--large" onClick={onHome}>
              Back to home
            </button>
          </div>
        </div>

        <aside className="error-screen__slip" aria-label="Privacy reminder">
          <div className="error-screen__slip-head">
            <span>Privacy slip</span>
            <span>No. 001</span>
          </div>
          <div className="error-screen__slip-dash" />
          <p className="error-screen__slip-title">Your file didn’t go anywhere.</p>
          <p>
            Whatever happened, the file was read right here in this browser tab. Nothing was uploaded, copied or stored, and no OPay
            credentials were requested.
          </p>
          <ul>
            <li>
              <Icon name="check" size={16} /> No server upload
            </li>
            <li>
              <Icon name="check" size={16} /> No account created
            </li>
            <li>
              <Icon name="check" size={16} /> Refresh clears everything
            </li>
          </ul>
          <div className="error-screen__slip-dash" />
          <p className="error-screen__slip-foot">OPay Wrapped by Selim Abdulsalam · unofficial</p>
        </aside>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                 */
/* -------------------------------------------------------------------------- */

interface ValidationScreenProps {
  statement: Statement;
  onStart: () => void;
  onChooseAnother: () => void;
  onHome: () => void;
}

const DEMO_NOTE =
  'This is a sample demo statement created for OPay Wrapped. Any resemblance to real people is coincidental.';
/** How long the demo notice keeps its word before it folds down to the spark icon alone. */
const DEMO_WORD_MS = 5200;

export function ValidationScreen({ statement, onStart, onChooseAnother, onHome }: ValidationScreenProps) {
  const { validation, meta, period } = statement;
  const reconciled = validation.status === 'reconciled';
  const partial = validation.status === 'partial';
  /* The headline is the same sentence as before, split so the closing words can carry the slide highlight. */
  const titleLead = reconciled ? 'Your statement' : partial ? 'Almost everything' : 'Your statement';
  const titleMark = reconciled ? 'checks out.' : partial ? 'lines up.' : 'is ready.';
  const lead = reconciled
    ? 'Every row was read on this device and matched your opening and closing balances to the kobo.'
    : partial
      ? 'We found your transactions and checked them against the summary. A couple of checks did not match, so review them before sharing.'
      : 'Every row was read and validated. This file has no opening or closing balances, so totals come straight from the rows.';
  const statusLabel = reconciled ? 'Reconciled' : partial ? 'Needs a look' : 'Rows validated';

  /* Demo notice: the "Sample demo" word fades out after a few seconds, leaving the spark alone. Hover or focus brings the full note back. */
  const [demoCollapsed, setDemoCollapsed] = useState(false);
  const [checksExpanded, setChecksExpanded] = useState(
    () => typeof window !== 'undefined' && window.innerWidth > 640,
  );
  useEffect(() => {
    if (!meta.isDemo) return undefined;
    setDemoCollapsed(false);
    const timer = window.setTimeout(() => setDemoCollapsed(true), DEMO_WORD_MS);
    return () => window.clearTimeout(timer);
  }, [meta.isDemo]);

  return (
    <div className="flow flow--check" data-status={validation.status}>
      <header className="flow__bar flow__bar--light">
        <BrandLockup variant="light" />
        <button type="button" className="flow__icon-btn" onClick={onHome} aria-label="Back to home" title="Back to home">
          <Icon name="arrow-left" size={19} />
        </button>
      </header>

      <main className="check">
        <div className="check__top">
          <div className="check__copy">
            <h1>
              {titleLead} <mark className="check__mark">{titleMark}</mark>
            </h1>
            <p className="check__lead">{lead}</p>
            {meta.isDemo ? (
              <div className={`check__demo${demoCollapsed ? ' is-collapsed' : ''}`}>
                <button type="button" className="check__demo-chip" aria-label="Sample demo" aria-describedby="check-demo-note">
                  <Icon name="spark" size={14} />
                  <span className="check__demo-word">Sample demo</span>
                </button>
                <span id="check-demo-note" role="tooltip" className="check__demo-tip">
                  {DEMO_NOTE}
                </span>
              </div>
            ) : null}
            {partial && validation.warnings.length > 0 ? (
              <ul className="check__warnings" role="status">
                {validation.warnings.map((warning) => (
                  <li key={warning}>
                    <Icon name="alert" size={15} /> <span>{warning}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <aside className={`check-slip check-slip--${validation.status}`} aria-label="Statement summary">
            <div className="check-slip__top">
              <span>{meta.isDemo ? 'Demo statement' : 'Read on this device'}</span>
              <span>{statusLabel}</span>
            </div>
            <div className="check-slip__dash" />
            <dl>
              <div>
                <dt>File</dt>
                <dd>{meta.fileName}</dd>
              </div>
              <div>
                <dt>Account</dt>
                <dd>{meta.accountName ?? 'Not named in file'}</dd>
              </div>
              <div>
                <dt>Period</dt>
                <dd>{period.label}</dd>
              </div>
              <div>
                <dt>Rows parsed</dt>
                <dd>
                  {validation.rowsParsed} <small>from {validation.rowsRead} read</small>
                </dd>
              </div>
              <div>
                <dt>Transactions used</dt>
                <dd>
                  {validation.externalTransactions} <small>external</small>
                </dd>
              </div>
              <div>
                <dt>Internal transfers</dt>
                <dd>
                  {validation.internalPairs} <small>pair{validation.internalPairs === 1 ? '' : 's'} left out</small>
                </dd>
              </div>
              {validation.duplicatesRemoved > 0 ? (
                <div>
                  <dt>Duplicates removed</dt>
                  <dd>{validation.duplicatesRemoved}</dd>
                </div>
              ) : null}
            </dl>
            <div className="check-slip__dash" />
            <div className="check-slip__stub" aria-hidden="true">
              <span className="check-slip__barcode" />
            </div>
            <div className="check-slip__foot">
              <Asterisk size={15} />
              <span>Checked on this device · nothing uploaded</span>
            </div>
          </aside>
        </div>

        <section className={`check__checks${checksExpanded ? ' is-expanded' : ''}`} aria-labelledby="checks-title" tabIndex={0}>
          <div className="check__section-head">
            <h2 id="checks-title">What we checked</h2>
            <button
              type="button"
              className="check__toggle"
              aria-expanded={checksExpanded}
              aria-controls="check-list"
              onClick={() => setChecksExpanded((open) => !open)}
            >
              <span className="mono-label">{validation.checks.length} checks</span>
              <Icon name="chevron-down" size={16} />
            </button>
            <span className="mono-label check__count">{validation.checks.length} checks</span>
          </div>
          <ul id="check-list" className="check-list">
            {validation.checks.map((check, index) => (
              <li key={check.id} className={`check-item check-item--${check.status}`}>
                <span className="check-item__index" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="check-item__icon" aria-hidden="true">
                  <Icon name={check.status === 'pass' ? 'check' : check.status === 'warn' ? 'alert' : 'info'} size={13} />
                </span>
                <div className="check-item__body">
                  <p className="check-item__label">
                    {check.label}
                    <span className="sr-only">, {check.status === 'pass' ? 'passed' : check.status === 'warn' ? 'warning' : 'note'}</span>
                  </p>
                  <p className="check-item__detail">{check.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <div className="check__actions">
          <div className="check__actions-main">
            <button type="button" className="btn btn--primary btn--large" onClick={onStart}>
              Open my Wrapped <Icon name="arrow-right" size={20} />
            </button>
            <button type="button" className="btn btn--ghost btn--large" onClick={onChooseAnother}>
              Choose another file
            </button>
          </div>
          <p className="check__privacy">
            <Icon name="lock" size={14} /> <span>{BRAND.privacy}</span>
          </p>
        </div>
      </main>

      <footer className="flow__footer flow__footer--light">
        <span>{BRAND.productName}</span>
        <AuthorCredit short />
      </footer>
    </div>
  );
}
