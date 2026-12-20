import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  MONTHS_SHORT,
  addDaysISO,
  dayIndexFromIso,
  formatISODayMonth,
  formatISOShort,
  monthKeyFromISO,
  parseMonthKey,
  weekdayFromISO,
} from '../../lib/dates';
import { compactNaira, formatNaira, formatPercent } from '../../lib/money';
import type {
  CategoryBreakdown,
  DayActivity,
  MonthFlow,
  StatementPeriod,
  TraitScore,
} from '../../lib/types';

/* -------------------------------------------------------------------------- */
/* Month bars                                                                 */
/* -------------------------------------------------------------------------- */

interface MonthBarsProps {
  months: MonthFlow[];
  peakKey?: string;
  average?: number;
  label?: string;
}

export function MonthBars({ months, peakKey, average, label = 'Money out per month' }: MonthBarsProps) {
  const max = Math.max(1, ...months.map((m) => m.outflow));
  const avg = average ?? (months.length > 0 ? months.reduce((s, m) => s + m.outflow, 0) / months.length : 0);
  const avgPct = Math.min(1, avg / max);
  const cols = { '--cols': months.length } as CSSProperties;

  return (
    <div className="month-bars" role="group" aria-label={label}>
      <div className="month-bars__bars">
        <div className="month-bars__cols" style={cols} aria-hidden="true">
          {avg > 0 ? (
            <div className="month-bars__avg" style={{ '--avg': avgPct } as CSSProperties}>
              <span>avg {compactNaira(avg)}</span>
            </div>
          ) : null}
          {months.map((month, index) => {
            const isPeak = month.key === peakKey;
            return (
              <div className="month-col" key={month.key}>
                <div
                  className={`month-col__bar${isPeak ? ' is-peak' : ''}`}
                  style={{ '--v': Math.max(0, month.outflow / max), '--i': index } as CSSProperties}
                  title={`${month.fullLabel}: ${formatNaira(month.outflow)} out`}
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className="month-bars__labels" style={cols} aria-hidden="true">
        {months.map((month) => (
          <span key={month.key} className={month.key === peakKey ? 'is-peak' : undefined}>
            {month.shortLabel}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Money in</th>
            <th scope="col">Money out</th>
            <th scope="col">Transactions</th>
          </tr>
        </thead>
        <tbody>
          {months.map((month) => (
            <tr key={month.key}>
              <th scope="row">{month.fullLabel}</th>
              <td>{formatNaira(month.inflow)}</td>
              <td>{formatNaira(month.outflow)}</td>
              <td>{month.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Category wheel                                                             */
/* -------------------------------------------------------------------------- */

interface WheelSlice {
  key: string;
  label: string;
  shortLabel: string;
  amount: number;
  count: number;
  share: number;
  color: string;
}

interface CategoryWheelProps {
  categories: CategoryBreakdown[];
  totalOut: number;
}

function buildSlices(categories: CategoryBreakdown[]): WheelSlice[] {
  if (categories.length <= 6) {
    return categories.map((c) => ({
      key: c.key,
      label: c.label,
      shortLabel: c.label,
      amount: c.amount,
      count: c.count,
      share: c.share,
      color: c.color,
    }));
  }
  const top = categories.slice(0, 5);
  const rest = categories.slice(5);
  const otherAmount = rest.reduce((sum, c) => sum + Math.round(c.amount * 100), 0) / 100;
  const otherCount = rest.reduce((sum, c) => sum + c.count, 0);
  const otherShare = rest.reduce((sum, c) => sum + c.share, 0);
  return [
    ...top.map((c) => ({
      key: c.key,
      label: c.label,
      shortLabel: c.label,
      amount: c.amount,
      count: c.count,
      share: c.share,
      color: c.color,
    })),
    {
      key: 'rest',
      label: 'Everything else',
      shortLabel: 'Everything else',
      amount: otherAmount,
      count: otherCount,
      share: otherShare,
      color: '#B7B2A6',
    },
  ];
}

export function CategoryWheel({ categories, totalOut }: CategoryWheelProps) {
  const slices = useMemo(() => buildSlices(categories), [categories]);
  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = Math.min(activeIndex, Math.max(0, slices.length - 1));
  const active = slices[safeIndex];

  if (slices.length === 0 || !active) {
    return <p className="chart-empty">No money-out categories in this statement.</p>;
  }

  const radius = 88;
  const gap = 1.1;
  let running = 0;
  const arcs = slices.map((slice, index) => {
    const pct = Math.max(0, slice.share * 100);
    const arc = Math.max(0.4, pct - gap);
    const offset = running + gap / 2;
    running += pct;
    return { slice, index, arc, offset };
  });

  const summaryLabel = `Money out by category. ${slices
    .slice(0, 4)
    .map((s) => `${s.label}: ${formatPercent(s.share)}`)
    .join(', ')}.`;

  return (
    <div className="wheel">
      <div className="wheel__chart">
        <svg viewBox="0 0 260 260" className="wheel__svg" role="img" aria-label={summaryLabel}>
          <circle cx="130" cy="130" r={radius} fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="34" />
          <g transform="rotate(-90 130 130)" className="wheel__arcs">
            {arcs.map(({ slice, index, arc, offset }) => (
              <circle
                key={slice.key}
                className={`wheel__arc${index === safeIndex ? ' is-active' : ''}`}
                cx="130"
                cy="130"
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={index === safeIndex ? 42 : 34}
                pathLength={100}
                strokeDasharray={`${arc} ${100 - arc}`}
                strokeDashoffset={-offset - gap / 2}
                strokeLinecap="butt"
                style={{ '--arc': arc, '--rest': 100 - arc, '--i': index } as CSSProperties}
                onPointerEnter={() => setActiveIndex(index)}
                onMouseEnter={() => setActiveIndex(index)}
              />
            ))}
          </g>
        </svg>
        <div className="wheel__center" aria-live="polite">
          <span className="wheel__center-label">{active.label}</span>
          <strong className="wheel__center-value">{formatNaira(active.amount)}</strong>
          <span className="wheel__center-share">
            {formatPercent(active.share)} of money out · {active.count} txn{active.count === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      <div className="wheel__side">
        <p className="wheel__total">
          <span>Total money out</span>
          <strong>{formatNaira(totalOut)}</strong>
        </p>
        <div className="wheel__legend" role="group" aria-label="Spending categories. Choose one to inspect." data-no-swipe>
          {slices.map((slice, index) => (
            <button
              key={slice.key}
              type="button"
              className={`wheel__legend-item${index === safeIndex ? ' is-active' : ''}`}
              style={{ '--i': index } as CSSProperties}
              aria-pressed={index === safeIndex}
              onClick={() => setActiveIndex(index)}
              onMouseEnter={() => setActiveIndex(index)}
              onFocus={() => setActiveIndex(index)}
            >
              <span className="wheel__dot" style={{ background: slice.color }} aria-hidden="true" />
              <span className="wheel__legend-name">{slice.label}</span>
              <span className="wheel__legend-share">{formatPercent(slice.share)}</span>
              <span className="wheel__legend-amount">{formatNaira(slice.amount)}</span>
            </button>
          ))}
        </div>
      </div>

      <table className="sr-only">
        <caption>Money out by category</caption>
        <thead>
          <tr>
            <th scope="col">Category</th>
            <th scope="col">Amount</th>
            <th scope="col">Share of money out</th>
            <th scope="col">Transactions</th>
          </tr>
        </thead>
        <tbody>
          {categories.map((c) => (
            <tr key={c.key}>
              <th scope="row">{c.label}</th>
              <td>{formatNaira(c.amount)}</td>
              <td>{formatPercent(c.share)}</td>
              <td>{c.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Calendar heatmap                                                           */
/* -------------------------------------------------------------------------- */

interface HeatCell {
  date: string;
  inRange: boolean;
  count: number;
  level: number;
  isBusiest: boolean;
}

interface HeatmapProps {
  period: StatementPeriod;
  daily: Record<string, DayActivity>;
  busiestDate?: string;
  theme?: 'dark' | 'paper';
  compact?: boolean;
}

function levelForCount(count: number): number {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}

function buildCalendar(period: StatementPeriod, daily: Record<string, DayActivity>, busiestDate?: string): HeatCell[][] {
  const startWeekday = weekdayFromISO(period.from); // 0 Sun .. 6 Sat
  const startOffset = (startWeekday + 6) % 7; // Monday-first
  const start = addDaysISO(period.from, -startOffset);
  const endWeekday = weekdayFromISO(period.to);
  const endOffset = 6 - ((endWeekday + 6) % 7);
  const end = addDaysISO(period.to, endOffset);
  const weeks: HeatCell[][] = [];
  let cursor = start;
  let guard = 0;
  while (dayIndexFromIso(cursor) <= dayIndexFromIso(end) && guard < 400) {
    const week: HeatCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const inRange = cursor >= period.from && cursor <= period.to;
      const count = inRange ? daily[cursor]?.count ?? 0 : 0;
      week.push({
        date: cursor,
        inRange,
        count,
        level: inRange ? levelForCount(count) : 0,
        isBusiest: Boolean(inRange && busiestDate && cursor === busiestDate),
      });
      cursor = addDaysISO(cursor, 1);
    }
    weeks.push(week);
    guard += 1;
  }
  return weeks;
}

export function Heatmap({ period, daily, busiestDate, theme = 'dark', compact = false }: HeatmapProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const weeks = useMemo(() => buildCalendar(period, daily, busiestDate), [period, daily, busiestDate]);
  const totalTx = useMemo(() => Object.values(daily).reduce((sum, d) => sum + d.count, 0), [daily]);

  const monthLabels = useMemo(() => {
    const labels: Array<{ column: number; label: string }> = [];
    let previous = '';
    weeks.forEach((week, index) => {
      const firstInRange = week.find((cell) => cell.inRange);
      if (!firstInRange) return;
      const month = monthKeyFromISO(firstInRange.date);
      if (month !== previous) {
        const { month: monthIndex } = parseMonthKey(month);
        labels.push({ column: index + 1, label: MONTHS_SHORT[monthIndex] });
        previous = month;
      }
    });
    return labels;
  }, [weeks]);

  const monthlyRows = useMemo(() => {
    const rows = new Map<string, { count: number; total: number }>();
    for (const day of Object.values(daily)) {
      const key = monthKeyFromISO(day.date);
      const entry = rows.get(key) ?? { count: 0, total: 0 };
      entry.count += day.count;
      entry.total += day.totalIn + day.totalOut;
      rows.set(key, entry);
    }
    return [...rows.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => {
        const { year, month } = parseMonthKey(key);
        return { key, label: `${MONTHS_SHORT[month]} ${year}`, count: value.count, total: value.total };
      });
  }, [daily]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // Start at the most recent weeks when the heatmap overflows on small screens.
    if (el.scrollWidth > el.clientWidth + 4) el.scrollLeft = el.scrollWidth;
  }, [weeks.length]);

  const style = { '--weeks': weeks.length } as CSSProperties;
  const activeDays = Object.values(daily).filter((d) => d.count > 0).length;
  const description = `Calendar heatmap from ${formatISOShort(period.from)} to ${formatISOShort(period.to)}: ${totalTx} transactions across ${activeDays} active days${busiestDate ? `; busiest day ${formatISOShort(busiestDate)}` : ''}.`;

  return (
    <div className={`heatmap heatmap--${theme}${compact ? ' heatmap--compact' : ''}`}>
      <div className="heatmap__scroll" ref={scrollRef}>
        <div className="heatmap__inner" style={style}>
          <div className="heatmap__months" aria-hidden="true">
            {monthLabels.map((m) => (
              <span key={`${m.label}-${m.column}`} className="heatmap__month-label" style={{ gridColumnStart: m.column }}>
                {m.label}
              </span>
            ))}
          </div>
          <div className="heatmap__days" aria-hidden="true">
            <span style={{ gridRow: 1 }}>Mon</span>
            <span style={{ gridRow: 3 }}>Wed</span>
            <span style={{ gridRow: 5 }}>Fri</span>
          </div>
          <div className="heatmap__grid" role="img" aria-label={description}>
            {weeks.flatMap((week, weekIndex) =>
              week.map((cell) =>
                cell.inRange ? (
                  <span
                    key={cell.date}
                    className={`heatmap__cell level-${cell.level}${cell.isBusiest ? ' is-busiest' : ''}`}
                    style={{ '--w': weekIndex } as CSSProperties}
                    title={`${formatISODayMonth(cell.date)}: ${cell.count} transaction${cell.count === 1 ? '' : 's'}${cell.isBusiest ? ' · busiest day' : ''}`}
                  />
                ) : (
                  <span key={cell.date} className="heatmap__cell is-blank" />
                ),
              ),
            )}
          </div>
        </div>
      </div>
      <div className="heatmap__footer">
        <div className="heatmap__legend" aria-hidden="true">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((level) => (
            <i key={level} className={`heatmap__legend-cell level-${level}`} />
          ))}
          <span>More</span>
          {busiestDate ? (
            <span className="heatmap__legend-peak">
              <i className="heatmap__legend-cell is-busiest" /> Busiest day
            </span>
          ) : null}
        </div>
      </div>
      <table className="sr-only">
        <caption>Transactions by month</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Transactions</th>
            <th scope="col">Value moved</th>
          </tr>
        </thead>
        <tbody>
          {monthlyRows.map((row) => (
            <tr key={row.key}>
              <th scope="row">{row.label}</th>
              <td>{row.count}</td>
              <td>{formatNaira(row.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Trait meters                                                               */
/* -------------------------------------------------------------------------- */

export function TraitMeters({ traits }: { traits: TraitScore[] }) {
  return (
    <ul className="traits" aria-label="Money personality traits">
      {traits.map((trait, index) => (
        <li key={trait.key} className="trait" style={{ '--i': index, '--v': Math.min(1, Math.max(0, trait.value / 100)) } as CSSProperties}>
          <div className="trait__top">
            <span className="trait__label">{trait.label}</span>
            <span className="trait__value">{trait.value}</span>
          </div>
          <div className="trait__track" aria-hidden="true">
            <span className="trait__fill" />
          </div>
          <p className="trait__detail">{trait.detail}</p>
        </li>
      ))}
    </ul>
  );
}
