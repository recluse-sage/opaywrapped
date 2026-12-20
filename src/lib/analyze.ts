import { CATEGORY_META, CATEGORY_ORDER, categoryLabel } from './categories';
import {
  MONTHS_LONG,
  MONTHS_SHORT,
  WEEKDAYS_LONG,
  WEEKDAYS_SHORT,
  dayIndexFromIso,
  formatISOShort,
  formatISOWeekday,
  monthKeyFromISO,
  parseMonthKey,
  timeToHour,
  weekdayFromISO,
} from './dates';
import { clamp, median, roundMoney, safeDivide, sumMoney } from './money';
import { buildObservations } from './observations';
import { buildPersona, type PersonaInputs } from './persona';
import type {
  ActiveDayInfo,
  Analysis,
  CategoryBreakdown,
  CategoryKey,
  DayActivity,
  Direction,
  FeeAnalysis,
  FeeTypeBreakdown,
  HabitAnalysis,
  HourStat,
  MonthFlow,
  RecipientBreakdown,
  SavingsAnalysis,
  Statement,
  StoryChapter,
  Transaction,
  WeekdayStat,
} from './types';

function isSpendRecipientCandidate(tx: Transaction): boolean {
  return !tx.isInternalTransfer && tx.category !== 'fees' && tx.category !== 'savings' && tx.category !== 'cash';
}

function isIncomingRecipientCandidate(tx: Transaction): boolean {
  return !tx.isInternalTransfer && tx.category !== 'savings' && tx.category !== 'fees';
}

export function buildRecipients(
  transactions: Transaction[],
  direction: Direction,
  denominator: number,
  excludeName?: string | null,
): RecipientBreakdown[] {
  const list = transactions.filter(
    (tx) => tx.direction === direction && (direction === 'out' ? isSpendRecipientCandidate(tx) : isIncomingRecipientCandidate(tx)),
  );
  const excluded = (excludeName ?? '').trim().toLowerCase();
  const groups = new Map<
    string,
    { name: string; count: number; amounts: number[]; categories: Map<CategoryKey, number>; kinds: Set<string> }
  >();
  for (const tx of list) {
    const name = (tx.counterparty || 'Unnamed').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (excluded && key === excluded) continue;
    let group = groups.get(key);
    if (!group) {
      group = { name, count: 0, amounts: [], categories: new Map(), kinds: new Set() };
      groups.set(key, group);
    }
    group.count += 1;
    group.amounts.push(tx.amount);
    group.categories.set(tx.category, (group.categories.get(tx.category) ?? 0) + tx.amount);
    group.kinds.add(tx.counterpartyKind);
  }
  const result: RecipientBreakdown[] = [];
  for (const group of groups.values()) {
    const total = sumMoney(group.amounts);
    let category: CategoryKey = 'other';
    let maxAmount = -1;
    for (const [key, amount] of group.categories) {
      if (amount > maxAmount) {
        maxAmount = amount;
        category = key;
      }
    }
    const kind: RecipientBreakdown['kind'] =
      category === 'transfers' || group.kinds.has('person') ? 'person' : 'merchant';
    result.push({
      name: group.name,
      count: group.count,
      total,
      shareOfOut: safeDivide(total, denominator),
      category,
      categoryLabel: categoryLabel(category),
      kind,
      direction,
    });
  }
  result.sort((a, b) => b.count - a.count || b.total - a.total || a.name.localeCompare(b.name));
  return result.slice(0, 50);
}

function buildMonths(statement: Statement): MonthFlow[] {
  const buckets = new Map<string, { inflow: number[]; outflow: number[]; count: number }>();
  for (const key of statement.period.monthKeys) {
    buckets.set(key, { inflow: [], outflow: [], count: 0 });
  }
  for (const tx of statement.external) {
    const key = monthKeyFromISO(tx.date);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { inflow: [], outflow: [], count: 0 };
      buckets.set(key, bucket);
    }
    if (tx.direction === 'in') bucket.inflow.push(tx.amount);
    else bucket.outflow.push(tx.amount);
    bucket.count += 1;
  }
  const months: MonthFlow[] = [];
  for (const key of statement.period.monthKeys) {
    const bucket = buckets.get(key);
    if (!bucket) continue;
    const { year, month } = parseMonthKey(key);
    const inflow = sumMoney(bucket.inflow);
    const outflow = sumMoney(bucket.outflow);
    months.push({
      key,
      year,
      month,
      label: `${MONTHS_SHORT[month]} ${year}`,
      shortLabel: MONTHS_SHORT[month],
      fullLabel: `${MONTHS_LONG[month]} ${year}`,
      inflow,
      outflow,
      net: roundMoney(inflow - outflow),
      count: bucket.count,
    });
  }
  return months;
}

function buildCategoryBreakdown(transactions: Transaction[], totalOut: number): CategoryBreakdown[] {
  const map = new Map<CategoryKey, { amounts: number[]; count: number }>();
  for (const tx of transactions) {
    if (tx.direction !== 'out') continue;
    let entry = map.get(tx.category);
    if (!entry) {
      entry = { amounts: [], count: 0 };
      map.set(tx.category, entry);
    }
    entry.amounts.push(tx.amount);
    entry.count += 1;
  }
  const result: CategoryBreakdown[] = [];
  for (const [key, entry] of map) {
    const amount = sumMoney(entry.amounts);
    if (amount <= 0) continue;
    result.push({
      key,
      label: categoryLabel(key),
      amount,
      count: entry.count,
      share: safeDivide(amount, totalOut),
      color: CATEGORY_META[key]?.color ?? '#B7B2A6',
    });
  }
  result.sort((a, b) => b.amount - a.amount || b.count - a.count || a.label.localeCompare(b.label));
  return result;
}

function analyzeFees(transactions: Transaction[], totalOut: number, totalTransactions: number): FeeAnalysis {
  const feeTx = transactions.filter((tx) => tx.direction === 'out' && tx.category === 'fees');
  const total = sumMoney(feeTx.map((tx) => tx.amount));
  const count = feeTx.length;
  let largest: FeeAnalysis['largest'] = null;
  for (const tx of feeTx) {
    if (!largest || tx.amount > largest.amount) {
      largest = { amount: tx.amount, description: tx.description, date: tx.date };
    }
  }
  const typeMap = new Map<string, { amounts: number[]; count: number }>();
  for (const tx of feeTx) {
    const label = tx.counterparty || 'Other charges';
    let entry = typeMap.get(label);
    if (!entry) {
      entry = { amounts: [], count: 0 };
      typeMap.set(label, entry);
    }
    entry.amounts.push(tx.amount);
    entry.count += 1;
  }
  const types: FeeTypeBreakdown[] = [...typeMap.entries()]
    .map(([label, entry]) => ({ label, amount: sumMoney(entry.amounts), count: entry.count }))
    .sort((a, b) => b.amount - a.amount || b.count - a.count || a.label.localeCompare(b.label));
  return {
    total,
    count,
    shareOfOut: safeDivide(total, totalOut),
    avgPerFee: safeDivide(total, count),
    perTransaction: safeDivide(total, totalTransactions),
    largest,
    types,
  };
}

function analyzeHabits(statement: Statement): { habits: HabitAnalysis; activeDay: ActiveDayInfo | null } {
  const txns = statement.external;
  const totalOut = sumMoney(txns.filter((tx) => tx.direction === 'out').map((tx) => tx.amount));
  const daily: Record<string, DayActivity> = {};
  for (const tx of txns) {
    let day = daily[tx.date];
    if (!day) {
      day = { date: tx.date, count: 0, totalIn: 0, totalOut: 0, total: 0 };
      daily[tx.date] = day;
    }
    day.count += 1;
    if (tx.direction === 'in') day.totalIn = roundMoney(day.totalIn + tx.amount);
    else day.totalOut = roundMoney(day.totalOut + tx.amount);
    day.total = roundMoney(day.totalIn + day.totalOut);
  }
  const dayEntries = Object.values(daily).sort((a, b) => a.date.localeCompare(b.date));
  const activeDays = dayEntries.length;
  const daysInPeriod = statement.period.days;

  // Longest consecutive active-day streak.
  const indices = dayEntries.map((d) => dayIndexFromIso(d.date));
  let longestStreak = activeDays > 0 ? 1 : 0;
  let current = activeDays > 0 ? 1 : 0;
  for (let i = 1; i < indices.length; i += 1) {
    if (indices[i] === indices[i - 1] + 1) current += 1;
    else current = 1;
    if (current > longestStreak) longestStreak = current;
  }

  // Weekday distribution
  const weekdayBuckets = WEEKDAYS_LONG.map((label, index) => ({
    weekday: index,
    label,
    short: WEEKDAYS_SHORT[index],
    count: 0,
    amounts: [] as number[],
  }));
  for (const tx of txns) {
    const bucket = weekdayBuckets[weekdayFromISO(tx.date)];
    bucket.count += 1;
    bucket.amounts.push(tx.amount);
  }
  const weekdays: WeekdayStat[] = weekdayBuckets.map((b) => {
    const { amounts, ...rest } = b;
    return { ...rest, total: sumMoney(amounts), share: safeDivide(b.count, txns.length) };
  });
  const busiestWeekday = [...weekdays].sort((a, b) => b.count - a.count || b.total - a.total || a.weekday - b.weekday)[0];

  // Hours (only rows with time)
  const hourCounts = new Array<number>(24).fill(0);
  let timedCount = 0;
  let nightCount = 0;
  let lateNightCount = 0;
  for (const tx of txns) {
    if (!tx.hasTime) continue;
    const hour = timeToHour(tx.time);
    if (hour == null) continue;
    timedCount += 1;
    hourCounts[hour] += 1;
    if (hour >= 22 || hour <= 4) nightCount += 1;
    if (hour <= 4) lateNightCount += 1;
  }
  const hours: HourStat[] = hourCounts.map((count, hour) => ({ hour, count }));
  let busiestHour: number | null = null;
  if (timedCount > 0) {
    let max = 0;
    for (const h of hours) {
      if (h.count > max) {
        max = h.count;
        busiestHour = h.hour;
      }
    }
  }

  // Weekend + payday patterns
  let weekendCount = 0;
  let weekendOut = 0;
  let paydayOut = 0;
  let activeOutCount = 0;
  for (const tx of txns) {
    const wd = weekdayFromISO(tx.date);
    if (wd === 0 || wd === 6) {
      weekendCount += 1;
      if (tx.direction === 'out') weekendOut += tx.amount;
    }
    if (tx.direction === 'out') {
      const dom = Number(tx.date.slice(8, 10));
      if (dom <= 3 || dom >= 25) paydayOut += tx.amount;
      if (tx.category !== 'fees') activeOutCount += 1;
    }
  }

  // Most active day: most transactions, tie-break by value moved, then earliest date.
  let activeDay: ActiveDayInfo | null = null;
  if (dayEntries.length > 0) {
    const maxCount = Math.max(...dayEntries.map((d) => d.count));
    const tied = dayEntries.filter((d) => d.count === maxCount);
    const winner = [...tied].sort((a, b) => b.total - a.total || a.date.localeCompare(b.date))[0];
    activeDay = {
      ...winner,
      weekday: formatISOWeekday(winner.date),
      weekdayShort: formatISOWeekday(winner.date, true),
      label: formatISOShort(winner.date),
      tiedCount: tied.length,
    };
  }

  const habits: HabitAnalysis = {
    activeDays,
    daysInPeriod,
    activeDayShare: safeDivide(activeDays, daysInPeriod),
    avgTxPerActiveDay: safeDivide(txns.length, activeDays),
    longestStreak,
    busiestWeekday: busiestWeekday ?? weekdays[1],
    busiestHour,
    timedCount,
    nightCount,
    nightShare: safeDivide(nightCount, timedCount),
    lateNightCount,
    weekendCount,
    weekendShare: safeDivide(weekendCount, txns.length),
    weekendOutShare: safeDivide(weekendOut, totalOut),
    paydayOut: roundMoney(paydayOut),
    paydayShare: safeDivide(paydayOut, totalOut),
    daily,
    weekdays,
    hours,
  };
  void activeOutCount;
  return { habits, activeDay };
}

function analyzeSavings(statement: Statement): SavingsAnalysis {
  const internal = statement.transactions.filter((tx) => tx.isInternalTransfer && !tx.balanceNeutral);
  const savingsRows = internal.filter((tx) => tx.sectionKind === 'savings');
  const creds: number[] = [];
  const debts: number[] = [];
  for (const tx of savingsRows) {
    if (tx.direction === 'in') creds.push(tx.amount);
    else debts.push(tx.amount);
  }
  const autoSaved = sumMoney(creds);
  const withdrawn = sumMoney(debts);
  const netSaved = roundMoney(autoSaved - withdrawn);
  const events = new Set(internal.map((tx) => tx.internalPairId).filter(Boolean)).size;
  const interestEarned = sumMoney(
    statement.external
      .filter((tx) => tx.direction === 'in' && tx.category === 'income' && /interest/i.test(tx.description))
      .map((tx) => tx.amount),
  );
  const totalIn = sumMoney(statement.external.filter((tx) => tx.direction === 'in').map((tx) => tx.amount));
  return {
    netSaved,
    autoSaved,
    withdrawn,
    events,
    interestEarned,
    rate: netSaved > 0 ? safeDivide(netSaved, totalIn) : 0,
  };
}

export function analyzeStatement(statement: Statement): Analysis {
  const ext = statement.external;
  const ins = ext.filter((tx) => tx.direction === 'in');
  const outs = ext.filter((tx) => tx.direction === 'out');
  const totalIn = sumMoney(ins.map((tx) => tx.amount));
  const totalOut = sumMoney(outs.map((tx) => tx.amount));
  const net = roundMoney(totalIn - totalOut);
  const txCount = ext.length;
  const inCount = ins.length;
  const outCount = outs.length;
  const avgIn = safeDivide(totalIn, inCount);
  const avgOut = safeDivide(totalOut, outCount);

  const byAmountDesc = [...ext].sort((a, b) => b.amount - a.amount || a.sortKey - b.sortKey);
  const biggest = byAmountDesc[0] ?? null;
  const biggestIn = [...ins].sort((a, b) => b.amount - a.amount || a.sortKey - b.sortKey)[0] ?? null;
  const biggestOut = [...outs].sort((a, b) => b.amount - a.amount || a.sortKey - b.sortKey)[0] ?? null;

  const months = buildMonths(statement);
  const monthsWithOut = months.filter((m) => m.outflow > 0);
  const peakMonth =
    monthsWithOut.length > 0
      ? [...monthsWithOut].sort((a, b) => b.outflow - a.outflow || a.key.localeCompare(b.key))[0]
      : null;
  const monthsWithIn = months.filter((m) => m.inflow > 0);
  const bestInMonth =
    monthsWithIn.length > 0
      ? [...monthsWithIn].sort((a, b) => b.inflow - a.inflow || a.key.localeCompare(b.key))[0]
      : null;
  const monthlyAverageOut = months.length > 0 ? totalOut / months.length : 0;
  const monthlyAverageIn = months.length > 0 ? totalIn / months.length : 0;

  const categories = buildCategoryBreakdown(ext, totalOut);
  const topCategory = categories[0] ?? null;
  const categoryShares: Partial<Record<CategoryKey, number>> = {};
  const categoryCounts: Partial<Record<CategoryKey, number>> = {};
  for (const category of categories) {
    categoryShares[category.key] = category.share;
    categoryCounts[category.key] = category.count;
  }
  // Ensure keys for personas.
  for (const key of CATEGORY_ORDER) {
    if (categoryShares[key] == null) categoryShares[key] = 0;
    if (categoryCounts[key] == null) categoryCounts[key] = 0;
  }

  const outgoingRecipients = buildRecipients(ext, 'out', totalOut, statement.meta.accountName);
  const incomingRecipients = buildRecipients(ext, 'in', totalIn, statement.meta.accountName);
  const recipientsDirection: Direction = outgoingRecipients.length > 0 ? 'out' : 'in';
  const recipients = recipientsDirection === 'out' ? outgoingRecipients : incomingRecipients;
  const topRecipient = recipients[0] ?? null;
  const topPerson = recipients.find((r) => r.kind === 'person') ?? null;

  const fees = analyzeFees(ext, totalOut, txCount);
  const { habits, activeDay } = analyzeHabits(statement);
  const savings = analyzeSavings(statement);

  const sortedOutAmounts = outs.map((tx) => tx.amount).sort((a, b) => b - a);
  const top5OutShare = safeDivide(sumMoney(sortedOutAmounts.slice(0, 5)), totalOut);
  const medianOut = median(outs.map((tx) => tx.amount));

  const nonFeeOuts = outs.filter((tx) => tx.category !== 'fees');
  const roundTx = nonFeeOuts.filter((tx) => tx.amount >= 500 && Math.round(tx.amount * 100) % 100000 === 0);
  const roundNumber = {
    count: roundTx.length,
    total: sumMoney(roundTx.map((tx) => tx.amount)),
    shareOfOutCount: safeDivide(roundTx.length, nonFeeOuts.length),
  };
  const smallTx = nonFeeOuts.filter((tx) => tx.amount <= 1000);
  const smallDebits = { count: smallTx.length, total: sumMoney(smallTx.map((tx) => tx.amount)) };
  const cashTx = outs.filter((tx) => tx.category === 'cash');
  const cashWithdrawal = {
    count: cashTx.length,
    total: sumMoney(cashTx.map((tx) => tx.amount)),
    shareOfOut: safeDivide(sumMoney(cashTx.map((tx) => tx.amount)), totalOut),
  };

  const personaInputs: PersonaInputs = {
    txCount,
    outCount,
    totalIn,
    totalOut,
    categoryShares,
    categoryCounts,
    savings,
    topRecipient,
    topCategory,
    nightShare: habits.nightShare,
    lateNightCount: habits.lateNightCount,
    nightCount: habits.nightCount,
    timedCount: habits.timedCount,
    top5OutShare,
    activeDayShare: habits.activeDayShare,
    activeDays: habits.activeDays,
    daysInPeriod: habits.daysInPeriod,
    avgTxPerActiveDay: habits.avgTxPerActiveDay,
    busiestHour: habits.busiestHour,
    avgOut,
    totalSavingsOutCount: categoryCounts.savings ?? 0,
  };
  const persona = buildPersona(personaInputs);

  const observations = buildObservations({
    period: statement.period,
    txCount,
    totalIn,
    totalOut,
    months,
    peakMonth,
    bestInMonth,
    topRecipient,
    recipientsDirection,
    topCategory,
    categoryShares,
    categoryCounts,
    activeDay,
    habits,
    fees,
    savings,
    roundNumber,
    smallDebits,
    cashWithdrawal,
    avgOut,
    daily: habits.daily,
  });

  return {
    totalIn,
    totalOut,
    net,
    txCount,
    inCount,
    outCount,
    avgIn,
    avgOut,
    biggest,
    biggestIn,
    biggestOut,
    months,
    peakMonth,
    peakMonthShare: safeDivide(peakMonth?.outflow ?? 0, totalOut),
    bestInMonth,
    monthlyAverageOut,
    monthlyAverageIn,
    categories,
    topCategory,
    categoryShares,
    categoryCounts,
    recipients,
    recipientsDirection,
    topPerson,
    fees,
    activeDay,
    habits,
    top5OutShare,
    medianOut,
    savings,
    roundNumber,
    smallDebits,
    cashWithdrawal,
    persona,
    observations,
  };
}

export function buildChapters(analysis: Analysis): StoryChapter[] {
  const list: Array<{ id: StoryChapter['id']; title: string }> = [
    { id: 'cover', title: 'Cover' },
    { id: 'overview', title: 'The big picture' },
    { id: 'biggest', title: 'Main character' },
  ];
  if (analysis.peakMonth) list.push({ id: 'month', title: 'Peak month' });
  if (analysis.recipients.length > 0) {
    list.push({ id: 'recipients', title: analysis.recipientsDirection === 'out' ? 'Your VIPs' : 'Your senders' });
  }
  if (analysis.categories.length > 0) list.push({ id: 'categories', title: 'Where it went' });
  if (analysis.activeDay) list.push({ id: 'active-day', title: 'Busiest day' });
  list.push({ id: 'fees', title: 'Fees, honestly' });
  list.push({ id: 'personality', title: 'Money personality' });
  if (analysis.observations.length > 0) list.push({ id: 'observations', title: 'Things we noticed' });
  list.push({ id: 'finale', title: 'That’s a wrap' });
  return list.map((item, index) => ({ ...item, number: index + 1 }));
}

export function weekdayHourLabel(hour: number | null): string {
  if (hour == null) return '—';
  const suffix = hour >= 12 ? 'p.m.' : 'a.m.';
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${suffix}`;
}

export function clampPercent(value: number): number {
  return clamp(value, 0, 100);
}
