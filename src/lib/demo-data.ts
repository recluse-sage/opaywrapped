import { makeSortKey, pad2 } from './dates';
import { roundMoney, sumMoney } from './money';
import { sectionKindOf } from './statement';
import type { AccountKind, Direction, ParseMetaHints, RawParseResult, RawTransaction, SectionStatementSummary } from './types';

export const DEMO_FILE_NAME = 'opay-wrapped-demo-2026.csv';

type SectionKey = 'wallet' | 'savings';

interface DraftEvent {
  date: string;
  time: string;
  section: SectionKey;
  description: string;
  direction: Direction;
  amount: number;
  channel: string;
  pairKey?: string;
  seq: number;
}

interface BuiltEvent extends DraftEvent {
  reference: string;
  balance: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const SECTION_NAMES: Record<SectionKey, string> = {
  wallet: 'Wallet Account',
  savings: 'Savings Account',
};
const OPENING: Record<SectionKey, number> = { wallet: 1_250_000, savings: 350_000 };

export function generateDemoParseResult(): RawParseResult {
  const rand = mulberry32(20261219);
  const events: DraftEvent[] = [];
  let seq = 0;

  const randInt = (min: number, max: number): number => min + Math.floor(rand() * (max - min + 1));
  const roundTo = (value: number, step: number): number => Math.round(value / step) * step;

  const dateOf = (month: number, day: number): string => `2026-${pad2(month)}-${pad2(day)}`;
  const timeOf = (hour: number, minute: number, second = 0): string => `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;

  const add = (
    date: string,
    time: string,
    section: SectionKey,
    description: string,
    direction: Direction,
    amount: number,
    channel: string,
    pairKey?: string,
  ): void => {
    seq += 1;
    events.push({
      date,
      time,
      section,
      description,
      direction,
      amount: roundMoney(amount),
      channel,
      pairKey,
      seq,
    });
  };

  const transferTo = (date: string, time: string, name: string, bank: string, amount: number, account = '0123456789'): void => {
    add(date, time, 'wallet', `Transfer to ${name} | ${bank} | ${account}`, 'out', amount, 'Mobile');
  };

  const transferFrom = (date: string, time: string, name: string, bank: string, amount: number, account = '0123456789'): void => {
    add(date, time, 'wallet', `Transfer from ${name} | ${bank} | ${account}`, 'in', amount, 'Mobile');
  };

  const fee = (date: string, description: string, amount: number, channel = 'Mobile'): void => {
    add(date, timeOf(randInt(18, 21), randInt(0, 59), randInt(0, 59)), 'wallet', description, 'out', amount, channel);
  };

  const foodSpots: Array<[string, number]> = [
    ['Chicken Republic', 6_500],
    ['Sweet Sensation', 9_800],
    ['The Place', 18_500],
    ["Domino's", 12_500],
    ['Tastee Fried Chicken', 11_200],
    ['Chicken Republic', 7_800],
  ];
  const grocerySpots = ['Shoprite', 'Ebeano', 'Prince Ebeano', 'Grand Square', 'Shoprite'] as const;
  const rideSpots = ['Uber', 'Bolt', 'Uber', 'inDrive'] as const;
  const fuelSpots = ['NNPC', 'MRS Oil', 'NNPC', 'Total Energies'] as const;

  const friends: Array<[string, string]> = [
    ['TUNDE ADEBAYO', 'GTBank'],
    ['AISHA BELLO', 'Access Bank'],
    ['EMEKA NWOSU', 'Zenith Bank'],
    ['FATIMA YUSUF', 'First Bank'],
    ['SEYI BALOGUN', 'GTBank'],
    ['KELECHI UMEH', 'Access Bank'],
    ['YEMI ADEYEMI', 'GTBank'],
    ['IBRAHIM MUSA', 'Zenith Bank'],
    ['ZAINAB LAWAL', 'Access Bank'],
    ['UCHENNA EZE', 'GTBank'],
  ];

  for (let month = 1; month <= 12; month += 1) {
    const lastDay = DAYS_IN_MONTH[month - 1];
    const m = pad2(month);

    // Rent, subscriptions and household bills
    transferTo(dateOf(month, 2), '08:05:10', 'ALHAJI MUSA PROPERTIES', 'GTBank', 140_000, '0102030405');
    add(dateOf(month, 4), '06:30:00', 'wallet', 'OPay Card Payment | Netflix', 'out', 5_500, 'WEB');
    add(dateOf(month, 6), timeOf(randInt(8, 10), randInt(0, 59), randInt(0, 59)), 'wallet', 'Bill Payment | IKEDC', 'out', randInt(16, 26) * 1000, 'Mobile');
    add(dateOf(month, 8), '07:45:00', 'wallet', 'Bill Payment | Spectranet', 'out', 15_000, 'Mobile');
    if (![2, 5, 8, 11].includes(month)) {
      add(dateOf(month, 10), '09:00:00', 'wallet', 'Bill Payment | DSTV', 'out', 19_000, 'Mobile');
    }

    // Income
    transferFrom(dateOf(month, 25), '09:12:30', 'LAGOS CREATIVE WORKS LTD', 'GTBank', 740_000, '0987654321');

    // Savings: auto-save, interest and (some months) withdrawals
    add(dateOf(month, 26), '10:02:15', 'wallet', 'Auto-save to OWealth Balance', 'out', 100_000, 'Mobile', `autosave-${m}`);
    add(dateOf(month, 26), '10:02:15', 'savings', 'Auto-save to OWealth Balance', 'in', 100_000, 'Mobile', `autosave-${m}`);
    add(dateOf(month, Math.min(28, lastDay)), '01:15:00', 'savings', 'OWealth Interest Earned', 'in', randInt(520 + month * 24, 760 + month * 42), 'Mobile');

    // Family and friends
    transferTo(dateOf(month, 27), '11:20:00', 'NGOZI OKONKWO', 'Access Bank', 130_000);
    const chineduDays = [9, 16, 23];
    chineduDays.forEach((day, index) => {
      const amounts = [20_000, 35_000, 15_000, 50_000, 25_000, 30_000, 10_000];
      const amount = amounts[(month + index * 2) % amounts.length];
      const hour = index === 0 ? randInt(0, 1) : month === 3 || month === 7 || month === 11 ? 23 : randInt(12, 21);
      const minute = index === 0 ? randInt(10, 55) : hour === 23 ? randInt(5, 52) : randInt(0, 59);
      transferTo(dateOf(month, day), timeOf(hour, minute, randInt(0, 59)), 'CHINEDU OKAFOR', index % 2 === 0 ? 'GTBank' : 'Access Bank', amount);
    });
    if ([2, 5, 8, 12].includes(month)) {
      transferTo(dateOf(month, 21), timeOf(randInt(0, 1), randInt(15, 50), randInt(0, 59)), 'CHINEDU OKAFOR', 'GTBank', 12_000);
    }

    // Airtime and data
    add(dateOf(month, 9), timeOf(randInt(7, 9), randInt(0, 59), randInt(0, 59)), 'wallet', 'Airtime Purchase | MTN', 'out', randInt(2, 5) * 1000, 'Mobile');
    add(dateOf(month, 17), timeOf(randInt(12, 16), randInt(0, 59), randInt(0, 59)), 'wallet', 'Data Bundle | Airtel', 'out', randInt(3, 10) * 1000, 'Mobile');
    if ([1, 3, 6, 9, 12].includes(month)) {
      add(dateOf(month, 22), timeOf(randInt(19, 21), randInt(0, 59), randInt(0, 59)), 'wallet', 'Data Bundle | MTN', 'out', 5_000, 'Mobile');
    }

    // Rides and fuel
    add(dateOf(month, 7), timeOf(randInt(7, 9), randInt(0, 59), randInt(0, 59)), 'wallet', `OPay Card Payment | ${rideSpots[month % rideSpots.length]}`, 'out', roundTo(randInt(2800, 8200), 100), 'WEB');
    add(dateOf(month, 21), timeOf(randInt(17, 21), randInt(0, 59), randInt(0, 59)), 'wallet', `OPay Card Payment | ${rideSpots[(month + 1) % rideSpots.length]}`, 'out', roundTo(randInt(2800, 8200), 100), 'WEB');
    add(dateOf(month, 11), timeOf(randInt(6, 9), randInt(0, 59), randInt(0, 59)), 'wallet', `OPay Card Payment | ${fuelSpots[month % fuelSpots.length]}`, 'out', randInt(18, 32) * 1000, 'POS');

    // Food and groceries
    add(dateOf(month, 13), timeOf(randInt(10, 12), randInt(0, 59), randInt(0, 59)), 'wallet', `OPay Card Payment | ${grocerySpots[month % grocerySpots.length]}`, 'out', roundTo(randInt(32_000, 78_000), 500), month === 12 ? 'POS' : 'WEB');
    const spot = foodSpots[month % foodSpots.length];
    add(dateOf(month, 15), timeOf(randInt(12, 14), randInt(0, 59), randInt(0, 59)), 'wallet', `OPay Card Payment | ${spot[0]}`, 'out', spot[1], 'POS');
    add(dateOf(month, 24), timeOf(randInt(18, 20), randInt(0, 59), randInt(0, 59)), 'wallet', 'OPay Card Payment | Chowdeck', 'out', roundTo(randInt(6_500, 14_500), 100), 'WEB');

    // Shopping and lifestyle
    if (month !== 12) {
      add(dateOf(month, 18), timeOf(randInt(13, 16), randInt(0, 59), randInt(0, 59)), 'wallet', `OPay Card Payment | ${month % 2 === 0 ? 'Jumia' : 'Konga'}`, 'out', roundTo(randInt(14_000, 42_000), 500), 'WEB');
    }
    if ([2, 6, 9, 11].includes(month)) {
      add(dateOf(month, 20), timeOf(randInt(10, 12), randInt(0, 59), randInt(0, 59)), 'wallet', 'OPay Card Payment | Medplus', 'out', roundTo(randInt(12_000, 34_000), 500), 'POS');
    }
    if ([2, 7, 10].includes(month)) {
      add(dateOf(month, 14), timeOf(randInt(19, 21), randInt(0, 59), randInt(0, 59)), 'wallet', 'OPay Card Payment | Coursera', 'out', 22_000, 'WEB');
    }
    if ([3, 6, 9, 11].includes(month)) {
      add(dateOf(month, 23), timeOf(randInt(20, 22), randInt(0, 59), randInt(0, 59)), 'wallet', 'OPay Card Payment | SportyBet', 'out', randInt(1, 3) * 1000, 'WEB');
    }
    if ([4, 8, 11].includes(month)) {
      add(dateOf(month, 3), '14:10:00', 'wallet', 'ATM Cash Withdrawal | OPay Agent', 'out', 20_000, 'POS');
    }

    // A rotating extra transfer to friends
    if (month !== 12) {
      const friend = friends[month % friends.length];
      const amount = roundTo(randInt(8_000, 32_000), 1000);
      const day = 5 + (month % 5);
      const lateNight = month === 3 || month === 9;
      transferTo(dateOf(month, day), lateNight ? timeOf(randInt(0, 1), randInt(20, 50), randInt(0, 59)) : timeOf(randInt(15, 22), randInt(0, 59), randInt(0, 59)), friend[0], friend[1], amount);
    }

    // Fees
    if (month % 2 === 0) {
      fee(dateOf(month, 15), 'USSD Charge', 10, 'USSD');
      fee(dateOf(month, 28), 'USSD Charge', 10, 'USSD');
    } else {
      fee(dateOf(month, 16), 'USSD Charge', 10, 'USSD');
    }
    fee(dateOf(month, 19), 'Transfer Fee', 25, 'Mobile');
    if ([3, 6, 9, 12].includes(month)) {
      fee(dateOf(month, 1), 'Card Maintenance Fee', 1000, 'WEB');
    }
  }

  // Freelance inflows + levies
  const freelance: Array<[number, number, string, string, number]> = [
    [2, 18, 'KOLA ADEYEMI', 'Access Bank', 320_000],
    [5, 14, 'NORTHSTAR STUDIO LTD', 'GTBank', 480_000],
    [7, 22, 'KOLA ADEYEMI', 'Access Bank', 275_000],
    [10, 9, 'NORTHSTAR STUDIO LTD', 'GTBank', 410_000],
    [11, 27, 'ZURI MEDIA LIMITED', 'Zenith Bank', 360_000],
  ];
  for (const [month, day, name, bank, amount] of freelance) {
    transferFrom(dateOf(month, day), '16:05:00', name, bank, amount, '0111222333');
    add(dateOf(month, day), '16:06:00', 'wallet', 'Electronic Money Transfer Levy', 'out', 50, 'Mobile');
  }

  // One or two little cashbacks
  for (const [month, amount] of [
    [4, 750],
    [9, 1_200],
    [12, 1_500],
  ] as Array<[number, number]>) {
    add(dateOf(month, 19), '12:00:00', 'wallet', 'OPay Cashback | OPay Rewards', 'in', amount, 'Mobile');
  }

  // The big one: a new laptop in August
  add('2026-08-15', '16:42:10', 'wallet', 'OPay Card Payment | Slot Systems', 'out', 850_000, 'WEB');

  // OWealth withdrawals (internal, mirrored)
  add('2026-09-12', '14:20:30', 'savings', 'OWealth Withdrawal(Transaction Payment)', 'out', 150_000, 'Mobile', 'withdraw-sep');
  add('2026-09-12', '14:20:30', 'wallet', 'OWealth Withdrawal(Transaction Payment)', 'in', 150_000, 'Mobile', 'withdraw-sep');
  add('2026-12-18', '11:05:30', 'savings', 'OWealth Withdrawal(Transaction Payment)', 'out', 200_000, 'Mobile', 'withdraw-dec');
  add('2026-12-18', '11:05:30', 'wallet', 'OWealth Withdrawal(Transaction Payment)', 'in', 200_000, 'Mobile', 'withdraw-dec');

  // Detty December: travel, gifts, gatherings and one very busy Saturday
  add('2026-12-05', '12:10:00', 'wallet', 'OPay Card Payment | Jumia', 'out', 48_000, 'WEB');
  add('2026-12-08', '10:25:00', 'wallet', 'OPay Card Payment | Konga', 'out', 76_500, 'WEB');
  add('2026-12-10', '17:35:00', 'wallet', 'OPay Card Payment | Shoprite', 'out', 58_000, 'POS');
  add('2026-12-11', '08:30:00', 'wallet', 'OPay Card Payment | Air Peace', 'out', 220_000, 'WEB');
  add('2026-12-12', '15:40:00', 'wallet', 'OPay Card Payment | Transcorp Hilton', 'out', 165_000, 'WEB');
  add('2026-12-14', '13:15:00', 'wallet', 'OPay Card Payment | Ebeano', 'out', 94_000, 'POS');
  transferTo('2026-12-15', '10:40:00', 'NGOZI OKONKWO', 'Access Bank', 60_000);
  transferTo('2026-12-16', '18:05:00', 'TUNDE ADEBAYO', 'GTBank', 45_000);
  add('2026-12-17', '20:30:00', 'wallet', 'OPay Card Payment | The Place', 'out', 64_500, 'POS');

  // Saturday, 19 December 2026: the busiest money day (9 transactions)
  transferTo('2026-12-19', '08:15:10', 'CHINEDU OKAFOR', 'GTBank', 25_000);
  add('2026-12-19', '09:40:22', 'wallet', 'OPay Card Payment | Shoprite', 'out', 84_500, 'POS');
  add('2026-12-19', '11:05:45', 'wallet', 'OPay Card Payment | Jumia', 'out', 62_000, 'WEB');
  add('2026-12-19', '12:30:18', 'wallet', 'OPay Card Payment | The Place', 'out', 28_500, 'POS');
  add('2026-12-19', '13:52:03', 'wallet', 'Airtime Purchase | MTN', 'out', 5_000, 'Mobile');
  add('2026-12-19', '15:10:27', 'wallet', 'OPay Card Payment | Filmhouse Cinemas', 'out', 15_000, 'WEB');
  add('2026-12-19', '16:44:51', 'wallet', 'OPay Card Payment | Ebeano', 'out', 22_400, 'POS');
  add('2026-12-19', '18:20:09', 'wallet', 'OPay Card Payment | Uber', 'out', 6_200, 'WEB');
  transferTo('2026-12-19', '20:05:33', 'AISHA BELLO', 'Access Bank', 30_000);

  // Extra Christmas food and gifting
  add('2026-12-22', '11:30:00', 'wallet', 'OPay Card Payment | Ebeano', 'out', 165_000, 'POS');
  transferTo('2026-12-23', '09:55:00', 'EMEKA NWOSU', 'Zenith Bank', 35_000);
  add('2026-12-24', '19:10:00', 'wallet', 'OPay Card Payment | Chicken Republic', 'out', 42_800, 'POS');
  add('2026-12-26', '14:05:00', 'wallet', 'OPay Card Payment | Filmhouse Cinemas', 'out', 38_000, 'WEB');
  add('2026-12-27', '12:45:00', 'wallet', 'OPay Card Payment | Uber', 'out', 7_400, 'WEB');

  // Sort chronologically, then assign references and running balances per section.
  events.sort((a, b) => {
    const diff = makeSortKey(a.date, a.time) - makeSortKey(b.date, b.time);
    return diff !== 0 ? diff : a.seq - b.seq;
  });

  const usedRefs = new Set<string>();
  const pairRefs = new Map<string, string>();
  const makeRef = (date: string): string => {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const ymd = date.slice(2).replace(/-/g, '');
      let digits = '';
      for (let i = 0; i < 20; i += 1) digits += Math.floor(rand() * 10);
      const ref = `${ymd}${digits}`;
      if (!usedRefs.has(ref)) {
        usedRefs.add(ref);
        return ref;
      }
    }
    const fallback = `${date.replace(/-/g, '')}${seq}${Math.floor(rand() * 1e9)}`;
    usedRefs.add(fallback);
    return fallback;
  };

  const balances: Record<SectionKey, number> = { ...OPENING };
  const built: BuiltEvent[] = events.map((event) => {
    let reference: string;
    if (event.pairKey) {
      const existing = pairRefs.get(event.pairKey);
      if (existing) reference = existing;
      else {
        reference = makeRef(event.date);
        pairRefs.set(event.pairKey, reference);
      }
    } else {
      reference = makeRef(event.date);
    }
    if (event.direction === 'in') balances[event.section] = roundMoney(balances[event.section] + event.amount);
    else balances[event.section] = roundMoney(balances[event.section] - event.amount);
    if (balances[event.section] < -0.001) {
      throw new Error(`Sample demo balance went negative in ${event.section} on ${event.date}: ${balances[event.section]}`);
    }
    return { ...event, reference, balance: balances[event.section] };
  });

  // Build section summaries from the rows themselves.
  const sections: SectionStatementSummary[] = (['wallet', 'savings'] as const).map((key) => {
    const name = SECTION_NAMES[key];
    const rows = built.filter((e) => e.section === key);
    const credits = rows.filter((e) => e.direction === 'in');
    const debits = rows.filter((e) => e.direction === 'out');
    const kind: AccountKind = sectionKindOf(name);
    const openingBalance = OPENING[key];
    const closingBalance = rows.length > 0 ? rows[rows.length - 1].balance : openingBalance;
    return {
      name,
      kind,
      openingBalance,
      closingBalance,
      totalDebit: sumMoney(debits.map((e) => e.amount)),
      totalCredit: sumMoney(credits.map((e) => e.amount)),
      debitCount: debits.length,
      creditCount: credits.length,
    };
  });

  const rows: RawTransaction[] = built.map((event, index) => ({
    date: event.date,
    time: event.time,
    description: event.description,
    direction: event.direction,
    amount: event.amount,
    balance: event.balance,
    reference: event.reference,
    channel: event.channel,
    section: SECTION_NAMES[event.section],
    sourceRow: index + 1,
  }));

  const meta: ParseMetaHints = {
    accountName: 'ADAEZE OKONKWO',
    accountNumber: '9012345678',
    generatedOn: '2026-12-28T18:42:10',
    sections,
  };

  return {
    rows,
    meta,
    rowsRead: rows.length,
    rowsSkipped: 0,
    skipReasons: [],
    notes: ['Sample demo statement generated for OPay Wrapped. Any resemblance to real persons is coincidental.'],
  };
}

/** Sum of debits by section is useful for tests and fixture writing. */
export function demoSectionTotals(result: RawParseResult): Record<string, { in: number; out: number; count: number }> {
  const out: Record<string, { in: number; out: number; count: number }> = {};
  for (const row of result.rows) {
    if (!out[row.section]) out[row.section] = { in: 0, out: 0, count: 0 };
    if (row.direction === 'in') out[row.section].in = roundMoney(out[row.section].in + Math.round(row.amount * 100) / 100);
    else out[row.section].out = roundMoney(out[row.section].out + Math.round(row.amount * 100) / 100);
    out[row.section].count += 1;
  }
  return out;
}
