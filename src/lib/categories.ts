import type { CategoryKey, Direction } from './types';

export interface CategoryMeta {
  key: CategoryKey;
  label: string;
  shortLabel: string;
  color: string;
  icon: string;
  description: string;
}

export const CATEGORY_META: Record<CategoryKey, CategoryMeta> = {
  transfers: {
    key: 'transfers',
    label: 'Transfers to people',
    shortLabel: 'People',
    color: '#1DCF9F',
    icon: 'people',
    description: 'Money sent to friends, family and other people',
  },
  food: {
    key: 'food',
    label: 'Food & groceries',
    shortLabel: 'Food',
    color: '#F4C95D',
    icon: 'utensils',
    description: 'Restaurants, groceries, markets and food delivery',
  },
  shopping: {
    key: 'shopping',
    label: 'Shopping & leisure',
    shortLabel: 'Shopping',
    color: '#F36F56',
    icon: 'bag',
    description: 'Stores, electronics, fashion, events and getaways',
  },
  bills: {
    key: 'bills',
    label: 'Bills & utilities',
    shortLabel: 'Bills',
    color: '#210F60',
    icon: 'receipt',
    description: 'Rent, power, TV, internet and household bills',
  },
  airtime: {
    key: 'airtime',
    label: 'Airtime & data',
    shortLabel: 'Airtime',
    color: '#62B4F4',
    icon: 'signal',
    description: 'Airtime top-ups, data bundles and internet',
  },
  transport: {
    key: 'transport',
    label: 'Transport & fuel',
    shortLabel: 'Transport',
    color: '#A99BF7',
    icon: 'car',
    description: 'Rides, fuel, flights, deliveries and tolls',
  },
  fees: {
    key: 'fees',
    label: 'Fees & charges',
    shortLabel: 'Fees',
    color: '#7C7890',
    icon: 'percent',
    description: 'USSD charges, levies, commissions and card fees',
  },
  savings: {
    key: 'savings',
    label: 'Savings & OWealth',
    shortLabel: 'Savings',
    color: '#16B98D',
    icon: 'vault',
    description: 'Auto-save and OWealth movements',
  },
  cash: {
    key: 'cash',
    label: 'Cash withdrawals',
    shortLabel: 'Cash',
    color: '#D9A35B',
    icon: 'banknote',
    description: 'ATM and agent cash withdrawals',
  },
  betting: {
    key: 'betting',
    label: 'Betting & gaming',
    shortLabel: 'Gaming',
    color: '#E68A9A',
    icon: 'dice',
    description: 'Sports books, lotteries and gaming',
  },
  health: {
    key: 'health',
    label: 'Health & wellness',
    shortLabel: 'Health',
    color: '#5DC7B9',
    icon: 'heart',
    description: 'Hospitals, pharmacies, labs and fitness',
  },
  education: {
    key: 'education',
    label: 'Education',
    shortLabel: 'Education',
    color: '#8E7BE8',
    icon: 'book',
    description: 'School fees, exams, courses and books',
  },
  loans: {
    key: 'loans',
    label: 'Loans & credit',
    shortLabel: 'Loans',
    color: '#D9A35B',
    icon: 'credit',
    description: 'Loan disbursements and repayments',
  },
  income: {
    key: 'income',
    label: 'Income & refunds',
    shortLabel: 'Income',
    color: '#16B98D',
    icon: 'arrow-down-left',
    description: 'Salary, interest, refunds and cashback',
  },
  other: {
    key: 'other',
    label: 'Everything else',
    shortLabel: 'Other',
    color: '#B7B2A6',
    icon: 'spark',
    description: 'Transactions that do not fit a clear category',
  },
};

export const CATEGORY_ORDER: CategoryKey[] = [
  'transfers',
  'food',
  'bills',
  'shopping',
  'airtime',
  'transport',
  'fees',
  'savings',
  'cash',
  'loans',
  'health',
  'education',
  'betting',
  'other',
  'income',
];

type Rule = { key: CategoryKey; pattern: RegExp };

const TRANSFER_START = /^(?:transfer\s+(?:to|from|between)|sent\s+to|received\s+from|credit\s+from|debit\s+to|inward\s+transfer|outward\s+transfer|nip\s+transfer|bank\s+transfer|local\s+transfer|mobile\s+transfer|opay\s+transfer)\b/i;

const RULES: Rule[] = [
  {
    key: 'fees',
    pattern:
      /\b(?:fees?|charges?|stamp\s+duty|electronic\s+money\s+transfer\s+levy|emt\s+levy|commission|vat|value\s+added\s+tax|sms\s+alert\s+charge|ussd\s+charge|card\s+maintenance|annual\s+fee|management\s+fee)\b/i,
  },
  {
    key: 'savings',
    pattern: /\b(?:owealth|auto[\s-]?save|autosave|target\s+sav(?:e|ings)|fixed\s+sav(?:e|ings)|flex\s+sav(?:e|ings)|vault|savings?\s+(?:deposit|transfer|plan|account)|transfer\s+to\s+savings|savings)\b/i,
  },
  {
    key: 'loans',
    pattern: /\b(?:palmcredit|palm\s*credit|fairmoney|fair\s*money|carbon(?:\s+loan)?|renmoney|ren\s*money|branch\s+loan|okash|quickcheck|newedge|credit\s*direct|creditdirect|paylater|easybuy|specta|baobab|public\s+finance|advans|lapo)\b/i,
  },
  {
    key: 'betting',
    pattern: /\b(?:bet9ja|sportybet|sporty\s+bet|1xbet|betking|nairabet|betano|merrybet|parimatch|betway|22bet|msport|casino|lottery|betting|pools|surebet|accessbet|hallabet|bangbet|betgr8|kwikbet)\b/i,
  },
  {
    key: 'airtime',
    pattern: /\b(?:airtime|data\s+bundle|data\s+top[\s-]?up|data\s+plan|mobile\s+data|internet\s+bundle|recharge|mtn|airtel|glo|9mobile|etisalat|smile|spectranet|swift\s+networks?|ipnx|starlink)\b/i,
  },
  {
    key: 'bills',
    pattern: /\b(?:ikedc|ekedc|aedc|phed|ibedc|kedco|kaedco|jos\s+disco|enugu\s+disco|eko\s+disco|electricity|electric\s+bill|prepaid|postpaid|nepa|disco|dstv|gotv|startimes|showmax|netflix|prime\s+video|youtube\s+premium|spotify|apple\s+music|water\s+(?:board|bill|corporation)|waste\s+(?:management|bill)|rent|landlord|properties|property|estate|service\s+charge|bill\s+payment|tv\s+subscription|cable\s+tv|internet\s+subscription|utility)\b/i,
  },
  {
    key: 'cash',
    pattern: /\b(?:atm\s+withdrawal|cash\s+withdrawal|cash\s+withdraw|cash[\s-]?out|withdrawal|withdraw|pos\s+withdrawal|agent\s+withdrawal|agent\s+cash|opay\s+agent|mobile\s+money\s+agent)\b/i,
  },
  {
    key: 'food',
    pattern: /\b(?:chicken\s+republic|domino'?s|pizza(?:\s+hut)?|food(?:\s+delivery)?|restaurant|eatery|kitchen|buka|shawarma|suya|grill(?:ed)?|cafe|café|coffee|bakery|bread|grocer(?:y|ies)|super\s?market|market|shoprite|spar|ebeano|ebano|just\s+rite|grand\s+square|chowdeck|sweet\s+sensation|tastee(?:\s+fried\s+chicken)?|the\s+place|tantalizer|mr\s+bigg(?:s)?|cold\s+stone|yogurt|ice\s+cream|jollof|buka|bar\b|lounge|drinks|wine|foodco|prince\s+ebeano|glovo|bread|pastry|pastries)\b/i,
  },
  {
    key: 'transport',
    pattern: /\b(?:uber|bolt|indrive|in[\s-]?drive|taxi|cab\b|keke|okada|bus\b|brt|transport|motor\s?park|park\b|ferry|flight|airline|air\s+peace|arik|ibom\s+air|united\s+nigeria|ng\s+eagle|train|railway|fuel|petrol|diesel|filling\s+station|nnpc|total\s+energies|mobil|oando|forte\s+oil|mrs\s+oil|gas\s+station|logistics|gig\s+logistics|kwik|dispatch|courier|rider|dhl|fedex|ups\b|post\s+office|parking|toll)\b/i,
  },
  {
    key: 'health',
    pattern: /\b(?:hospital|clinic|pharmacy|pharmaceutical|drug(?:s)?|medplus|health|dental|lab\b|laboratory|diagnostic|scan|optical|optic|hmo|nhis|doctor|medical|wellness|fitness|gym)\b/i,
  },
  {
    key: 'education',
    pattern: /\b(?:school|tuition|waec|jamb|university|polytechnic|college|academy|course|udemy|coursera|learning|exam|lesson|bookshop|books?|stationery|creche)\b/i,
  },
  {
    key: 'shopping',
    pattern: /\b(?:jumia|konga|amazon|shein|temu|aliexpress|slot|pointek|domi|store|shop|mall|fashion|clothing|clothes?|boutique|wears|shoes?|sneakers?|nike|adidas|marketplace|electronics|phone|gadget|samsung|jewel(?:le)?ry|perfume|cosmetics?|beauty|salon|spa|barber|gift|toys?|party|event|cinema|filmhouse|concert|ticket|hotel|hilton|transcorp|radisson|marriott|sheraton|resort|travel|booking)\b/i,
  },
];

const INCOME_PATTERN = /\b(?:salary|payroll|dividend|interest\s+earned|interest|refund|cashback|bonus|reversal|reversed|chargeback|stipend|allowance)\b/i;

export function classifyDescription(description: string, direction: Direction): CategoryKey {
  const text = description || '';
  for (const rule of RULES) {
    if (rule.pattern.test(text)) return rule.key;
  }
  if (TRANSFER_START.test(text) || /\btransfer\s+(?:to|from)\b/i.test(text)) return 'transfers';
  if (direction === 'in' && INCOME_PATTERN.test(text)) return 'income';
  return 'other';
}

/** Final classification with direction-aware income detection. */
export function categorizeTransaction(description: string, direction: Direction): CategoryKey {
  const text = description || '';
  if (/\b(?:electronic\s+money\s+transfer\s+levy|emt\s+levy)\b/i.test(text)) return 'fees';
  if (direction === 'in' && INCOME_PATTERN.test(text)) {
    // "Transfer from" is still money from a person/company, not salary unless the copy says so.
    if (!/\btransfer\s+from\b/i.test(text) || /\b(?:salary|payroll|dividend|interest|refund|cashback|bonus|reversal|stipend|allowance)\b/i.test(text)) {
      return 'income';
    }
  }
  if (/\b(?:owealth|auto[\s-]?save|autosave)\b/i.test(text)) return 'savings';
  const base = classifyDescription(text, direction);
  // "Transfer from" credits should stay in transfers (people/companies), except income keywords handled above.
  if (base === 'other' && direction === 'in' && INCOME_PATTERN.test(text)) return 'income';
  return base;
}

export function categoryLabel(key: CategoryKey): string {
  return CATEGORY_META[key]?.label ?? 'Everything else';
}

export function categoryShortLabel(key: CategoryKey): string {
  return CATEGORY_META[key]?.shortLabel ?? 'Other';
}

export function categoryColor(key: CategoryKey): string {
  return CATEGORY_META[key]?.color ?? '#B7B2A6';
}
