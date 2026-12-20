import { categoryLabel, categoryShortLabel } from './categories';
import { formatISODayMonth } from './dates';
import { clamp, formatNaira, formatPercent } from './money';
import type {
  CategoryBreakdown,
  CategoryKey,
  PersonaId,
  PersonaReason,
  PersonaResult,
  RecipientBreakdown,
  SavingsAnalysis,
  TraitScore,
} from './types';

export interface PersonaInputs {
  txCount: number;
  outCount: number;
  totalIn: number;
  totalOut: number;
  categoryShares: Partial<Record<CategoryKey, number>>;
  categoryCounts: Partial<Record<CategoryKey, number>>;
  savings: SavingsAnalysis;
  topRecipient: RecipientBreakdown | null;
  topCategory: CategoryBreakdown | null;
  nightShare: number;
  lateNightCount: number;
  nightCount: number;
  timedCount: number;
  top5OutShare: number;
  activeDayShare: number;
  activeDays: number;
  daysInPeriod: number;
  avgTxPerActiveDay: number;
  busiestHour: number | null;
  avgOut: number;
  totalSavingsOutCount: number;
}

export interface PersonaCandidate {
  id: PersonaId;
  strength: number;
  eligible: boolean;
}

export interface PersonaEvaluation {
  candidates: PersonaCandidate[];
  chosen: PersonaId;
}

const PERSONA_PRIORITY: PersonaId[] = [
  'community-bank',
  'quiet-saver',
  'soft-life',
  'bill-whisperer',
  'night-owl',
  'big-ticket',
  'busy-bee',
  'all-rounder',
];

function formatHour(hour: number | null): string {
  if (hour == null) return '';
  const suffix = hour >= 12 ? 'p.m.' : 'a.m.';
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${suffix}`;
}

export function evaluatePersonaCandidates(input: PersonaInputs): PersonaEvaluation {
  const peopleShare = input.categoryShares.transfers ?? 0;
  const peopleCount = input.categoryCounts.transfers ?? 0;
  const softShare = (input.categoryShares.food ?? 0) + (input.categoryShares.shopping ?? 0);
  const softCount = (input.categoryCounts.food ?? 0) + (input.categoryCounts.shopping ?? 0);
  const billsShare = (input.categoryShares.bills ?? 0) + (input.categoryShares.airtime ?? 0);
  const billsCount = (input.categoryCounts.bills ?? 0) + (input.categoryCounts.airtime ?? 0);
  const savingsEvents = Math.max(input.savings.events, input.totalSavingsOutCount);
  const savedRate =
    input.savings.events > 0 && input.savings.netSaved > 0
      ? input.savings.rate
      : input.categoryShares.savings ?? 0;

  const candidates: PersonaCandidate[] = [
    {
      id: 'community-bank',
      strength: peopleShare / 0.3,
      eligible: peopleCount >= 5 && peopleShare >= 0.3,
    },
    {
      id: 'quiet-saver',
      strength: savedRate / 0.12,
      eligible: savingsEvents >= 2 && savedRate >= 0.12,
    },
    {
      id: 'soft-life',
      strength: softShare / 0.34,
      eligible: softCount >= 6 && softShare >= 0.34,
    },
    {
      id: 'bill-whisperer',
      strength: billsShare / 0.35,
      eligible: billsCount >= 5 && billsShare >= 0.35,
    },
    {
      id: 'night-owl',
      strength: input.nightShare / 0.38,
      eligible: input.timedCount >= 6 && input.nightShare >= 0.38,
    },
    {
      id: 'big-ticket',
      strength: (input.top5OutShare / 0.55) * 0.98,
      eligible: input.outCount >= 5 && input.top5OutShare >= 0.55,
    },
    {
      id: 'busy-bee',
      strength: input.activeDayShare / 0.78,
      eligible: input.txCount >= 50 && input.activeDayShare >= 0.78,
    },
  ];

  const eligible = candidates.filter((c) => c.eligible && c.strength >= 1);
  let chosen: PersonaId = 'all-rounder';
  if (eligible.length > 0) {
    const sorted = [...eligible].sort((a, b) => {
      if (b.strength !== a.strength) return b.strength - a.strength;
      return PERSONA_PRIORITY.indexOf(a.id) - PERSONA_PRIORITY.indexOf(b.id);
    });
    chosen = sorted[0].id;
  }
  return { candidates, chosen };
}

function traitValue(key: string, input: PersonaInputs): TraitScore {
  const peopleShare = input.categoryShares.transfers ?? 0;
  const softShare = (input.categoryShares.food ?? 0) + (input.categoryShares.shopping ?? 0);
  const billsShare = (input.categoryShares.bills ?? 0) + (input.categoryShares.airtime ?? 0);
  const savedRate =
    input.savings.events > 0 && input.savings.netSaved > 0
      ? Math.max(0, input.savings.rate)
      : input.categoryShares.savings ?? 0;

  switch (key) {
    case 'generosity':
      return {
        key,
        label: 'Generosity',
        value: Math.round(clamp(peopleShare, 0, 1) * 100),
        detail: `${formatPercent(peopleShare)} of money out went to people`,
      };
    case 'soft-life':
      return {
        key,
        label: 'Soft life',
        value: Math.round(clamp(softShare, 0, 1) * 100),
        detail: `${formatPercent(softShare)} went to food and shopping`,
      };
    case 'momentum':
      return {
        key,
        label: 'Momentum',
        value: Math.round(clamp(input.activeDayShare, 0, 1) * 100),
        detail: `Money moved on ${formatPercent(input.activeDayShare)} of days`,
      };
    case 'saving-grace':
      return {
        key,
        label: 'Saving grace',
        value: Math.round(clamp(savedRate, 0, 1) * 100),
        detail:
          input.savings.events > 0
            ? `${formatPercent(Math.max(0, input.savings.rate))} of money in stayed in savings`
            : `${formatPercent(savedRate)} of money out went to savings`,
      };
    case 'bill-duty':
      return {
        key,
        label: 'Keeper of lights',
        value: Math.round(clamp(billsShare, 0, 1) * 100),
        detail: `${formatPercent(billsShare)} went to bills, rent and airtime`,
      };
    case 'night-owl':
      return {
        key,
        label: 'Night owl',
        value: Math.round(clamp(input.nightShare, 0, 1) * 100),
        detail: input.timedCount > 0 ? `${formatPercent(input.nightShare)} of timed transactions happened 10 p.m.–5 a.m.` : 'Time data not included in this export',
      };
    case 'big-ticket':
      return {
        key,
        label: 'Big-ticket energy',
        value: Math.round(clamp(input.top5OutShare, 0, 1) * 100),
        detail: `Top five payments made up ${formatPercent(input.top5OutShare)} of money out`,
      };
    default:
      return { key, label: key, value: 0, detail: '' };
  }
}

const TRAIT_KEYS: Record<PersonaId, string[]> = {
  'community-bank': ['generosity', 'soft-life', 'momentum'],
  'quiet-saver': ['saving-grace', 'momentum', 'bill-duty'],
  'soft-life': ['soft-life', 'generosity', 'momentum'],
  'bill-whisperer': ['bill-duty', 'momentum', 'saving-grace'],
  'night-owl': ['night-owl', 'soft-life', 'momentum'],
  'big-ticket': ['big-ticket', 'momentum', 'generosity'],
  'busy-bee': ['momentum', 'generosity', 'bill-duty'],
  'all-rounder': ['momentum', 'generosity', 'bill-duty'],
};

interface PersonaCopy {
  name: string;
  tagline: string;
  description: string;
  accent: PersonaResult['accent'];
}

const COPY: Record<PersonaId, PersonaCopy> = {
  'community-bank': {
    name: 'The Community Bank',
    tagline: 'Your account is basically a group project.',
    description:
      'Friends, family and a few people who definitely said “I’ll send it back on Friday” all know they can count on you. You don’t just move money; you keep people moving. If generosity had a sort code, it would look a lot like your statement.',
    accent: 'mint',
  },
  'quiet-saver': {
    name: 'The Quiet Saver',
    tagline: 'Plan A, plan B, and a small balance earning interest.',
    description:
      'While everyone else was checking out, you were quietly auto-saving and letting OWealth do its thing. You move like someone with a plan and a backup plan. Boring? Not even close. Peaceful.',
    accent: 'sky',
  },
  'soft-life': {
    name: 'The Soft Life Financier',
    tagline: 'A hard week deserves a soft landing.',
    description:
      'Good food, nice things, a life that looks good on you. Your statement is full of small, deliberate joys, and your money doesn’t just sit there: it lives. You work hard and you spend like someone who notices the good parts.',
    accent: 'gold',
  },
  'bill-whisperer': {
    name: 'The Bill Whisperer',
    tagline: 'Lights on. Data full. Rent paid. Repeat.',
    description:
      'You keep the lights on, literally. Rent, power, data and the family group chat’s Netflix all arrive on time, and somehow you make it look easy. Your statement reads like a utility company’s love letter to you. Reliable is a personality.',
    accent: 'lilac',
  },
  'night-owl': {
    name: 'The After-Hours Financier',
    tagline: 'The best decisions happen after 10 p.m.',
    description:
      'Your wallet comes alive when the rest of the city is winding down. Transfers, plans and “just one more” moments all seem to find you after dark. You run on good instinct and a surprisingly active night-time balance.',
    accent: 'lilac',
  },
  'big-ticket': {
    name: 'The Big Ticket',
    tagline: 'When you spend, you don’t do small.',
    description:
      'A few heavyweight transactions did most of the talking this period, and the rest of your statement just came along for the ride. You’re decisive with your money and never in the mood for loose change. Bold looks good on you.',
    accent: 'coral',
  },
  'busy-bee': {
    name: 'The Busy Bee',
    tagline: 'Always moving. Somehow still keeping track.',
    description:
      'You and your money are always on the move. Transfers, top-ups and quick payments: your account rarely gets a quiet moment, and you still know where almost everything went. Busy looks good on you.',
    accent: 'mint',
  },
  'all-rounder': {
    name: 'The Balanced Ledger',
    tagline: 'A bit of everything, done your way.',
    description:
      'You send money, pay your bills, enjoy yourself and still keep an eye on what’s left. No extremes, no drama, just a statement that reads like a well-kept life. Balance is underrated; you make it look intentional.',
    accent: 'mint',
  },
};

export function buildPersona(input: PersonaInputs): PersonaResult {
  const evaluation = evaluatePersonaCandidates(input);
  const id = evaluation.chosen;
  const copy = COPY[id];
  const traits = TRAIT_KEYS[id].map((key) => traitValue(key, input));
  const reasons: PersonaReason[] = [];

  const peopleShare = input.categoryShares.transfers ?? 0;
  const peopleCount = input.categoryCounts.transfers ?? 0;
  const softShare = (input.categoryShares.food ?? 0) + (input.categoryShares.shopping ?? 0);
  const softCount = (input.categoryCounts.food ?? 0) + (input.categoryCounts.shopping ?? 0);
  const billsShare = (input.categoryShares.bills ?? 0) + (input.categoryShares.airtime ?? 0);
  const billsCount = (input.categoryCounts.bills ?? 0) + (input.categoryCounts.airtime ?? 0);
  const savingsEvents = Math.max(input.savings.events, input.totalSavingsOutCount);

  switch (id) {
    case 'community-bank':
      reasons.push({
        label: 'The evidence',
        text: `${formatPercent(peopleShare)} of your money out went to people across ${peopleCount} transfer${peopleCount === 1 ? '' : 's'}.`,
      });
      if (input.topRecipient) {
        reasons.push({
          label: 'Frequent flyer',
          text: `${input.topRecipient.name} appeared ${input.topRecipient.count} times, more than anyone else.`,
        });
      }
      break;
    case 'quiet-saver':
      if (input.savings.events > 0) {
        reasons.push({
          label: 'The evidence',
          text: `You moved ${formatNaira(Math.max(0, input.savings.netSaved))} into savings across ${savingsEvents} movement${savingsEvents === 1 ? '' : 's'}.`,
        });
        reasons.push({
          label: 'The ratio',
          text: `That is ${formatPercent(Math.max(0, input.savings.rate))} of everything that came in.`,
        });
      } else {
        reasons.push({
          label: 'The evidence',
          text: `Savings took ${formatPercent(input.categoryShares.savings ?? 0)} of your money out across ${input.totalSavingsOutCount} transfer${input.totalSavingsOutCount === 1 ? '' : 's'}.`,
        });
      }
      break;
    case 'soft-life':
      reasons.push({
        label: 'The evidence',
        text: `Food and shopping took ${formatPercent(softShare)} of your money out across ${softCount} transactions.`,
      });
      if (input.topCategory) {
        reasons.push({
          label: 'Top of the menu',
          text: `${input.topCategory.label} led the way with ${formatNaira(input.topCategory.amount)}.`,
        });
      }
      break;
    case 'bill-whisperer':
      reasons.push({
        label: 'The evidence',
        text: `${formatPercent(billsShare)} of your money out kept the lights on, the data flowing and the rent paid, across ${billsCount} payments.`,
      });
      if (input.topCategory) {
        reasons.push({
          label: 'Biggest line item',
          text: `${input.topCategory.label} was your largest category at ${formatNaira(input.topCategory.amount)}.`,
        });
      }
      break;
    case 'night-owl':
      reasons.push({
        label: 'The evidence',
        text: `${formatPercent(input.nightShare)} of your timed transactions happened between 10 p.m. and 5 a.m. (${input.nightCount} of ${input.timedCount}).`,
      });
      if (input.busiestHour != null) {
        reasons.push({
          label: 'Peak hour',
          text: `${formatHour(input.busiestHour)} was when your account was busiest.`,
        });
      }
      break;
    case 'big-ticket':
      reasons.push({
        label: 'The evidence',
        text: `Your five largest payments made up ${formatPercent(input.top5OutShare)} of everything you spent.`,
      });
      reasons.push({
        label: 'The average',
        text: `A typical outgoing payment was ${formatNaira(input.avgOut)}.`,
      });
      break;
    case 'busy-bee':
      reasons.push({
        label: 'The evidence',
        text: `You moved money on ${input.activeDays} of ${input.daysInPeriod} days, averaging ${input.avgTxPerActiveDay.toFixed(1)} transactions on each active day.`,
      });
      reasons.push({
        label: 'Total volume',
        text: `${input.txCount} transactions across the period.`,
      });
      break;
    default:
      reasons.push({
        label: 'The evidence',
        text: `You made ${input.txCount} transactions across ${input.activeDays} active days.`,
      });
      if (input.topCategory) {
        reasons.push({
          label: 'Top category',
          text: `${input.topCategory.label} led the way, taking ${formatPercent(input.topCategory.share)} of your money out.`,
        });
      } else if (input.topRecipient) {
        reasons.push({
          label: 'Frequent flyer',
          text: `${input.topRecipient.name} was your most frequent recipient with ${input.topRecipient.count} transactions.`,
        });
      }
      break;
  }

  if (id === 'community-bank' && input.topRecipient) {
    const weekdayNote = input.topCategory ? `${input.topCategory.label} was your biggest category overall.` : null;
    if (weekdayNote && reasons.length < 3) {
      reasons.push({ label: 'Also true', text: weekdayNote });
    }
  }

  // Helpful context: attach a third reason where it adds value.
  if (reasons.length < 2) {
    reasons.push({
      label: 'Also true',
      text: `${input.txCount} transactions added up to ${formatNaira(input.totalOut)} out and ${formatNaira(input.totalIn)} in.`,
    });
  }

  return {
    id,
    name: copy.name,
    tagline: copy.tagline,
    description: copy.description,
    traits,
    reasons: reasons.slice(0, 3),
    accent: copy.accent,
  };
}

/** Export for tests and copy helpers. */
export function personaCategoryBlurb(category: CategoryKey | null): string {
  if (!category) return 'everything';
  return categoryShortLabel(category).toLowerCase();
}

export { categoryLabel as personaCategoryLabel };
export { formatISODayMonth };
