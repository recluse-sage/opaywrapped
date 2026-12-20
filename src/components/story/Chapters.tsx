import type { CSSProperties } from 'react';
import { CATEGORY_META } from '../../lib/categories';
import {
  activeDayCopy,
  activeDayHeadline,
  biggestCopy,
  biggestHeadline,
  categoriesCopy,
  categoriesHeadline,
  coverLead,
  displayName,
  feesCopy,
  feesHeadline,
  finaleCopy,
  finaleHeadline,
  netCaption,
  overviewCopy,
  overviewHeadline,
  peakCopy,
  peakHeadline,
  peakMonthName,
  recipientsCopy,
  recipientsHeadline,
} from '../../lib/copy';
import { formatISOShort } from '../../lib/dates';
import { formatNaira, formatPercent } from '../../lib/money';
import { RENDERS, renderSrcSet } from '../../lib/renders';
import { weekdayHourLabel } from '../../lib/analyze';
import type { Analysis, SlideId, Statement } from '../../lib/types';
import { Asterisk, Icon } from '../Icon';
import { Counter } from '../Motion';
import { CategoryWheel, Heatmap, MonthBars, TraitMeters } from './Charts';

export interface ChapterProps {
  statement: Statement;
  analysis: Analysis;
  onShare: (slide: SlideId) => void;
  onOpenSummary: () => void;
  onOpenRecap: () => void;
  onOpenVideo: () => void;
}

/* 01 — Cover ------------------------------------------------------------- */

export function CoverChapter({ statement, analysis }: ChapterProps) {
  const name = displayName(statement);
  return (
    <section className="chapter chapter--cover theme-indigo" aria-labelledby="chapter-cover-title">
      <span className="chapter__folio" aria-hidden="true">01</span>
      <div className="chapter__inner cover">
        <div className="cover__copy">
          <p className="kicker kicker--gold">OPay Wrapped by Selim Abdulsalam · {statement.period.shortLabel}</p>
          <h2 className="cover__title" id="chapter-cover-title">
            {name ? (
              <>
                <span className="cover__name">{name}, your</span> money went <mark>places.</mark>
              </>
            ) : (
              <>
                Your money went <mark>places.</mark>
              </>
            )}
          </h2>
          <p className="cover__lead">{coverLead(statement)}</p>

          <ul className="cover__meta" aria-label="At a glance">
            <li>
              <span>Transactions</span>
              <strong>{analysis.txCount}</strong>
            </li>
            <li>
              <span>Money personality</span>
              <strong>{analysis.persona.name}</strong>
            </li>
            <li>
              <span>Period</span>
              <strong>{statement.period.label}</strong>
            </li>
          </ul>

          <p className="cover__hint">
            <Icon name="spark" size={17} /> Plays on its own. Hold to pause, swipe or use the arrows, or tap the progress line.
          </p>
        </div>

        <div className="cover__art">
          <div className="cover__ring" aria-hidden="true" />
          <img
            className="cover__card"
            src={RENDERS.card}
            srcSet={renderSrcSet(RENDERS.card, RENDERS.cardSm)}
            sizes="(max-width: 900px) 90vw, 44vw"
            width={1400}
            height={1400}
            alt="3D OPay Wrapped debit card floating in mint and indigo"
            decoding="async"
          />
          <div className="cover__stamp" aria-hidden="true">
            <Asterisk size={18} />
            <span>{statement.period.yearLabel} · With receipts</span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* 02 — Overview ---------------------------------------------------------- */

export function OverviewChapter({ analysis }: ChapterProps) {
  return (
    <section className="chapter chapter--overview theme-paper" aria-labelledby="chapter-overview-title">
      <span className="chapter__folio" aria-hidden="true">02</span>
      <div className="chapter__inner overview">
        <div className="split-head">
          <div>
            <p className="kicker kicker--ink">The big picture</p>
            <h2 className="chapter__title" id="chapter-overview-title">
              {overviewHeadline(analysis)}
            </h2>
          </div>
          <p className="chapter__copy">{overviewCopy(analysis)}</p>
        </div>

        <div className="overview__body">
          <div className="overview__numbers">
            <div className="money-line money-line--in">
              <div className="money-line__label">
                <span className="money-line__arrow" aria-hidden="true">
                  <Icon name="arrow-down-left" size={22} />
                </span>
                <span>
                  Money in <em>{analysis.inCount} credit{analysis.inCount === 1 ? '' : 's'}</em>
                </span>
              </div>
              <strong className="money-line__value">
                <Counter value={analysis.totalIn} delay={220} format={(v) => formatNaira(v)} />
              </strong>
            </div>
            <div className="money-line money-line--out">
              <div className="money-line__label">
                <span className="money-line__arrow" aria-hidden="true">
                  <Icon name="arrow-up-right" size={22} />
                </span>
                <span>
                  Money out <em>{analysis.outCount} debit{analysis.outCount === 1 ? '' : 's'}</em>
                </span>
              </div>
              <strong className="money-line__value">
                <Counter value={analysis.totalOut} delay={300} format={(v) => formatNaira(v)} />
              </strong>
            </div>
            <div className="overview__net">
              <span className="overview__net-label">{analysis.net >= 0 ? 'Net left over' : 'Net difference'}</span>
              <strong>{formatNaira(analysis.net, { sign: true })}</strong>
              <span className="overview__net-note">{netCaption(analysis)}</span>
            </div>
          </div>

          <div className="overview__art">
            <div className="overview__txn">
              <span className="mono-label">In the story</span>
              <strong>
                <Counter value={analysis.txCount} duration={900} delay={420} />
              </strong>
              <span>transactions</span>
            </div>
            <img
              className="overview__coins"
              src={RENDERS.coins}
              srcSet={renderSrcSet(RENDERS.coins, RENDERS.coinsSm)}
              sizes="(max-width: 900px) 80vw, 32vw"
              width={1400}
              height={1400}
              loading="lazy"
              decoding="async"
              alt="Stacks of gold Naira coins stamped OPay Wrapped 2026"
            />
            <p className="overview__note">
              <Icon name="info" size={15} /> Totals exclude mirrored transfers between your own OPay accounts. Fees are included in money out.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* 03 — Main character ---------------------------------------------------- */

export function BiggestChapter({ analysis }: ChapterProps) {
  const tx = analysis.biggest;
  if (!tx) return null;
  const category = CATEGORY_META[tx.category];
  const isIn = tx.direction === 'in';
  return (
    <section className="chapter chapter--biggest theme-indigo-deep" aria-labelledby="chapter-biggest-title">
      <span className="chapter__folio" aria-hidden="true">03</span>
      <div className="chapter__inner biggest">
        <div className="biggest__copy">
          <p className="kicker kicker--gold">The main character</p>
          <h2 className="chapter__title" id="chapter-biggest-title">
            {biggestHeadline(tx.direction)}
          </h2>
          <p className="chapter__copy">{biggestCopy(analysis)}</p>

          <div className={`receipt-ticket${isIn ? ' receipt-ticket--in' : ''}`}>
            <div className="receipt-ticket__top">
              <span>Biggest single transaction</span>
              <span>{isIn ? 'Money in' : 'Money out'}</span>
            </div>
            <div className="receipt-ticket__dash" aria-hidden="true" />
            <div className="receipt-ticket__row">
              <div>
                <p className="receipt-ticket__merchant">{tx.counterparty}</p>
                <p className="receipt-ticket__desc">{tx.description}</p>
              </div>
              <span className="receipt-ticket__cat">{category?.shortLabel ?? 'Other'}</span>
            </div>
            <strong className="receipt-ticket__amount">
              <Counter value={tx.amount} delay={380} format={(v) => formatNaira(v)} />
            </strong>
            <div className="receipt-ticket__meta">
              <span>{formatISOShort(tx.date)}</span>
              <span>{tx.time ? `at ${tx.time.slice(0, 5)}` : 'time not in export'}</span>
              <span>{tx.channel || 'OPay'}</span>
            </div>
            <div className="receipt-ticket__barcode" aria-hidden="true" />
            <p className="receipt-ticket__serial">Keep this slip · {tx.reference.slice(0, 12) || 'no reference'}</p>
          </div>
        </div>

        <div className="biggest__art">
          <img
            src={RENDERS.receipt}
            srcSet={renderSrcSet(RENDERS.receipt, RENDERS.receiptSm)}
            sizes="(max-width: 900px) 70vw, 34vw"
            width={1400}
            height={1400}
            loading="lazy"
            decoding="async"
            alt="A curled 3D receipt reading OPay Wrapped, edition 2026"
          />
          <span className="biggest__art-note">
            <Asterisk size={15} /> One for the history books
          </span>
        </div>
      </div>
    </section>
  );
}

/* 04 — Peak month -------------------------------------------------------- */

export function PeakMonthChapter({ statement, analysis }: ChapterProps) {
  const peak = analysis.peakMonth;
  if (!peak) return null;
  const month = peakMonthName(analysis, statement);
  return (
    <section className="chapter chapter--month theme-mint" aria-labelledby="chapter-month-title">
      <span className="chapter__folio" aria-hidden="true">04</span>
      <div className="chapter__inner month">
        <div className="split-head split-head--mint">
          <div>
            <p className="kicker kicker--ink">The month that went harder</p>
            <h2 className="chapter__title" id="chapter-month-title">
              {peakHeadline(analysis, statement)}
            </h2>
            <p className="chapter__copy">{peakCopy(analysis, statement)}</p>
          </div>
          <div className="month__badge" aria-hidden="true">
            <span className="month__badge-top">Top month</span>
            <span className="month__badge-month">{month}</span>
            <span className="month__badge-year">{peak.year}</span>
          </div>
        </div>

        <div className="month__chart">
          <div className="month__chart-head">
            <span>Money out, month by month</span>
            <span>Peak in gold</span>
          </div>
          <MonthBars months={analysis.months} peakKey={peak.key} average={analysis.monthlyAverageOut} />
          <div className="month__chart-foot">
            <span>
              Highest month <strong>{peak.fullLabel}</strong>
            </span>
            <span>
              <strong>
                <Counter value={peak.outflow} delay={440} format={(v) => formatNaira(v)} />
              </strong>{' '}
              out · {formatPercent(analysis.peakMonthShare)} of money out
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* 05 — Recipients -------------------------------------------------------- */

export function RecipientsChapter({ analysis }: ChapterProps) {
  const top = analysis.recipients[0];
  if (!top) return null;
  const rest = analysis.recipients.slice(1, 5);
  const incoming = analysis.recipientsDirection === 'in';
  return (
    <section className="chapter chapter--recipients theme-indigo" aria-labelledby="chapter-recipients-title">
      <span className="chapter__folio" aria-hidden="true">05</span>
      <div className="chapter__inner recipients">
        <div className="split-head">
          <div>
            <p className="kicker kicker--mint">{incoming ? 'Your senders' : 'Your VIPs'}</p>
            <h2 className="chapter__title" id="chapter-recipients-title">
              {recipientsHeadline(analysis)}
            </h2>
          </div>
          <p className="chapter__copy">{recipientsCopy(analysis)}</p>
        </div>

        <div className="recipients__body">
          <div className="recipients__list-wrap" data-no-swipe>
            {rest.length > 0 ? (
              <>
                <p className="mono-label recipients__list-label">Next on the list</p>
                <ol className="recipients__list">
                  {rest.map((person, index) => (
                    <li key={person.name} className="recipient" style={{ '--i': index } as CSSProperties}>
                      <span className="recipient__rank">{String(index + 2).padStart(2, '0')}</span>
                      <div className="recipient__main">
                        <div className="recipient__row">
                          <span className="recipient__name">{person.name}</span>
                          <span className="recipient__count">{person.count}×</span>
                        </div>
                        <div className="recipient__bar" aria-hidden="true">
                          <span style={{ '--v': Math.max(0.06, person.count / Math.max(1, top.count)) } as CSSProperties} />
                        </div>
                        <div className="recipient__meta">
                          <span>{person.categoryLabel}</span>
                          <span>
                            {formatNaira(person.total)} · {formatPercent(person.shareOfOut)} of money {incoming ? 'in' : 'out'}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <div className="recipients__solo">
                <Asterisk size={22} />
                <p>One name. All the appearances. A short list, and a very clear main character.</p>
              </div>
            )}
          </div>

          <aside className="recipient-feature" aria-label="Most frequent counterparty">
            <img
              className="recipient-feature__art"
              src={RENDERS.thankyou}
              srcSet={renderSrcSet(RENDERS.thankyou, RENDERS.thankyouSm)}
              sizes="(max-width: 900px) 84vw, 34vw"
              width={1400}
              height={1400}
              loading="lazy"
              decoding="async"
              alt="A mint envelope holding a thank-you card with a gold wax seal"
            />
            <div className="recipient-feature__panel">
              <div className="recipient-feature__top">
                <span className="recipient-feature__rank">01</span>
                <span className="mono-label">{incoming ? 'Most frequent sender' : 'Most frequent recipient'}</span>
              </div>
              <strong className="recipient-feature__name">{top.name}</strong>
              <div className="recipient-feature__stats">
                <span>
                  <b>
                    <Counter value={top.count} delay={340} duration={800} />
                  </b>{' '}
                  transactions
                </span>
                <span>
                  <b>
                    <Counter value={top.total} delay={410} format={(v) => formatNaira(v)} />
                  </b>{' '}
                  moved
                </span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

/* 06 — Categories -------------------------------------------------------- */

export function CategoriesChapter({ analysis }: ChapterProps) {
  return (
    <section className="chapter chapter--categories theme-paper" aria-labelledby="chapter-categories-title">
      <span className="chapter__folio" aria-hidden="true">06</span>
      <div className="chapter__inner categories">
        <div className="split-head">
          <div>
            <p className="kicker kicker--ink">Where it went</p>
            <h2 className="chapter__title" id="chapter-categories-title">
              {categoriesHeadline(analysis)}
            </h2>
          </div>
          <p className="chapter__copy">{categoriesCopy(analysis)}</p>
        </div>
        <CategoryWheel categories={analysis.categories} totalOut={analysis.totalOut} />
        <p className="categories__note">
          <Icon name="info" size={15} /> Categories come from transaction narrations. Mirrored transfers between your own OPay accounts are excluded from money out.
        </p>
      </div>
    </section>
  );
}

/* 07 — Active day -------------------------------------------------------- */

export function ActiveDayChapter({ statement, analysis }: ChapterProps) {
  const day = analysis.activeDay;
  if (!day) return null;
  const { habits } = analysis;
  return (
    <section className="chapter chapter--active-day theme-indigo-deep" aria-labelledby="chapter-active-title">
      <span className="chapter__folio" aria-hidden="true">07</span>
      <div className="chapter__inner active-day">
        <div className="split-head">
          <div>
            <p className="kicker kicker--gold">Your busiest money day</p>
            <h2 className="chapter__title" id="chapter-active-title">
              {activeDayHeadline(analysis)}
            </h2>
          </div>
          <p className="chapter__copy">{activeDayCopy(analysis)}</p>
        </div>

        <div className="active-day__calendar">
          <div className="active-day__cal-head">
            <span className="mono-label">Every day in your statement</span>
            <span className="mono-label">{statement.period.label}</span>
          </div>
          <Heatmap period={statement.period} daily={habits.daily} busiestDate={day.date} theme="dark" />
        </div>

        <dl className="active-day__stats">
          <div>
            <dt>Busiest weekday</dt>
            <dd>
              {habits.busiestWeekday.label}
              <span>{habits.busiestWeekday.count} transactions</span>
            </dd>
          </div>
          <div>
            <dt>Busiest hour</dt>
            <dd>
              {habits.busiestHour != null ? weekdayHourLabel(habits.busiestHour) : 'No times in export'}
              <span>{habits.busiestHour != null ? `based on ${habits.timedCount} timed rows` : 'dates only'}</span>
            </dd>
          </div>
          <div>
            <dt>Active days</dt>
            <dd>
              <Counter value={habits.activeDays} delay={400} duration={800} />
              <span>of {habits.daysInPeriod} days</span>
            </dd>
          </div>
          <div>
            <dt>Longest streak</dt>
            <dd>
              <Counter value={habits.longestStreak} delay={460} duration={800} /> day{habits.longestStreak === 1 ? '' : 's'}
              <span>in a row</span>
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

/* 08 — Fees -------------------------------------------------------------- */

export function FeesChapter({ analysis }: ChapterProps) {
  const { fees } = analysis;
  return (
    <section className="chapter chapter--fees theme-gold" aria-labelledby="chapter-fees-title">
      <span className="chapter__folio" aria-hidden="true">08</span>
      <div className="chapter__inner fees">
        <div className="fees__head">
          <div>
            <p className="kicker kicker--ink">Fees, honestly</p>
            <h2 className="chapter__title" id="chapter-fees-title">
              {feesHeadline(analysis)}
            </h2>
            <p className="chapter__copy">{feesCopy(analysis)}</p>
          </div>
          <div className="fees__art" aria-hidden="true">
            <img
              src={RENDERS.coins}
              srcSet={renderSrcSet(RENDERS.coins, RENDERS.coinsSm)}
              sizes="(max-width: 900px) 55vw, 26vw"
              width={1400}
              height={1400}
              loading="lazy"
              decoding="async"
              alt=""
            />
          </div>
        </div>

        <dl className="fees__stats">
          <div>
            <dt>Total fees</dt>
            <dd>
              <Counter value={fees.total} delay={240} format={(v) => formatNaira(v)} />
            </dd>
            <span>{fees.count} fee event{fees.count === 1 ? '' : 's'}</span>
          </div>
          <div>
            <dt>Share of money out</dt>
            <dd>{formatPercent(fees.shareOfOut)}</dd>
            <span>of {formatNaira(analysis.totalOut)}</span>
          </div>
          <div>
            <dt>Average per fee</dt>
            <dd>
              <Counter value={fees.total > 0 ? fees.avgPerFee : 0} delay={360} format={(v) => formatNaira(v)} />
            </dd>
            <span>when a fee applied</span>
          </div>
          <div>
            <dt>Biggest single fee</dt>
            <dd>
              <Counter value={fees.largest ? fees.largest.amount : 0} delay={440} format={(v) => formatNaira(v)} />
            </dd>
            <span>{fees.largest ? fees.largest.description : 'No fees on this statement'}</span>
          </div>
        </dl>

        {fees.types.length > 0 ? (
          <div className="fees__breakdown">
            <span className="mono-label">What the fees were for</span>
            <ul>
              {fees.types.slice(0, 4).map((type) => (
                <li key={type.label}>
                  <span>{type.label}</span>
                  <em>{type.count}×</em>
                  <strong>{formatNaira(type.amount)}</strong>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="fees__clean">
            <Asterisk size={16} /> Nothing to itemise. A very clean statement.
          </p>
        )}
      </div>
    </section>
  );
}

/* 09 — Personality ------------------------------------------------------- */

export function PersonalityChapter({ statement, analysis }: ChapterProps) {
  const { persona } = analysis;
  return (
    <section className="chapter chapter--personality theme-indigo-deep" aria-labelledby="chapter-persona-title">
      <span className="chapter__folio" aria-hidden="true">09</span>
      <div className="chapter__inner personality">
        <div className="personality__copy">
          <p className="kicker kicker--mint">Your money personality</p>
          <h2 className="chapter__title personality__name" id="chapter-persona-title">
            {persona.name}.
          </h2>
          <p className="personality__tagline">{persona.tagline}</p>
          <p className="chapter__copy">{persona.description}</p>
          <TraitMeters traits={persona.traits} />
        </div>

        <div className="personality__art">
          <img
            className="personality__loop"
            src={RENDERS.loop}
            srcSet={renderSrcSet(RENDERS.loop, RENDERS.loopSm)}
            sizes="(max-width: 900px) 84vw, 40vw"
            width={1400}
            height={1400}
            loading="lazy"
            decoding="async"
            alt="A glossy mint OPay loop sculpture with an indigo bar, resting on a plinth"
          />
          <div className="personality__plaque">
            <div className="personality__plaque-top">
              <Asterisk size={16} />
              <span>Certified by your statement</span>
            </div>
            <ul>
              {persona.reasons.map((reason) => (
                <li key={reason.label}>
                  <span>{reason.label}</span>
                  <p>{reason.text}</p>
                </li>
              ))}
            </ul>
            <span className="personality__plaque-serial">
              Money personality · {statement.period.yearLabel} · OPay Wrapped by Selim Abdulsalam
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* 10 — Observations ------------------------------------------------------ */

export function ObservationsChapter({ analysis }: ChapterProps) {
  return (
    <section className="chapter chapter--observations theme-paper" aria-labelledby="chapter-observations-title">
      <span className="chapter__folio" aria-hidden="true">10</span>
      <div className="chapter__inner observations">
        <div className="split-head">
          <div>
            <p className="kicker kicker--ink">Things we noticed</p>
            <h2 className="chapter__title" id="chapter-observations-title">
              Things we noticed (and couldn’t unsee).
            </h2>
          </div>
          <p className="chapter__copy">
            A few patterns hiding in plain sight, pulled straight from your rows. No judgement, just evidence.
          </p>
        </div>

        <div className="observations__grid">
          {analysis.observations.map((observation, index) => (
            <article key={observation.id} className={`obs-slip obs-slip--${observation.tone}`}>
              <div className="obs-slip__top">
                <span className="obs-slip__num">{String(index + 1).padStart(2, '0')}</span>
                <Icon name={observation.icon} size={22} />
              </div>
              <h3>{observation.title}</h3>
              <p>{observation.body}</p>
              {observation.stat ? (
                <div className="obs-slip__stat">
                  <span>{observation.stat}</span>
                  <Asterisk size={14} />
                </div>
              ) : null}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* 11 — Finale ------------------------------------------------------------ */

export function FinaleChapter({ statement, analysis, onShare, onOpenSummary, onOpenRecap, onOpenVideo }: ChapterProps) {
  const name = displayName(statement);
  const peak = analysis.peakMonth;
  const top = analysis.recipients[0];
  return (
    <section className="chapter chapter--finale theme-indigo" aria-labelledby="chapter-finale-title">
      <span className="chapter__folio" aria-hidden="true">11</span>
      <div className="chapter__inner finale">
        <div className="finale__copy">
          <p className="kicker kicker--gold">The wrap</p>
          <h2 className="chapter__title finale__title" id="chapter-finale-title">
            {name ? (
              <>
                <span className="finale__name">{name},</span> that’s a wrap.
              </>
            ) : (
              finaleHeadline(statement)
            )}
          </h2>
          <p className="chapter__copy">{finaleCopy()}</p>

          <div className="finale__actions">
            <button type="button" className="btn btn--mint btn--large" onClick={onOpenRecap}>
              <Icon name="download" size={20} /> Download full recap
            </button>
            <div className="finale__icon-actions" role="group" aria-label="Share or export the wrap">
              <button
                type="button"
                className="btn btn--outline-light btn--large btn--icon"
                onClick={onOpenVideo}
                aria-label="Download recap video"
                title="Download recap video"
              >
                <Icon name="video" size={22} />
              </button>
              <button
                type="button"
                className="btn btn--outline-light btn--large btn--icon"
                onClick={() => onShare('finale')}
                aria-label="Share this wrap"
                title="Share this wrap"
              >
                <Icon name="share" size={20} />
              </button>
              {/* Hand-drawn margin note pointing back at the video export button. Decorative:
                  the button already carries its own aria-label. */}
              <span className="finale__hint" aria-hidden="true">
                <svg className="finale__hint-arrow" viewBox="0 0 74 40" focusable="false">
                  <path
                    className="finale__hint-line"
                    pathLength={1}
                    d="M70 20 C68 40 64 56 50 60 C36 65 15 64 0 55 C-8 50 -14 46 -20 43"
                  />
                  <path className="finale__hint-head" d="M-20 43 L-14 52 M-20 43 L-9 42.4" />
                </svg>
                <Icon name="arrow-up-right" size={15} className="finale__hint-mobile-arrow" />
                <span className="finale__hint-label">save it as a video</span>
              </span>
            </div>
          </div>
          <button type="button" className="text-link finale__summary-link" onClick={onOpenSummary}>
            Open the full financial summary <Icon name="arrow-right" size={19} />
          </button>
        </div>

        <div className="finale__art">
          <div className="finale__ring" aria-hidden="true" />
          <div className="finale__summary">
            <div className="finale__summary-head">
              <span>Your wrap in one column</span>
              <span>{statement.period.shortLabel}</span>
            </div>
            <div className="finale__summary-dash" aria-hidden="true" />
            <dl>
              <div>
                <dt>Money in</dt>
                <dd>
                  <Counter value={analysis.totalIn} delay={340} format={(v) => formatNaira(v)} />
                </dd>
              </div>
              <div>
                <dt>Money out</dt>
                <dd>
                  <Counter value={analysis.totalOut} delay={420} format={(v) => formatNaira(v)} />
                </dd>
              </div>
              <div>
                <dt>Biggest month</dt>
                <dd>{peak ? peak.fullLabel : '–'}</dd>
              </div>
              <div>
                <dt>{analysis.recipientsDirection === 'in' ? 'Top sender' : 'Top recipient'}</dt>
                <dd>{top ? top.name : '–'}</dd>
              </div>
              <div>
                <dt>Money personality</dt>
                <dd>{analysis.persona.name}</dd>
              </div>
            </dl>
            <div className="finale__summary-foot">
              <span>
                {analysis.txCount} transactions · {statement.period.label}
              </span>
              <Asterisk size={16} />
            </div>
          </div>
          <img
            className="finale__card"
            src={RENDERS.card}
            srcSet={renderSrcSet(RENDERS.card, RENDERS.cardSm)}
            sizes="(max-width: 900px) 52vw, 20vw"
            width={1400}
            height={1400}
            loading="lazy"
            decoding="async"
            alt=""
            aria-hidden="true"
          />
        </div>
      </div>
    </section>
  );
}

