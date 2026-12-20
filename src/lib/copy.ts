import { formatISODayMonth, daysBetweenISO, formatISOShort } from './dates';
import { formatNaira, formatPercent, safeDivide } from './money';
import type { Analysis, CategoryKey, Statement } from './types';

export function displayName(statement: Statement, hideNames = false): string | null {
  if (hideNames) return null;
  return statement.meta.firstName;
}

export function coverHeadline(statement: Statement, hideNames = false): string {
  const name = displayName(statement, hideNames);
  return name ? `${name}, your money went places.` : 'Your money went places.';
}

export function coverKicker(statement: Statement): string {
  return `${statement.period.shortLabel} · ${statement.period.isFullYear ? 'The full year' : 'The recap'} · Unofficial`;
}

export function coverLead(statement: Statement): string {
  if (statement.period.isFullYear) {
    return 'The year in naira, stripped of the boring parts. You kept the economy moving, and we have the receipts.';
  }
  return `Your ${statement.period.yearLabel} statement, stripped of the boring parts. Every naira has a story, and we have the receipts.`;
}

export function overviewHeadline(analysis: Analysis): string {
  if (analysis.inCount === 0) return 'Money left. The economy felt it.';
  if (analysis.outCount === 0) return 'Money came. And it looked good on you.';
  return 'Money came. Money left. A whole economy happened.';
}

export function overviewCopy(analysis: Analysis): string {
  if (analysis.outCount === 0) {
    return 'Money arrived and stayed put this period. No debits, no drama, just a very polite balance.';
  }
  if (analysis.inCount === 0) {
    return 'Money went out, the bills got paid and the economy kept moving. Next period, we manifest a few more inflows.';
  }
  if (analysis.net >= 0) {
    return 'You closed the period in the green. Money came in, money went out, and there was still something left over. Quietly impressive.';
  }
  return 'Money came in, money went out, and the economy kept moving. Some people save. You kept the economy moving.';
}

export function netCaption(analysis: Analysis): string {
  if (analysis.net > 0) return 'You ended the period in the green.';
  if (analysis.net < 0) return 'More went out than came in this period.';
  return 'Money in and money out finished level.';
}

export function biggestHeadline(direction?: 'in' | 'out'): string {
  return direction === 'in' ? 'One transaction stole the show.' : 'One transaction wore a suit.';
}

export function biggestCopy(analysis: Analysis): string {
  const tx = analysis.biggest;
  if (!tx) return 'No transactions to crown yet.';
  if (tx.direction === 'in') {
    return `${formatNaira(tx.amount)} landed in one go, the largest single number on your statement. A very good day at the office.`;
  }
  const share = safeDivide(tx.amount, analysis.totalOut);
  return `${formatNaira(tx.amount)} left your account in one go, ${formatPercent(share)} of your money out for the whole period. You meant business.`;
}

export function peakMonthName(analysis: Analysis, statement: Statement): string {
  if (!analysis.peakMonth) return '';
  return statement.period.sameYear ? analysis.peakMonth.shortLabel : analysis.peakMonth.label;
}

export function peakHeadline(analysis: Analysis, statement: Statement): string {
  if (!analysis.peakMonth) return 'No spending month yet.';
  const month = peakMonthName(analysis, statement);
  if (statement.period.monthCount === 1) return `${month} took the crown.`;
  const ratio = safeDivide(analysis.peakMonth.outflow, analysis.monthlyAverageOut, 1);
  if (ratio >= 1.18) return `${month} had you moving differently.`;
  if (ratio >= 1.04) return `${month} edged ahead.`;
  return `${month} stayed steady.`;
}

export function peakCopy(analysis: Analysis, statement: Statement): string {
  const peak = analysis.peakMonth;
  if (!peak) return '';
  const month = peakMonthName(analysis, statement);
  if (statement.period.monthCount === 1) {
    return `Your statement covers ${statement.period.label}, and ${formatNaira(peak.outflow)} went out in that month. A short statement and a clear winner.`;
  }
  const ratio = safeDivide(peak.outflow, analysis.monthlyAverageOut, 1);
  const base = `${formatNaira(peak.outflow)} left your account in ${month}, ${formatPercent(analysis.peakMonthShare)} of all your money out.`;
  if (ratio >= 1.08) {
    return `${base} That is ${ratio.toFixed(1)}× your monthly average of ${formatNaira(analysis.monthlyAverageOut)}.`;
  }
  return `${base} That is right around your monthly average of ${formatNaira(analysis.monthlyAverageOut)}. Steady hands.`;
}

export function recipientsHeadline(analysis: Analysis): string {
  if (analysis.recipientsDirection === 'in') return 'Look who kept showing up for you.';
  return 'Your favourite recipient owes you a thank-you card.';
}

export function recipientsCopy(analysis: Analysis): string {
  const top = analysis.recipients[0];
  if (!top) return '';
  const incoming = analysis.recipientsDirection === 'in';
  const role = incoming ? 'sender' : 'recipient';
  const extra =
    analysis.recipients.length === 1
      ? 'Your list is short and focused. We respect it.'
      : `Across ${analysis.recipients.length} names, ${top.name} was the one you saw most.`;
  let quip = 'A familiar name, and a reliable one.';
  if (top.count >= 12) quip = 'At this point, it is a subscription with feelings.';
  else if (top.count >= 6) quip = 'At this point, that is a relationship with a transaction history.';
  return `${top.name} showed up ${top.count} times as your most frequent ${role}. ${quip} ${extra}`;
}

const CATEGORY_HEADLINES: Record<CategoryKey, string> = {
  transfers: 'Your people kept their phones buzzing.',
  food: 'Food ran the plot.',
  shopping: 'Retail therapy, with receipts.',
  bills: 'You kept the lights on.',
  airtime: 'Data did the heavy lifting.',
  transport: 'You were always on the move.',
  fees: 'The small print added up.',
  savings: 'You paid future you first.',
  cash: 'Cash still had a say.',
  betting: 'A little flutter here and there.',
  health: 'Health came first.',
  education: 'You invested in your brain.',
  loans: 'You kept your word.',
  income: 'The money came to you.',
  other: 'Your money had range.',
};

export function categoriesHeadline(analysis: Analysis): string {
  const key = analysis.topCategory?.key;
  return key ? CATEGORY_HEADLINES[key] : 'Follow the money.';
}

export function categoriesCopy(analysis: Analysis): string {
  const top = analysis.topCategory;
  if (!top) return '';
  const second = analysis.categories[1];
  let base = `${top.label} led the way with ${formatNaira(top.amount)}, ${formatPercent(top.share)} of your money out across ${top.count} transaction${top.count === 1 ? '' : 's'}.`;
  if (second) {
    base += ` ${second.label} followed with ${formatPercent(second.share)}.`;
  } else {
    base += ' That was the whole category list. Focused.';
  }
  return base;
}

export function activeDayHeadline(analysis: Analysis): string {
  const day = analysis.activeDay;
  if (!day) return 'A quiet calendar.';
  if (day.count >= 3 || day.tiedCount === 1) {
    return `${day.weekday}, ${formatISODayMonth(day.date)}: you were everywhere.`;
  }
  return `${day.label} kept you busy.`;
}

export function activeDayCopy(analysis: Analysis): string {
  const day = analysis.activeDay;
  if (!day) return '';
  const base = `${day.count} transaction${day.count === 1 ? '' : 's'} landed on ${day.label}, adding up to ${formatNaira(day.totalIn + day.totalOut)} moved in and out.`;
  if (day.tiedCount > 1) {
    return `${base} It shares the top spot with ${day.tiedCount - 1} other day${day.tiedCount - 1 === 1 ? '' : 's'}; the value moved broke the tie.`;
  }
  return base;
}

export function feesHeadline(analysis: Analysis): string {
  const fees = analysis.fees;
  if (fees.total === 0) return 'Not a single naira in fees.';
  if (fees.shareOfOut < 0.002) return 'Barely a scratch.';
  if (fees.shareOfOut < 0.01) return 'A small toll on a busy road.';
  return 'Convenience came with a price tag.';
}

export function feesCopy(analysis: Analysis): string {
  const fees = analysis.fees;
  if (fees.total === 0) {
    return 'No charges, no fees, no fine print on this statement. A clean sheet and a rare sight.';
  }
  return `Charges and fees added up to ${formatNaira(fees.total)} across ${fees.count} fee event${fees.count === 1 ? '' : 's'}. That is ${formatPercent(fees.shareOfOut)} of your money out, or about ${formatNaira(fees.perTransaction)} per transaction on average.`;
}

export function finaleHeadline(statement: Statement, hideNames = false): string {
  const name = displayName(statement, hideNames);
  return name ? `${name}, that’s a wrap.` : 'That’s a wrap.';
}

export function finaleCopy(): string {
  return 'Same account, same you. Now with better receipts. Keep the full summary, share a card, or start over with another statement.';
}

export function activePeriodDaysCopy(statement: Statement): string {
  const span = daysBetweenISO(statement.period.from, statement.period.to);
  return `${span} days in the statement window`;
}

export { formatISOShort };
