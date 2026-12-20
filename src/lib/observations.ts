import { categoryShortLabel } from './categories';
import { formatNaira, formatPercent } from './money';
import type {
  ActiveDayInfo,
  CategoryBreakdown,
  CategoryKey,
  DayActivity,
  FeeAnalysis,
  HabitAnalysis,
  MonthFlow,
  Observation,
  RecipientBreakdown,
  SavingsAnalysis,
  StatementPeriod,
} from './types';

export interface ObservationInputs {
  period: StatementPeriod;
  txCount: number;
  totalIn: number;
  totalOut: number;
  months: MonthFlow[];
  peakMonth: MonthFlow | null;
  bestInMonth: MonthFlow | null;
  topRecipient: RecipientBreakdown | null;
  recipientsDirection: 'in' | 'out';
  topCategory: CategoryBreakdown | null;
  categoryShares: Partial<Record<CategoryKey, number>>;
  categoryCounts: Partial<Record<CategoryKey, number>>;
  activeDay: ActiveDayInfo | null;
  habits: HabitAnalysis;
  fees: FeeAnalysis;
  savings: SavingsAnalysis;
  roundNumber: { count: number; total: number; shareOfOutCount: number };
  smallDebits: { count: number; total: number };
  cashWithdrawal: { count: number; total: number; shareOfOut: number };
  avgOut: number;
  daily: Record<string, DayActivity>;
}

interface Candidate extends Observation {
  priority: number;
}

function formatHour(hour: number): string {
  const suffix = hour >= 12 ? 'p.m.' : 'a.m.';
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${suffix}`;
}

function plural(count: number, singular: string, pluralWord = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralWord}`;
}

const CATEGORY_QUIRK_TITLES: Partial<Record<CategoryKey, string>> = {
  food: 'Food ran the plot',
  shopping: 'Retail therapy, with receipts',
  bills: 'You kept the lights on',
  airtime: 'Data did the heavy lifting',
  transfers: 'Your people kept their phones buzzing',
  transport: 'You were always on the move',
  betting: 'A little flutter now and then',
  savings: 'Future you says thank you',
  cash: 'Cash still had a say',
  loans: 'You kept your word',
  health: 'Health came first',
  education: 'You invested in your brain',
  other: 'A mixed bag, and that’s fine',
  income: 'Money found its way to you',
};

const WEEKDAY_QUIRK_TITLES = [
  'Sunday was quietly busy',
  'Monday had a lot to answer for',
  'Tuesday kept the lights on',
  'Midweek had momentum',
  'Thursday was your power day',
  'Friday started early',
  'Saturday was the main character',
];

export function buildObservations(input: ObservationInputs): Observation[] {
  const candidates: Candidate[] = [];
  const { habits, fees, savings, topRecipient, topCategory, period, months } = input;

  // 1. After-midnight activity
  if (habits.timedCount >= 6) {
    const busiestHour = habits.busiestHour;
    const lateShare = habits.lateNightCount / Math.max(1, habits.timedCount);
    if (busiestHour != null && busiestHour <= 4 && habits.lateNightCount >= 3) {
      candidates.push({
        id: 'after-midnight',
        title: 'The after-midnight economy',
        body: `${habits.lateNightCount} of your ${habits.timedCount} timed transactions happened between midnight and 5 a.m., and ${formatHour(busiestHour)} was your busiest hour. Whatever you were sorting out, you sorted it out.`,
        stat: `${formatPercent(lateShare)} of timed transactions`,
        icon: 'moon',
        tone: 'indigo',
        priority: 96,
      });
    } else if (habits.lateNightCount >= 3 && (lateShare >= 0.05 || habits.nightShare >= 0.25)) {
      candidates.push({
        id: 'late-night',
        title: 'The after-midnight economy',
        body: `${habits.lateNightCount} of your ${habits.timedCount} timed transactions happened between midnight and 5 a.m. You keep late hours and an active wallet.`,
        stat: `${habits.lateNightCount} after-midnight moves`,
        icon: 'moon',
        tone: 'indigo',
        priority: 92,
      });
    }
  }

  // 2. Top recipient loyalty
  if (topRecipient && topRecipient.count >= 6) {
    const incoming = input.recipientsDirection === 'in';
    candidates.push({
      id: 'familiar-name',
      title: incoming ? 'A familiar name' : 'A familiar name on your statement',
      body: incoming
        ? `${topRecipient.name} showed up ${topRecipient.count} times on your statement, making them your most frequent sender. Clearly, they like your account.`
        : `${topRecipient.name} showed up ${topRecipient.count} times on your statement, making them your most frequent recipient. At this point, that is a relationship with a transaction history.`,
      stat: `${plural(topRecipient.count, 'transaction')}`,
      icon: 'heart',
      tone: 'mint',
      priority: 88,
    });
  }

  // 3. Round-number magnet
  if (input.roundNumber.count >= 5 && input.roundNumber.shareOfOutCount >= 0.2) {
    candidates.push({
      id: 'round-number',
      title: 'Round-number romantic',
      body: `${input.roundNumber.count} outgoing payments landed on exact multiples of ₦1,000, adding up to ${formatNaira(input.roundNumber.total)}. Decisive? Very.`,
      stat: `${formatPercent(input.roundNumber.shareOfOutCount)} of payments`,
      icon: 'coins',
      tone: 'gold',
      priority: 84,
    });
  }

  // 4. Payday pulse
  if (period.days >= 28 && input.totalOut > 0 && habits.paydayShare >= 0.42) {
    candidates.push({
      id: 'payday-pulse',
      title: 'Month-end momentum',
      body: `${formatPercent(habits.paydayShare)} of your money out happened in the first three and last seven days of the month. Payday arrives; the account gets to work.`,
      stat: `${formatNaira(habits.paydayOut)} around payday`,
      icon: 'calendar',
      tone: 'coral',
      priority: 80,
    });
  }

  // 5. Weekend rhythm
  if (input.txCount >= 10 && habits.weekendShare >= 0.4) {
    const softWeekend =
      (input.categoryShares.food ?? 0) + (input.categoryShares.shopping ?? 0) > 0.2;
    candidates.push({
      id: 'weekend-rhythm',
      title: softWeekend ? 'Weekends were for the soft life' : 'Weekends were undefeated',
      body: `${habits.weekendCount} of your ${input.txCount} transactions happened on a Saturday or Sunday, and weekends carried ${formatPercent(habits.weekendOutShare)} of your money out.`,
      stat: `${formatPercent(habits.weekendShare)} of transactions`,
      icon: 'sun',
      tone: 'gold',
      priority: 77,
    });
  } else if (input.txCount >= 20 && habits.weekendShare <= 0.12) {
    candidates.push({
      id: 'weekday-operator',
      title: 'Weekday operator',
      body: `${input.txCount - habits.weekendCount} of your ${input.txCount} transactions happened Monday to Friday. Weekends? Quiet. Tasteful.`,
      stat: `${formatPercent(1 - habits.weekendShare)} on weekdays`,
      icon: 'calendar',
      tone: 'mint',
      priority: 68,
    });
  }

  // 6. Small-chops economy
  if (input.smallDebits.count >= 10 && input.totalOut > 0 && input.smallDebits.total / input.totalOut >= 0.025) {
    candidates.push({
      id: 'small-chops',
      title: 'Small chops, big total',
      body: `${input.smallDebits.count} payments of ₦1,000 or less added up to ${formatNaira(input.smallDebits.total)}. Little by little, the account filled a plate.`,
      stat: `${plural(input.smallDebits.count, 'small payment')}`,
      icon: 'utensils',
      tone: 'coral',
      priority: 74,
    });
  }

  // 7. Cashless
  if (input.txCount >= 20 && input.cashWithdrawal.count === 0) {
    candidates.push({
      id: 'cashless',
      title: 'Cash? Hardly knew her',
      body: 'Zero cash withdrawals on your statement. You have fully relocated to your phone, and honestly, the queue at the ATM does not miss you.',
      stat: '0 ATM runs',
      icon: 'card',
      tone: 'mint',
      priority: 72,
    });
  } else if (input.txCount >= 20 && input.cashWithdrawal.count > 0 && input.cashWithdrawal.shareOfOut <= 0.02) {
    candidates.push({
      id: 'team-cashless',
      title: 'Team cashless',
      body: `Cash withdrawals made up just ${formatPercent(input.cashWithdrawal.shareOfOut)} of your money out across ${plural(input.cashWithdrawal.count, 'withdrawal')}. Your phone is basically your wallet now.`,
      stat: `${formatPercent(input.cashWithdrawal.shareOfOut)} of money out`,
      icon: 'card',
      tone: 'mint',
      priority: 70,
    });
  }

  // 8. Category quirk
  if (topCategory && topCategory.share >= 0.3 && input.txCount >= 10) {
    candidates.push({
      id: 'category-quirk',
      title: CATEGORY_QUIRK_TITLES[topCategory.key] ?? `${categoryShortLabel(topCategory.key)} had a moment`,
      body: `${topCategory.label} took ${formatPercent(topCategory.share)} of everything you spent, across ${plural(topCategory.count, 'transaction')}. You have a type, and it has a receipt.`,
      stat: formatNaira(topCategory.amount),
      icon: topCategory.key === 'food' ? 'utensils' : topCategory.key === 'transfers' ? 'heart' : 'bag',
      tone: 'plain',
      priority: 54,
    });
  }

  // 9. Busiest weekday
  if (input.txCount >= 8) {
    const wd = habits.busiestWeekday;
    const hourNote =
      habits.timedCount >= 6 && habits.busiestHour != null
        ? `, and ${formatHour(habits.busiestHour)} was your busiest hour overall`
        : '';
    candidates.push({
      id: 'busiest-weekday',
      title: WEEKDAY_QUIRK_TITLES[wd.weekday],
      body: `${wd.count} transactions (${formatPercent(wd.share)}) landed on ${wd.label}s${hourNote}.`,
      stat: `${wd.count} on ${wd.short}s`,
      icon: 'clock',
      tone: 'indigo',
      priority: 58,
    });
  }

  // 10. Streak / momentum
  if (habits.longestStreak >= 10) {
    candidates.push({
      id: 'streak',
      title: 'No days off',
      body: `You moved money on ${habits.activeDays} days, including a ${habits.longestStreak}-day streak. Somewhere, a consistency coach just took notes.`,
      stat: `${habits.longestStreak}-day streak`,
      icon: 'trend',
      tone: 'mint',
      priority: 56,
    });
  } else if (habits.activeDays >= 5 && habits.avgTxPerActiveDay >= 2) {
    candidates.push({
      id: 'quality-frequency',
      title: 'When you show up, you show up',
      body: `Your money moved on ${habits.activeDays} days, averaging ${habits.avgTxPerActiveDay.toFixed(1)} transactions on each active day.`,
      stat: `${habits.avgTxPerActiveDay.toFixed(1)} per active day`,
      icon: 'trend',
      tone: 'mint',
      priority: 54,
    });
  }

  // 11. Two sides of the ledger
  if (months.length >= 2 && input.peakMonth && input.bestInMonth) {
    const peak = input.peakMonth;
    const best = input.bestInMonth;
    if (best.key !== peak.key) {
      candidates.push({
        id: 'ledger-sides',
        title: 'The other side of the ledger',
        body: `${best.fullLabel} brought in the most money (${formatNaira(best.inflow)}), while ${peak.fullLabel} led the way out (${formatNaira(peak.outflow)}). A full-circle kind of period.`,
        stat: `${best.shortLabel} in · ${peak.shortLabel} out`,
        icon: 'wallet',
        tone: 'plain',
        priority: 52,
      });
    } else {
      candidates.push({
        id: 'full-circle-month',
        title: 'A full-circle month',
        body: `${peak.fullLabel} topped both lists: the most money in (${formatNaira(best.inflow)}) and the most money out (${formatNaira(peak.outflow)}). Busy month.`,
        stat: `${peak.shortLabel} did the most`,
        icon: 'wallet',
        tone: 'plain',
        priority: 52,
      });
    }
  }

  // 12. Savings habit
  if (savings.events > 0 && savings.netSaved > 0) {
    candidates.push({
      id: 'savings-habit',
      title: 'Future you says thank you',
      body: `You kept ${formatNaira(savings.netSaved)} net in OWealth across ${plural(savings.events, 'movement')}. Future you is already spending it wisely.`,
      stat: formatNaira(savings.netSaved),
      icon: 'wallet',
      tone: 'mint',
      priority: 48,
    });
  }

  // 13. Convenience ledger
  if (fees.total > 0) {
    candidates.push({
      id: 'convenience-ledger',
      title: 'The convenience ledger',
      body: `Charges added up to ${formatNaira(fees.total)}, or ${formatPercent(fees.shareOfOut)} of your money out. That works out to ${formatNaira(fees.perTransaction)} for every transaction on your statement.`,
      stat: `${plural(fees.count, 'fee event')}`,
      icon: 'receipt',
      tone: 'gold',
      priority: 34,
    });
  }

  // 14. Always keep a thoughtful fallback for tiny statements.
  if (candidates.length === 0) {
    candidates.push({
      id: 'short-and-sweet',
      title: 'Short but sweet',
      body: `This statement covers ${period.label} with ${plural(input.txCount, 'transaction')}. Every great money story starts with a first line.`,
      stat: period.shortLabel,
      icon: 'spark',
      tone: 'mint',
      priority: 10,
    });
  }

  const sorted = candidates.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  const picked: Observation[] = [];
  const seen = new Set<string>();
  for (const candidate of sorted) {
    if (seen.has(candidate.id)) continue;
    seen.add(candidate.id);
    const { priority: _priority, ...observation } = candidate;
    void _priority;
    picked.push(observation);
    if (picked.length >= 6) break;
  }
  return picked;
}
