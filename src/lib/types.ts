export type Direction = 'in' | 'out';

export type AccountKind = 'wallet' | 'savings' | 'other';

export type FileFormat = 'pdf' | 'csv' | 'xlsx' | 'xls' | 'demo';

export type CategoryKey =
  | 'transfers'
  | 'food'
  | 'shopping'
  | 'bills'
  | 'airtime'
  | 'transport'
  | 'fees'
  | 'savings'
  | 'cash'
  | 'betting'
  | 'health'
  | 'education'
  | 'loans'
  | 'income'
  | 'other';

export interface RawTransaction {
  date: string; // YYYY-MM-DD
  time: string | null; // HH:mm:ss, 24h
  description: string;
  direction: Direction;
  amount: number; // naira, positive, 2dp
  balance: number | null;
  reference: string;
  channel: string;
  section: string;
  sourceRow?: number;
}

export interface SectionStatementSummary {
  name: string;
  kind: AccountKind;
  openingBalance?: number;
  closingBalance?: number;
  totalDebit?: number;
  totalCredit?: number;
  debitCount?: number;
  creditCount?: number;
}

export interface ParseMetaHints {
  accountName?: string;
  accountNumber?: string;
  generatedOn?: string;
  periodHint?: string;
  sections?: SectionStatementSummary[];
}

export interface RawParseResult {
  rows: RawTransaction[];
  meta: ParseMetaHints;
  rowsRead: number;
  rowsSkipped: number;
  skipReasons: string[];
  notes: string[];
}

export type CounterpartyKind = 'person' | 'merchant' | 'fee' | 'savings' | 'other';

export interface Transaction extends RawTransaction {
  id: string;
  sectionKind: AccountKind;
  category: CategoryKey;
  counterparty: string;
  counterpartyKind: CounterpartyKind;
  isInternalTransfer: boolean;
  /** True for memo rows the bank's own summary leaves out of the balance. */
  balanceNeutral?: boolean;
  internalPairId: string | null;
  hasTime: boolean;
  sortKey: number; // UTC ms, date + time (or 00:00:00)
  dayIndex: number; // UTC days since epoch
}

export interface ValidationCheck {
  id: string;
  label: string;
  detail: string;
  status: 'pass' | 'warn' | 'info';
}

export interface ValidationReport {
  status: 'reconciled' | 'partial' | 'unverified';
  rowsRead: number;
  rowsParsed: number;
  externalTransactions: number;
  internalTransactions: number;
  internalPairs: number;
  duplicatesRemoved: number;
  rowsSkipped: number;
  skipReasons: string[];
  checks: ValidationCheck[];
  warnings: string[];
  openingBalance: number | null;
  closingBalance: number | null;
  statementNet: number | null;
  computedNet: number | null;
  balanceDelta: number | null;
}

export interface StatementPeriod {
  from: string;
  to: string;
  days: number;
  monthKeys: string[];
  monthCount: number;
  label: string;
  shortLabel: string;
  yearLabel: string;
  sameYear: boolean;
  singleMonth: boolean;
  isFullYear: boolean;
}

export interface Statement {
  meta: {
    fileName: string;
    format: FileFormat;
    isDemo: boolean;
    accountName: string | null;
    firstName: string | null;
    accountNumberLast4: string | null;
    generatedOn: string | null;
  };
  transactions: Transaction[];
  external: Transaction[];
  sections: SectionStatementSummary[];
  validation: ValidationReport;
  period: StatementPeriod;
}

export interface MonthFlow {
  key: string; // YYYY-MM
  year: number;
  month: number; // 0-11
  label: string; // Nov 2026
  shortLabel: string; // Nov
  fullLabel: string; // November 2026
  inflow: number;
  outflow: number;
  net: number;
  count: number;
}

export interface CategoryBreakdown {
  key: CategoryKey;
  label: string;
  amount: number;
  count: number;
  share: number;
  color: string;
}

export interface RecipientBreakdown {
  name: string;
  count: number;
  total: number;
  shareOfOut: number;
  category: CategoryKey;
  categoryLabel: string;
  kind: 'person' | 'merchant';
  direction: Direction;
}

export interface FeeTypeBreakdown {
  label: string;
  amount: number;
  count: number;
}

export interface FeeAnalysis {
  total: number;
  count: number;
  shareOfOut: number;
  avgPerFee: number;
  perTransaction: number;
  largest: { amount: number; description: string; date: string } | null;
  types: FeeTypeBreakdown[];
}

export interface DayActivity {
  date: string;
  count: number;
  totalIn: number;
  totalOut: number;
  total: number;
}

export interface ActiveDayInfo extends DayActivity {
  weekday: string;
  weekdayShort: string;
  label: string; // 19 Dec 2026
  tiedCount: number;
}

export interface WeekdayStat {
  weekday: number; // 0 = Sunday
  label: string;
  short: string;
  count: number;
  total: number;
  share: number;
}

export interface HourStat {
  hour: number;
  count: number;
}

export interface HabitAnalysis {
  activeDays: number;
  daysInPeriod: number;
  activeDayShare: number;
  avgTxPerActiveDay: number;
  longestStreak: number;
  busiestWeekday: WeekdayStat;
  busiestHour: number | null;
  timedCount: number;
  nightCount: number;
  nightShare: number;
  lateNightCount: number;
  weekendCount: number;
  weekendShare: number;
  weekendOutShare: number;
  paydayOut: number;
  paydayShare: number;
  daily: Record<string, DayActivity>;
  weekdays: WeekdayStat[];
  hours: HourStat[];
}

export interface SavingsAnalysis {
  netSaved: number;
  autoSaved: number;
  withdrawn: number;
  events: number;
  interestEarned: number;
  rate: number; // net saved / total external in
}

export type PersonaId =
  | 'community-bank'
  | 'quiet-saver'
  | 'soft-life'
  | 'bill-whisperer'
  | 'night-owl'
  | 'big-ticket'
  | 'busy-bee'
  | 'all-rounder';

export interface TraitScore {
  key: string;
  label: string;
  value: number; // 0-100
  detail: string;
}

export interface PersonaReason {
  label: string;
  text: string;
}

export interface PersonaResult {
  id: PersonaId;
  name: string;
  tagline: string;
  description: string;
  traits: TraitScore[];
  reasons: PersonaReason[];
  accent: 'mint' | 'gold' | 'coral' | 'sky' | 'lilac';
}

export type ObservationIcon =
  | 'moon'
  | 'coins'
  | 'calendar'
  | 'heart'
  | 'bag'
  | 'receipt'
  | 'sun'
  | 'card'
  | 'spark'
  | 'clock'
  | 'wallet'
  | 'utensils'
  | 'repeat'
  | 'trend';

export interface Observation {
  id: string;
  title: string;
  body: string;
  stat?: string;
  icon: ObservationIcon;
  tone: 'mint' | 'gold' | 'indigo' | 'coral' | 'plain';
}

export interface PersonaMetrics {
  txCount: number;
  outCount: number;
  totalIn: number;
  totalOut: number;
  peopleShare: number;
  peopleCount: number;
  softShare: number;
  softCount: number;
  savedRate: number;
  savingsEvents: number;
  billsShare: number;
  billsCount: number;
  nightShare: number;
  timedCount: number;
  top5OutShare: number;
  activeDayShare: number;
  momentum: number;
  categories: CategoryBreakdown[];
  topRecipient: RecipientBreakdown | null;
  [key: string]: unknown;
}

export interface Analysis {
  totalIn: number;
  totalOut: number;
  net: number;
  txCount: number;
  inCount: number;
  outCount: number;
  avgIn: number;
  avgOut: number;
  biggest: Transaction | null;
  biggestIn: Transaction | null;
  biggestOut: Transaction | null;
  months: MonthFlow[];
  peakMonth: MonthFlow | null;
  peakMonthShare: number;
  bestInMonth: MonthFlow | null;
  monthlyAverageOut: number;
  monthlyAverageIn: number;
  categories: CategoryBreakdown[];
  topCategory: CategoryBreakdown | null;
  categoryShares: Partial<Record<CategoryKey, number>>;
  categoryCounts: Partial<Record<CategoryKey, number>>;
  recipients: RecipientBreakdown[];
  recipientsDirection: Direction;
  topPerson: RecipientBreakdown | null;
  fees: FeeAnalysis;
  activeDay: ActiveDayInfo | null;
  habits: HabitAnalysis;
  top5OutShare: number;
  medianOut: number;
  savings: SavingsAnalysis;
  roundNumber: { count: number; total: number; shareOfOutCount: number };
  smallDebits: { count: number; total: number };
  cashWithdrawal: { count: number; total: number; shareOfOut: number };
  persona: PersonaResult;
  observations: Observation[];
}

export interface ShareOptions {
  hideAmounts: boolean;
  hideNames: boolean;
}

export type ShareFormat = 'portrait' | 'square' | 'story';

export type SlideId =
  | 'cover'
  | 'overview'
  | 'biggest'
  | 'month'
  | 'recipients'
  | 'categories'
  | 'active-day'
  | 'fees'
  | 'personality'
  | 'observations'
  | 'finale';

export interface StoryChapter {
  id: SlideId;
  number: number; // 1-based
  title: string; // short label for nav
}
