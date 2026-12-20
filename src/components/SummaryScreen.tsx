import type { CSSProperties } from 'react';
import { BRAND } from '../lib/brand';
import { weekdayHourLabel } from '../lib/analyze';
import { CATEGORY_META } from '../lib/categories';
import { displayName, peakMonthName } from '../lib/copy';
import { formatISODayMonth, formatISOShort } from '../lib/dates';
import { formatNaira, formatPercent } from '../lib/money';
import { RENDERS } from '../lib/renders';
import { FEATURE_FLAGS } from '../lib/feature-flags';
import type { ThemeId } from '../lib/themes';
import type { Analysis, SlideId, Statement } from '../lib/types';
import { BrandLockup } from './Brand';
import { Asterisk, Icon } from './Icon';
import { ThemePicker } from './ThemePicker';
import { CategoryWheel, Heatmap, TraitMeters } from './story/Charts';

interface SummaryScreenProps {
  statement: Statement;
  analysis: Analysis;
  onBackToStory: () => void;
  onHome: () => void;
  onShare: (slide: SlideId) => void;
  onOpenRecap: () => void;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
}

function FlowBars({ analysis }: { analysis: Analysis }) {
  const months = analysis.months;
  const max = Math.max(1, ...months.map((m) => Math.max(m.inflow, m.outflow)));
  return (
    <div className="flow-bars" role="group" aria-label="Money in and money out per month">
      <div className="flow-bars__legend" aria-hidden="true">
        <span>
          <i className="is-in" /> Money in
        </span>
        <span>
          <i className="is-out" /> Money out
        </span>
      </div>
      <div className="flow-bars__scroll">
        <div className="flow-bars__inner" style={{ '--cols': months.length } as CSSProperties}>
          <div className="flow-bars__plot" aria-hidden="true">
            {months.map((month, index) => (
              <div className="flow-bars__group" key={month.key}>
                <span
                  className="flow-bars__bar flow-bars__bar--in"
                  style={{ '--v': month.inflow / max, '--i': index } as CSSProperties}
                  title={`${month.fullLabel}: ${formatNaira(month.inflow)} in`}
                />
                <span
                  className="flow-bars__bar flow-bars__bar--out"
                  style={{ '--v': month.outflow / max, '--i': index } as CSSProperties}
                  title={`${month.fullLabel}: ${formatNaira(month.outflow)} out`}
                />
              </div>
            ))}
          </div>
          <div className="flow-bars__labels" aria-hidden="true">
            {months.map((month) => (
              <span key={month.key}>{months.length > 12 ? month.label.replace(' 20', ' ’') : month.shortLabel}</span>
            ))}
          </div>
        </div>
      </div>
      <table className="sr-only">
        <caption>Money in and money out per month</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Money in</th>
            <th scope="col">Money out</th>
            <th scope="col">Net</th>
            <th scope="col">Transactions</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.key}>
              <th scope="row">{m.fullLabel}</th>
              <td>{formatNaira(m.inflow)}</td>
              <td>{formatNaira(m.outflow)}</td>
              <td>{formatNaira(m.net, { sign: true })}</td>
              <td>{m.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SectionHead({ num, title, note }: { num: string; title: string; note?: string }) {
  return (
    <div className="summary-section__head">
      <span className="summary-section__num">{num}</span>
      <h2>{title}</h2>
      {note ? <p>{note}</p> : null}
    </div>
  );
}

export function SummaryScreen({ statement, analysis, onBackToStory, onHome, onShare, onOpenRecap, theme, onThemeChange }: SummaryScreenProps) {
  const name = displayName(statement);
  const year = statement.period.yearLabel;
  const title = name ? `${name}’s ${year} Wrapped, on paper.` : `Your ${year} Wrapped, on paper.`;
  const { validation, period, meta } = statement;
  const peak = analysis.peakMonth;
  const top = analysis.recipients[0];
  const biggest = analysis.biggest;
  const statusLabel = validation.status === 'reconciled' ? 'Reconciled to the kobo' : validation.status === 'partial' ? 'Partly reconciled' : 'Rows validated';
  const incoming = analysis.recipientsDirection === 'in';
  const restObservations = analysis.observations;

  return (
    <div className="summary-page" data-theme={theme}>
      <header className="summary-header">
        <div className="summary-header__inner">
          <BrandLockup />
          <div className="summary-header__actions">
            <button type="button" className="text-link summary-header__back" onClick={onBackToStory} aria-label="Back to Wrapped">
              <Icon name="arrow-left" size={18} />
              <span className="summary-header__back-label">Back to Wrapped</span>
            </button>
            <ThemePicker theme={theme} onChange={onThemeChange} tone="light" />
            <button type="button" className="btn btn--primary btn--small" onClick={onOpenRecap}>
              <Icon name="download" size={18} />
              <span className="summary-header__pdf-full">Download recap PDF</span>
              <span className="summary-header__pdf-short">PDF recap</span>
            </button>
          </div>
        </div>
      </header>

      <main className="summary">
        <div className="shell">
          <section className="summary-hero summary-band summary-band--night" aria-labelledby="summary-title">
            <span className="summary-hero__ring" aria-hidden="true" />
            <div className="summary-hero__copy">
              <p className="kicker kicker--ink">The full financial recap</p>
              <h1 id="summary-title">{title}</h1>
              <p className="summary-hero__lead">
                Everything that made the cut, with the working shown. Prepared locally from <strong>{meta.fileName}</strong> for{' '}
                {period.label}.
              </p>
              <ul className="summary-meta" aria-label="Recap details">
                <li>
                  <Icon name={validation.status === 'reconciled' ? 'shield' : 'info'} size={16} /> {statusLabel}
                </li>
                <li>{analysis.txCount} external transactions</li>
                <li>{validation.internalPairs} internal pair{validation.internalPairs === 1 ? '' : 's'} excluded</li>
                <li>Nothing uploaded</li>
              </ul>
              <div className="summary-hero__actions">
                <button type="button" className="btn btn--mint" onClick={onOpenRecap}>
                  <Icon name="download" size={19} /> Download full recap
                </button>
                <button type="button" className="btn btn--outline-light" onClick={() => onShare('finale')}>
                  <Icon name="share" size={18} /> Share the wrap
                </button>
              </div>
            </div>
            <aside className="summary-hero__stamp" aria-hidden="true">
              <Asterisk size={22} />
              <span>OPay Wrapped</span>
              <strong>{period.shortLabel}</strong>
              <span>Full recap · no. 001</span>
            </aside>
          </section>

          <section className="summary-kpis summary-band" aria-label="Headline numbers">
            <div>
              <span className="summary-kpis__label">Total received</span>
              <strong>{formatNaira(analysis.totalIn)}</strong>
              <span className="summary-kpis__note">
                {analysis.inCount} credit{analysis.inCount === 1 ? '' : 's'} · {formatPercent(analysis.inCount / Math.max(1, analysis.txCount))} of transactions
              </span>
            </div>
            <div>
              <span className="summary-kpis__label">Total spent</span>
              <strong>{formatNaira(analysis.totalOut)}</strong>
              <span className="summary-kpis__note">
                {analysis.outCount} debit{analysis.outCount === 1 ? '' : 's'} · includes {formatNaira(analysis.fees.total)} in fees
              </span>
            </div>
            <div>
              <span className="summary-kpis__label">Net flow</span>
              <strong>{formatNaira(analysis.net, { sign: true })}</strong>
              <span className="summary-kpis__note">{analysis.net >= 0 ? 'Money in minus money out' : 'More went out than came in'}</span>
            </div>
            <div>
              <span className="summary-kpis__label">Transactions</span>
              <strong>{analysis.txCount}</strong>
              <span className="summary-kpis__note">
                {validation.internalTransactions} internal rows excluded (mirrored transfers and savings moves)
              </span>
            </div>
          </section>

          {/* 01 — At a glance */}
          <section className="summary-section summary-band summary-band--paper" aria-labelledby="sum-glance">
            <SectionHead
              num="01"
              title="The period at a glance"
              note="The headline numbers and where they came from. Every figure below is calculated from the external transactions in your statement."
            />
            <dl className="glance-grid" id="sum-glance">
              <div>
                <dt>Biggest single transaction</dt>
                <dd>{biggest ? formatNaira(biggest.amount) : '—'}</dd>
                <span>
                  {biggest
                    ? `${biggest.counterparty} · ${formatISOShort(biggest.date)} · ${biggest.direction === 'in' ? 'money in' : 'money out'}`
                    : 'No transactions'}
                </span>
              </div>
              <div>
                <dt>Highest spending month</dt>
                <dd>{peak ? peak.fullLabel : '—'}</dd>
                <span>
                  {peak
                    ? `${formatNaira(peak.outflow)} out · ${formatPercent(analysis.peakMonthShare)} of money out`
                    : 'No money out recorded'}
                </span>
              </div>
              <div>
                <dt>Average monthly spend</dt>
                <dd>{formatNaira(analysis.monthlyAverageOut)}</dd>
                <span>
                  Total money out ÷ {period.monthCount} calendar month{period.monthCount === 1 ? '' : 's'} in this statement
                </span>
              </div>
              <div>
                <dt>Most financially active day</dt>
                <dd>{analysis.activeDay ? formatISODayMonth(analysis.activeDay.date) : '—'}</dd>
                <span>
                  {analysis.activeDay
                    ? `${analysis.activeDay.count} transactions · ${formatNaira(analysis.activeDay.totalIn + analysis.activeDay.totalOut)} moved`
                    : 'No active days'}
                </span>
              </div>
              <div>
                <dt>{incoming ? 'Most frequent sender' : 'Most frequent recipient'}</dt>
                <dd>{top ? top.name : '—'}</dd>
                <span>{top ? `${top.count}× · ${formatNaira(top.total)} · ${top.categoryLabel}` : 'No counterparties found'}</span>
              </div>
              <div>
                <dt>Transaction charges &amp; fees</dt>
                <dd>{formatNaira(analysis.fees.total)}</dd>
                <span>
                  {analysis.fees.count} fee event{analysis.fees.count === 1 ? '' : 's'} · {formatPercent(analysis.fees.shareOfOut)} of money out
                </span>
              </div>
            </dl>
          </section>

          {/* 02 — Monthly cashflow */}
          <section className="summary-section summary-band summary-band--gold" aria-labelledby="sum-monthly">
            <SectionHead
              num="02"
              title="Money in and out, month by month"
              note={`Your highest money-in month was ${analysis.bestInMonth ? analysis.bestInMonth.fullLabel : 'not recorded'}; your highest money-out month was ${peak ? peak.fullLabel : 'not recorded'}.`}
            />
            <div className="summary-chart" id="sum-monthly">
              <FlowBars analysis={analysis} />
            </div>
            <div className="table-scroll summary-table-wrap">
              <table className="summary-table">
                <caption className="sr-only">Monthly cashflow table</caption>
                <thead>
                  <tr>
                    <th scope="col">Month</th>
                    <th scope="col" className="is-num">
                      Money in
                    </th>
                    <th scope="col" className="is-num">
                      Money out
                    </th>
                    <th scope="col" className="is-num">
                      Net
                    </th>
                    <th scope="col" className="is-num">
                      Transactions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.months.map((m) => (
                    <tr key={m.key} className={peak?.key === m.key ? 'is-peak' : undefined}>
                      <th scope="row">
                        {m.fullLabel}
                        {peak?.key === m.key ? <span className="summary-table__flag">Peak spend</span> : null}
                      </th>
                      <td className="is-num">{formatNaira(m.inflow)}</td>
                      <td className="is-num">{formatNaira(m.outflow)}</td>
                      <td className={`is-num${m.net < 0 ? ' is-negative' : ''}`}>{formatNaira(m.net, { sign: true })}</td>
                      <td className="is-num">{m.count}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">Total</th>
                    <td className="is-num">{formatNaira(analysis.totalIn)}</td>
                    <td className="is-num">{formatNaira(analysis.totalOut)}</td>
                    <td className={`is-num${analysis.net < 0 ? ' is-negative' : ''}`}>{formatNaira(analysis.net, { sign: true })}</td>
                    <td className="is-num">{analysis.txCount}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* 03 — Categories */}
          <section className="summary-section summary-band summary-band--sheet" aria-labelledby="sum-categories">
            <SectionHead
              num="03"
              title="Where the money went"
              note="Money out only, grouped by the category rules described in “How we counted”. Mirrored transfers between your own OPay accounts are left out."
            />
            <div id="sum-categories">
              {analysis.categories.length > 0 ? (
                <>
                  <CategoryWheel categories={analysis.categories} totalOut={analysis.totalOut} />
                  <div className="table-scroll summary-table-wrap">
                    <table className="summary-table">
                      <caption className="sr-only">Spending by category</caption>
                      <thead>
                        <tr>
                          <th scope="col">Category</th>
                          <th scope="col" className="is-num">
                            Transactions
                          </th>
                          <th scope="col" className="is-num">
                            Amount
                          </th>
                          <th scope="col" className="is-num">
                            Share of money out
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {analysis.categories.map((c) => (
                          <tr key={c.key}>
                            <th scope="row">
                              <span className="summary-dot" style={{ background: c.color }} aria-hidden="true" />
                              {c.label}
                            </th>
                            <td className="is-num">{c.count}</td>
                            <td className="is-num">{formatNaira(c.amount)}</td>
                            <td className="is-num">{formatPercent(c.share)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p className="summary-empty">No money-out transactions in this statement, so there are no spending categories to show.</p>
              )}
            </div>
          </section>

          {/* 04 — Recipients */}
          <section className="summary-section summary-band summary-band--mint" aria-labelledby="sum-people">
            <SectionHead
              num="04"
              title={incoming ? 'Most frequent senders' : 'Most frequent recipients'}
              note={`Ranked by number of transactions, then by total value. Fees, internal transfers${incoming ? '' : ' and cash withdrawals'} are not counted${incoming ? '' : ' as recipients'}.`}
            />
            <div id="sum-people">
              {analysis.recipients.length > 0 ? (
                <div className="table-scroll">
                  <table className="summary-table">
                    <caption className="sr-only">Most frequent {incoming ? 'senders' : 'recipients'}</caption>
                    <thead>
                      <tr>
                        <th scope="col">#</th>
                        <th scope="col">{incoming ? 'Sender' : 'Recipient'}</th>
                        <th scope="col">Category</th>
                        <th scope="col" className="is-num">
                          Transactions
                        </th>
                        <th scope="col" className="is-num">
                          Total
                        </th>
                        <th scope="col" className="is-num">
                          Share of money {incoming ? 'in' : 'out'}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.recipients.slice(0, 10).map((person, index) => (
                        <tr key={person.name}>
                          <td className="summary-rank">{String(index + 1).padStart(2, '0')}</td>
                          <th scope="row">{person.name}</th>
                          <td>{person.categoryLabel}</td>
                          <td className="is-num">{person.count}</td>
                          <td className="is-num">{formatNaira(person.total)}</td>
                          <td className="is-num">{formatPercent(person.shareOfOut)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="summary-empty">No eligible {incoming ? 'senders' : 'recipients'} were found in this statement.</p>
              )}
              <p className="summary-footnote">
                <Icon name="info" size={15} /> Your own account name is excluded when you transfer to another of your accounts. Recurring
                billers and airtime networks count as recipients when they appear on outgoing transactions.
              </p>
            </div>
          </section>

          {/* 05 — Fees */}
          <section className="summary-section summary-band summary-band--night summary-section--fees" aria-labelledby="sum-fees">
            <SectionHead
              num="05"
              title="Fees &amp; charges, in plain sight"
              note="Every debit classified as a fee, levy, commission or charge. Included in money out, and broken down here."
            />
            <div id="sum-fees">
              <dl className="summary-stat-strip">
                <div>
                  <dt>Total fees</dt>
                  <dd>{formatNaira(analysis.fees.total)}</dd>
                  <span>{analysis.fees.count} fee event{analysis.fees.count === 1 ? '' : 's'}</span>
                </div>
                <div>
                  <dt>Share of money out</dt>
                  <dd>{formatPercent(analysis.fees.shareOfOut)}</dd>
                  <span>of {formatNaira(analysis.totalOut)}</span>
                </div>
                <div>
                  <dt>Average per fee</dt>
                  <dd>{analysis.fees.total > 0 ? formatNaira(analysis.fees.avgPerFee) : '₦0'}</dd>
                  <span>per fee event</span>
                </div>
                <div>
                  <dt>Per transaction</dt>
                  <dd>{formatNaira(analysis.fees.perTransaction)}</dd>
                  <span>across {analysis.txCount} transactions</span>
                </div>
              </dl>
              {analysis.fees.types.length > 0 ? (
                <div className="table-scroll summary-table-wrap">
                  <table className="summary-table">
                    <caption className="sr-only">Fees by type</caption>
                    <thead>
                      <tr>
                        <th scope="col">Fee type</th>
                        <th scope="col" className="is-num">
                          Events
                        </th>
                        <th scope="col" className="is-num">
                          Amount
                        </th>
                        <th scope="col" className="is-num">
                          Share of fees
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.fees.types.map((type) => (
                        <tr key={type.label}>
                          <th scope="row">{type.label}</th>
                          <td className="is-num">{type.count}</td>
                          <td className="is-num">{formatNaira(type.amount)}</td>
                          <td className="is-num">{formatPercent(analysis.fees.total > 0 ? type.amount / analysis.fees.total : 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="summary-empty">No fees or charges were found in this statement.</p>
              )}
              {analysis.fees.largest ? (
                <p className="summary-footnote">
                  <Icon name="info" size={15} /> Biggest single fee: {formatNaira(analysis.fees.largest.amount)} on{' '}
                  {formatISOShort(analysis.fees.largest.date)} ({analysis.fees.largest.description}).
                </p>
              ) : null}
            </div>
          </section>

          {/* 06 — Habits */}
          <section className="summary-section summary-band summary-band--paper" aria-labelledby="sum-habits">
            <SectionHead
              num="06"
              title="Busiest days, habits &amp; savings"
              note="Dates and times come straight from each transaction row. The calendar below is shaded by how many external transactions happened each day."
            />
            <div id="sum-habits">
              <div className="summary-calendar">
                <div className="summary-calendar__head">
                  <span className="mono-label">Calendar heatmap · {period.label}</span>
                  <span className="mono-label">
                    Busiest day: {analysis.activeDay ? analysis.activeDay.label : '—'}
                  </span>
                </div>
                <Heatmap period={period} daily={analysis.habits.daily} busiestDate={analysis.activeDay?.date} theme="paper" compact />
              </div>
              <dl className="summary-stat-strip summary-stat-strip--five">
                <div>
                  <dt>Most active day</dt>
                  <dd>{analysis.activeDay ? formatISODayMonth(analysis.activeDay.date) : '—'}</dd>
                  <span>{analysis.activeDay ? `${analysis.activeDay.weekday} · ${analysis.activeDay.count} transactions` : ''}</span>
                </div>
                <div>
                  <dt>Busiest weekday</dt>
                  <dd>{analysis.habits.busiestWeekday.label}</dd>
                  <span>
                    {analysis.habits.busiestWeekday.count} transactions · {formatPercent(analysis.habits.busiestWeekday.share)}
                  </span>
                </div>
                <div>
                  <dt>Busiest hour</dt>
                  <dd>{analysis.habits.busiestHour != null ? weekdayHourLabel(analysis.habits.busiestHour) : '—'}</dd>
                  <span>{analysis.habits.timedCount > 0 ? `from ${analysis.habits.timedCount} timed rows` : 'no times in file'}</span>
                </div>
                <div>
                  <dt>Active days</dt>
                  <dd>
                    {analysis.habits.activeDays} <small>/ {analysis.habits.daysInPeriod}</small>
                  </dd>
                  <span>longest streak: {analysis.habits.longestStreak} day{analysis.habits.longestStreak === 1 ? '' : 's'}</span>
                </div>
                <div>
                  <dt>After-hours share</dt>
                  <dd>{analysis.habits.timedCount > 0 ? formatPercent(analysis.habits.nightShare) : '—'}</dd>
                  <span>of timed rows fell between 10 p.m. and 5 a.m.</span>
                </div>
              </dl>
              <dl className="summary-stat-strip summary-stat-strip--four summary-stat-strip--savings">
                <div>
                  <dt>Kept in OWealth (net)</dt>
                  <dd>{formatNaira(analysis.savings.netSaved)}</dd>
                  <span>{formatPercent(Math.max(0, analysis.savings.rate))} of money in this period</span>
                </div>
                <div>
                  <dt>Auto-saved in</dt>
                  <dd>{formatNaira(analysis.savings.autoSaved)}</dd>
                  <span>savings-side credits matched to internal transfers</span>
                </div>
                <div>
                  <dt>Withdrawn from savings</dt>
                  <dd>{formatNaira(analysis.savings.withdrawn)}</dd>
                  <span>savings-side debits matched to internal transfers</span>
                </div>
                <div>
                  <dt>OWealth interest earned</dt>
                  <dd>{formatNaira(analysis.savings.interestEarned)}</dd>
                  <span>counted as money in</span>
                </div>
              </dl>
              <p className="summary-footnote">
                <Icon name="info" size={15} /> When Wallet and Savings sections mirror the same OWealth movement, both rows are matched
                and left out of money in and money out. The savings-side row is used here, so your savings rate is not inflated either.
              </p>
            </div>
          </section>

          {/* 07 — Personality */}
          <section className="summary-section summary-band summary-band--night summary-section--persona" aria-labelledby="sum-persona">
            <SectionHead
              num="07"
              title="Your money personality"
              note="Chosen by a deterministic scoring model across spending mix, pace, timing, ticket size and saving habits. No randomness involved."
            />
            <div className="summary-persona" id="sum-persona">
              <div className="summary-persona__art">
                <img src={RENDERS.loop} alt="Mint OPay loop sculpture with an indigo bar on a plinth" width={1400} height={1400} loading="lazy" decoding="async" />
              </div>
              <div className="summary-persona__copy">
                <span className="kicker kicker--mint">You are</span>
                <h3>{analysis.persona.name}.</h3>
                <p className="summary-persona__tagline">{analysis.persona.tagline}</p>
                <p className="summary-persona__desc">{analysis.persona.description}</p>
                <div className="summary-persona__cols">
                  <TraitMeters traits={analysis.persona.traits} />
                  <ul className="summary-persona__reasons">
                    {analysis.persona.reasons.map((reason) => (
                      <li key={reason.label}>
                        <span>{reason.label}</span>
                        <p>{reason.text}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* 08 — Observations */}
          <section className="summary-section summary-band summary-band--gold summary-section--notes" aria-labelledby="sum-notes">
            <SectionHead
              num="08"
              title="Things we noticed"
              note="Observations only appear when the data supports them. Every claim below can be traced back to specific rows."
            />
            {restObservations.length > 0 ? (
              <ol className="summary-observations" id="sum-notes">
                {restObservations.map((obs, index) => (
                  <li key={obs.id}>
                    <div className="summary-observations__top">
                      <span>{String(index + 1).padStart(2, '0')}</span>
                      <Icon name={obs.icon} size={20} />
                    </div>
                    <h3>{obs.title}</h3>
                    <p>{obs.body}</p>
                    {obs.stat ? <span className="summary-observations__stat">{obs.stat}</span> : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="summary-empty">No extra observations for this statement yet.</p>
            )}
          </section>

          {/* 09 — Methodology */}
          <section className="summary-section summary-band summary-band--paper" aria-labelledby="sum-method">
            <SectionHead
              num="09"
              title="How we counted"
              note="The working behind every headline, so you can check us."
            />
            <div className="summary-method" id="sum-method">
              <div>
                <h3>Money in &amp; money out</h3>
                <p>
                  Money in is the sum of external credits; money out is the sum of external debits. Mirrored transfers between two of
                  your own OPay accounts (matched by section, opposite direction, time, amount and reference) are removed from both so
                  nothing is counted twice. They only count toward savings habits.
                </p>
              </div>
              <div>
                <h3>Monthly average</h3>
                <p>
                  Average monthly spend is total money out divided by the number of calendar months the statement spans, including
                  partial first and last months. For a 3 January to 28 December statement that is 12 months; for a single week it is
                  one month.
                </p>
              </div>
              <div>
                <h3>Biggest transaction &amp; peak month</h3>
                <p>
                  The biggest single transaction is the largest external row by amount, whether money in or out. Each month’s
                  spending is the sum of external debits dated in that month; the highest total wins, with earlier months winning ties.
                </p>
              </div>
              <div>
                <h3>Busiest day, weekday &amp; hour</h3>
                <p>
                  The most active day has the highest number of external transactions. Ties are broken by total value moved, then by
                  the earlier date. Busiest weekday uses the same count-and-value rule. Busiest hour only uses rows whose export includes
                  a time of day; night share covers 10 p.m. to 4:59 a.m.
                </p>
              </div>
              <div>
                <h3>Recipients &amp; categories</h3>
                <p>
                  Recipients are derived from narration text and ranked by transaction count. Fees, internal OWealth movements{incoming ? '' : ' and cash withdrawals'} are
                  excluded{incoming ? '' : ' from recipients'}, and your own account name is ignored. Categories are assigned by
                  deterministic keyword rules ({Object.keys(CATEGORY_META).length} categories including income, fees, savings and
                  “Everything else”); unusual merchant names can land in “Everything else”.
                </p>
              </div>
              <div>
                <h3>Fees, personality &amp; observations</h3>
                <p>
                  Fees are debits whose narration matches fee, charge, levy, commission, VAT or stamp-duty terms. Personality scores
                  are deterministic. Observations are generated only when their data threshold is met; no random or invented facts are
                  added. Amounts are rounded in kobo, so displayed totals can differ from the sum of rounded figures by at most a few
                  kobo.
                </p>
              </div>
            </div>

            {FEATURE_FLAGS.summaryStatementCheckDetails ? (
              <details className="summary-checks">
                <summary>
                  <span>Statement check details ({validation.checks.length} checks)</span>
                  <Icon name="chevron-down" size={20} />
                </summary>
                <ul>
                  {validation.checks.map((check) => (
                    <li key={check.id} className={`is-${check.status}`}>
                      <Icon name={check.status === 'pass' ? 'check' : check.status === 'warn' ? 'alert' : 'info'} size={17} />
                      <div>
                        <strong>{check.label}</strong>
                        <p>{check.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="summary-footnote">
                  {validation.rowsRead} rows read · {validation.rowsSkipped} skipped · {validation.duplicatesRemoved} duplicates removed ·{' '}
                  {validation.internalPairs} internal pairs matched
                  {validation.balanceDelta != null ? ` · consolidated balance difference ${formatNaira(validation.balanceDelta, { sign: true })}` : ''}.
                </p>
              </details>
            ) : null}
          </section>

          <div className="summary-closing summary-band summary-band--night">
            <div className="summary-bottom">
              <div>
                <p className="kicker kicker--ink">That’s the recap</p>
                <h2>Same numbers. Now with a paper trail.</h2>
              </div>
              <div className="summary-bottom__actions">
                <button type="button" className="btn btn--mint btn--large" onClick={onOpenRecap}>
                  <Icon name="download" size={20} /> Download recap PDF
                </button>
                <button type="button" className="btn btn--outline-light btn--large" onClick={onBackToStory}>
                  <Icon name="arrow-left" size={19} /> Back to Wrapped
                </button>
                <button type="button" className="text-link" onClick={onHome}>
                  Start over with another statement
                </button>
              </div>
            </div>

            <p className="summary-privacy">
              <Icon name="lock" size={16} /> {BRAND.privacy} This recap was generated from <strong>{meta.fileName}</strong> in this browser
              tab. {BRAND.unofficial} Built by{' '}
              <a href={BRAND.creatorUrl} target="_blank" rel="noopener noreferrer" className="summary-author-link">
                Selim Abdulsalam
              </a>
              .
            </p>
          </div>
        </div>
      </main>

      <footer className="summary-footer">
        <div className="shell summary-footer__inner">
          <BrandLockup variant="light" />
          <span className="summary-footer__note">Money personality: {analysis.persona.name} · {peak ? `${peakMonthName(analysis, statement)} peak` : period.label}</span>
        </div>
      </footer>
    </div>
  );
}
