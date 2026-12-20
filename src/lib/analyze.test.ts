import { describe, expect, it } from 'vitest';
import { analyzeStatement, buildChapters } from './analyze';
import { finalizeStatement } from './statement';
import { buildPersona, evaluatePersonaCandidates, type PersonaInputs } from './persona';
import { formatNaira, compactNaira, maskNairaText, formatPercent } from './money';
import type { CategoryKey, RawParseResult, RawTransaction, SavingsAnalysis } from './types';

function tx(overrides: Partial<RawTransaction> & Pick<RawTransaction, 'date' | 'description' | 'direction' | 'amount'>): RawTransaction {
  return {
    time: '12:00:00',
    balance: null,
    reference: `REF-${Math.random().toString(36).slice(2, 10)}`,
    channel: 'Mobile',
    section: 'Wallet Account',
    ...overrides,
  };
}

function buildControlledStatement() {
  const raw: RawParseResult = {
    rows: [
      tx({ date: '2026-01-05', time: '09:00:00', description: 'Transfer from CLIENT A | GTBank | 111', direction: 'in', amount: 100000, reference: 'R1' }),
      tx({ date: '2026-01-06', time: '22:30:00', description: 'Transfer to CHINEDU OKAFOR | GTBank | 222', direction: 'out', amount: 20000, reference: 'R2' }),
      tx({ date: '2026-01-15', time: '12:00:00', description: 'OPay Card Payment | Chicken Republic', direction: 'out', amount: 15000, reference: 'R3', channel: 'POS' }),
      tx({
        date: '2026-01-25',
        time: '10:00:00',
        description: 'Auto-save to OWealth Balance',
        direction: 'out',
        amount: 10000,
        reference: 'PAIR1',
        section: 'Wallet Account',
      }),
      tx({
        date: '2026-01-25',
        time: '10:00:00',
        description: 'Auto-save to OWealth Balance',
        direction: 'in',
        amount: 10000,
        reference: 'PAIR1',
        section: 'Savings Account',
      }),
      tx({ date: '2026-02-03', time: '23:15:00', description: 'Transfer to CHINEDU OKAFOR | GTBank | 222', direction: 'out', amount: 30000, reference: 'R4' }),
      tx({ date: '2026-02-14', time: '10:00:00', description: 'USSD Charge', direction: 'out', amount: 5000, reference: 'R5', channel: 'USSD' }),
      tx({ date: '2026-02-20', time: '08:00:00', description: 'Transfer from CLIENT B | GTBank | 333', direction: 'in', amount: 50000, reference: 'R6' }),
    ].map((row, index) => ({ ...row, sourceRow: index + 1 })),
    meta: {
      accountName: 'TEST USER',
      accountNumber: '0123456789',
      sections: [],
    },
    rowsRead: 8,
    rowsSkipped: 0,
    skipReasons: [],
    notes: [],
  };
  const statement = finalizeStatement(raw, { fileName: 'controlled.csv', format: 'csv' });
  return { statement, analysis: analyzeStatement(statement) };
}

describe('analytics on a controlled statement', () => {
  const { statement, analysis } = buildControlledStatement();

  it('matches the data shape and period', () => {
    expect(statement.validation.internalPairs).toBe(1);
    expect(statement.transactions).toHaveLength(8);
    expect(statement.external).toHaveLength(6);
    expect(statement.period.from).toBe('2026-01-05');
    expect(statement.period.to).toBe('2026-02-20');
    expect(statement.period.days).toBe(47);
    expect(statement.period.label).toBe('Jan – Feb 2026');
    expect(statement.period.yearLabel).toBe('2026');
  });

  it('calculates totals, averages and the biggest transaction', () => {
    expect(analysis.totalIn).toBe(150000);
    expect(analysis.totalOut).toBe(70000);
    expect(analysis.net).toBe(80000);
    expect(analysis.txCount).toBe(6);
    expect(analysis.inCount).toBe(2);
    expect(analysis.outCount).toBe(4);
    expect(analysis.avgIn).toBe(75000);
    expect(analysis.avgOut).toBe(17500);
    expect(analysis.biggest?.description).toContain('CLIENT A');
    expect(analysis.biggest?.direction).toBe('in');
    expect(analysis.biggestOut?.amount).toBe(30000);
  });

  it('builds monthly flows, peak month and monthly average', () => {
    expect(analysis.months.map((m) => [m.key, m.inflow, m.outflow, m.count])).toEqual([
      ['2026-01', 100000, 35000, 3],
      ['2026-02', 50000, 35000, 3],
    ]);
    expect(analysis.monthlyAverageOut).toBe(35000);
    expect(analysis.monthlyAverageIn).toBe(75000);
    expect(analysis.peakMonth?.key).toBe('2026-01'); // equal outflow, earlier month wins
    expect(analysis.peakMonthShare).toBe(0.5);
    expect(analysis.bestInMonth?.key).toBe('2026-01');
  });

  it('categorises spending without internal transfers', () => {
    expect(analysis.categories.map((c) => [c.key, c.amount, c.count])).toEqual([
      ['transfers', 50000, 2],
      ['food', 15000, 1],
      ['fees', 5000, 1],
    ]);
    expect(analysis.categoryShares.transfers).toBeCloseTo(50000 / 70000, 6);
    expect(analysis.categoryShares.savings).toBe(0);
    expect(analysis.topCategory?.key).toBe('transfers');
  });

  it('finds the most frequent recipient, excluding fees and the account holder', () => {
    expect(analysis.recipientsDirection).toBe('out');
    expect(analysis.recipients.map((r) => [r.name, r.count, r.total, r.kind])).toEqual([
      ['Chinedu Okafor', 2, 50000, 'person'],
      ['Chicken Republic', 1, 15000, 'merchant'],
    ]);
    expect(analysis.topPerson?.name).toBe('Chinedu Okafor');
    expect(analysis.topPerson?.shareOfOut).toBeCloseTo(50000 / 70000, 6);
  });

  it('calculates fees and fee share', () => {
    expect(analysis.fees.total).toBe(5000);
    expect(analysis.fees.count).toBe(1);
    expect(analysis.fees.shareOfOut).toBeCloseTo(5000 / 70000, 6);
    expect(analysis.fees.perTransaction).toBeCloseTo(5000 / 6, 6);
    expect(analysis.fees.largest?.description).toBe('USSD Charge');
    expect(analysis.fees.types[0]).toEqual({ label: 'USSD charges', amount: 5000, count: 1 });
  });

  it('finds the most active day, weekday, hour and streak', () => {
    expect(analysis.activeDay).toMatchObject({
      date: '2026-01-05',
      count: 1,
      tiedCount: 6,
      totalIn: 100000,
      totalOut: 0,
      weekday: 'Monday',
    });
    expect(analysis.habits.activeDays).toBe(6);
    expect(analysis.habits.longestStreak).toBe(2);
    expect(analysis.habits.busiestWeekday.label).toBe('Tuesday');
    expect(analysis.habits.busiestHour).toBe(8);
    expect(analysis.habits.timedCount).toBe(6);
    expect(analysis.habits.nightCount).toBe(2);
    expect(analysis.habits.lateNightCount).toBe(0);
    expect(analysis.habits.weekendCount).toBe(1);
    // 3 Feb falls in the "first three or last seven days" window.
    expect(analysis.habits.paydayOut).toBe(30000);
    expect(analysis.habits.paydayShare).toBeCloseTo(30000 / 70000, 6);
  });

  it('tracks internal savings without double counting', () => {
    expect(analysis.savings).toMatchObject({
      autoSaved: 10000,
      withdrawn: 0,
      netSaved: 10000,
      events: 1,
    });
    expect(analysis.savings.rate).toBeCloseTo(10000 / 150000, 6);
  });

  it('produces deterministic, data-backed observations and chapters', () => {
    expect(analysis.observations.map((o) => o.id)).toEqual([
      'payday-pulse',
      'full-circle-month',
      'savings-habit',
      'convenience-ledger',
    ]);
    expect(analysis.observations.find((o) => o.id === 'full-circle-month')?.body).toContain('January 2026');
    expect(analysis.persona.id).toBe('all-rounder');
    expect(buildChapters(analysis).map((c) => c.id)).toEqual([
      'cover',
      'overview',
      'biggest',
      'month',
      'recipients',
      'categories',
      'active-day',
      'fees',
      'personality',
      'observations',
      'finale',
    ]);
  });
});

describe('personality scoring', () => {
  const zeroSavings: SavingsAnalysis = { netSaved: 0, autoSaved: 0, withdrawn: 0, events: 0, interestEarned: 0, rate: 0 };
  const baseShares: Partial<Record<CategoryKey, number>> = {};
  const baseCounts: Partial<Record<CategoryKey, number>> = {};

  const base: PersonaInputs = {
    txCount: 20,
    outCount: 18,
    totalIn: 100000,
    totalOut: 100000,
    categoryShares: { ...baseShares },
    categoryCounts: { ...baseCounts },
    savings: { ...zeroSavings },
    topRecipient: null,
    topCategory: null,
    nightShare: 0.05,
    lateNightCount: 1,
    nightCount: 1,
    timedCount: 20,
    top5OutShare: 0.3,
    activeDayShare: 0.3,
    activeDays: 10,
    daysInPeriod: 30,
    avgTxPerActiveDay: 2,
    busiestHour: 13,
    avgOut: 5555,
    totalSavingsOutCount: 0,
  };

  const make = (overrides: Partial<PersonaInputs>): PersonaInputs => ({
    ...base,
    categoryShares: { ...base.categoryShares, ...(overrides.categoryShares ?? {}) },
    categoryCounts: { ...base.categoryCounts, ...(overrides.categoryCounts ?? {}) },
    savings: { ...base.savings, ...(overrides.savings ?? {}) },
    ...overrides,
  });

  it('selects each personality when its defining behaviour dominates', () => {
    expect(evaluatePersonaCandidates(make({ categoryShares: { transfers: 0.45 }, categoryCounts: { transfers: 10 } })).chosen).toBe('community-bank');
    expect(
      evaluatePersonaCandidates(
        make({ savings: { ...zeroSavings, events: 4, netSaved: 30000, rate: 0.3 } }),
      ).chosen,
    ).toBe('quiet-saver');
    expect(
      evaluatePersonaCandidates(
        make({ categoryShares: { food: 0.2, shopping: 0.2 }, categoryCounts: { food: 5, shopping: 5 } }),
      ).chosen,
    ).toBe('soft-life');
    expect(
      evaluatePersonaCandidates(
        make({ categoryShares: { bills: 0.25, airtime: 0.15 }, categoryCounts: { bills: 6, airtime: 6 } }),
      ).chosen,
    ).toBe('bill-whisperer');
    expect(evaluatePersonaCandidates(make({ nightShare: 0.5, timedCount: 12 })).chosen).toBe('night-owl');
    expect(evaluatePersonaCandidates(make({ top5OutShare: 0.7, outCount: 8 })).chosen).toBe('big-ticket');
    expect(evaluatePersonaCandidates(make({ txCount: 100, activeDayShare: 0.9, activeDays: 27 })).chosen).toBe('busy-bee');
    expect(evaluatePersonaCandidates(base).chosen).toBe('all-rounder');
  });

  it('requires meaningful volume, not just one odd transaction', () => {
    expect(evaluatePersonaCandidates(make({ nightShare: 1, timedCount: 2 })).chosen).toBe('all-rounder');
    expect(evaluatePersonaCandidates(make({ categoryShares: { transfers: 0.9 }, categoryCounts: { transfers: 2 } })).chosen).toBe('all-rounder');
    expect(evaluatePersonaCandidates(make({ top5OutShare: 0.9, outCount: 3 })).chosen).toBe('all-rounder');
    expect(evaluatePersonaCandidates(make({ txCount: 20, activeDayShare: 0.95, activeDays: 19 })).chosen).toBe('all-rounder');
  });

  it('resolves competing personas by strength, deterministically', () => {
    const input = make({
      categoryShares: { transfers: 0.36, food: 0.2, shopping: 0.2 },
      categoryCounts: { transfers: 8, food: 5, shopping: 5 },
    });
    const first = evaluatePersonaCandidates(input).chosen;
    const second = evaluatePersonaCandidates(input).chosen;
    expect(first).toBe(second);
    expect(['community-bank', 'soft-life']).toContain(first);
    const strongerCommunity = evaluatePersonaCandidates(
      make({ categoryShares: { transfers: 0.5, food: 0.2, shopping: 0.2 }, categoryCounts: { transfers: 8, food: 5, shopping: 5 } }),
    );
    expect(strongerCommunity.chosen).toBe('community-bank');
  });

  it('returns three traits and at least two reasons with real numbers', () => {
    const persona = buildPersona(
      make({ categoryShares: { transfers: 0.45 }, categoryCounts: { transfers: 10 }, txCount: 40, activeDays: 20, daysInPeriod: 40, activeDayShare: 0.5 }),
    );
    expect(persona.id).toBe('community-bank');
    expect(persona.traits).toHaveLength(3);
    expect(persona.traits[0].value).toBe(45);
    expect(persona.reasons.length).toBeGreaterThanOrEqual(2);
    expect(persona.reasons[0].text).toContain('45%');
  });
});

describe('formatting helpers', () => {
  it('formats naira amounts consistently', () => {
    expect(formatNaira(1234567)).toBe('₦1,234,567');
    expect(formatNaira(1234.5)).toBe('₦1,234.50');
    expect(formatNaira(0)).toBe('₦0');
    expect(formatNaira(-2500, { sign: true })).toBe('−₦2,500');
    expect(compactNaira(10_738_918)).toBe('₦10.7m');
    expect(compactNaira(780_000)).toBe('₦780k');
    expect(compactNaira(850)).toBe('₦850');
  });

  it('masks naira amounts in copy', () => {
    expect(maskNairaText('You moved ₦850,000 into savings and paid ₦4,730.50 in fees.')).toBe(
      'You moved ₦•••••• into savings and paid ₦•••••• in fees.',
    );
    expect(formatPercent(0.3032)).toBe('30%');
    expect(formatPercent(0.0065)).toBe('0.7%');
  });
});
