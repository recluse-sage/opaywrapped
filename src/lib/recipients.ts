import type { CategoryKey, CounterpartyKind, Direction } from './types';

const BRAND_CASING: Record<string, string> = {
  mtn: 'MTN',
  airtel: 'Airtel',
  glo: 'Glo',
  '9mobile': '9mobile',
  palmcredit: 'PalmCredit',
  'palm credit': 'PalmCredit',
  chowdeck: 'Chowdeck',
  uber: 'Uber',
  bolt: 'Bolt',
  indrive: 'inDrive',
  shoprite: 'Shoprite',
  ebeano: 'Ebeano',
  'prince ebeano': 'Prince Ebeano',
  ikedc: 'IKEDC',
  ekedc: 'EKEDC',
  aedc: 'AEDC',
  phed: 'PHED',
  ibedc: 'IBEDC',
  dstv: 'DStv',
  gotv: 'GOtv',
  startimes: 'StarTimes',
  netflix: 'Netflix',
  showmax: 'Showmax',
  spectranet: 'Spectranet',
  jumia: 'Jumia',
  konga: 'Konga',
  'chicken republic': 'Chicken Republic',
  'sweet sensation': 'Sweet Sensation',
  'tastee fried chicken': 'Tastee Fried Chicken',
  'the place': 'The Place',
  'domino\'s': 'Domino\'s',
  dominos: 'Domino\'s',
  'slot': 'Slot',
  'pointek': 'Pointek',
  'air peace': 'Air Peace',
  'sportybet': 'SportyBet',
  'bet9ja': 'Bet9ja',
  'betking': 'BetKing',
  'fairmoney': 'FairMoney',
  'newedge finance limited': 'NewEdge Finance Limited',
  'newedge': 'NewEdge',
  'filmhouse cinemas': 'Filmhouse Cinemas',
  'filmhouse': 'Filmhouse Cinemas',
  'uber eats': 'Uber Eats',
  'glovo': 'Glovo',
  'nnpc': 'NNPC',
  'mrs oil': 'MRS Oil',
  'swift networks': 'Swift Networks',
  'swift': 'Swift Networks',
  'mtn nigeria': 'MTN',
  'airtel nigeria': 'Airtel',
  'opay': 'OPay',
  'owealth': 'OWealth',
  'sporty bet': 'SportyBet',
};

const SMALL_WORDS = new Set(['and', 'of', 'the', 'for', 'at', 'in', 'on', 'to', 'a', 'an']);
const UPPER_KEEP = new Set(['PLC', 'LTD', 'LTD.', 'NPC', 'NNPC', 'MTN', 'OPAY', 'IKEDC', 'EKEDC', 'AEDC', 'PHED', 'IBEDC', 'DSTV', 'GOTV', 'HMO', 'NHIS', 'WAEC', 'JAMB']);

export function titleCaseName(name: string): string {
  const cleaned = name.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const known = BRAND_CASING[cleaned.toLowerCase()];
  if (known) return known;
  const letters = cleaned.replace(/[^A-Za-z]/g, '');
  const upperRatio = letters ? (letters.match(/[A-Z]/g)?.length ?? 0) / letters.length : 0;
  if (upperRatio < 0.7 && /[a-z]/.test(cleaned)) {
    // Already mixed-case; fix known brand tokens.
    return cleaned
      .split(' ')
      .map((word) => BRAND_CASING[word.toLowerCase()] ?? word)
      .join(' ');
  }
  return cleaned
    .split(' ')
    .map((word, index) => {
      const lower = word.toLowerCase();
      const stripped = lower.replace(/[^a-z]/g, '');
      if (BRAND_CASING[lower]) return BRAND_CASING[lower];
      if (BRAND_CASING[stripped] && word.length <= stripped.length + 2) return BRAND_CASING[stripped];
      if (UPPER_KEEP.has(word.toUpperCase())) return word.toUpperCase();
      if (index > 0 && SMALL_WORDS.has(lower)) return lower;
      // Handle hyphenated and apostrophe names.
      return word
        .split('-')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join('-');
    })
    .join(' ');
}

function stripNoise(raw: string): string {
  let name = raw
    .replace(/\s*[|•]\s*$/, '')
    .replace(/^(?:nip|nip transfer|bank transfer|mobile transfer|opay|transfer)\s*[:\-]\s*/i, '')
    .replace(/\s*\([^)]*(?:ref|trx|txn|session)[^)]*\)\s*$/i, '')
    .replace(/\s+\b\d{6,}\b.*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  name = name.replace(/[|,;\-]+$/, '').trim();
  return name;
}

function cleanCounterpartyName(raw: string): string {
  let name = stripNoise(raw);
  if (!name) return '';
  // Cut very long reference-like strings at a sensible boundary.
  const brandHit = Object.keys(BRAND_CASING)
    .sort((a, b) => b.length - a.length)
    .find((brand) => new RegExp(`^${escapeRegExp(brand)}\\b`, 'i').test(name));
  if (brandHit) {
    const rest = name.slice(brandHit.length);
    if (/^[A-Za-z0-9]{10,}$/.test(rest) || /^AT\d/i.test(rest)) {
      name = name.slice(0, brandHit.length);
    }
  }
  if (name.length > 42) {
    const cut = name.slice(0, 42);
    const lastSpace = cut.lastIndexOf(' ');
    name = (lastSpace > 20 ? cut.slice(0, lastSpace) : cut).trim();
  }
  const titled = titleCaseName(name);
  const known = BRAND_CASING[titled.toLowerCase()];
  return known ?? titled;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function knownProvider(text: string): string | null {
  const checks: Array<[RegExp, string]> = [
    [/\bmtn\b/i, 'MTN'],
    [/\bairtel\b/i, 'Airtel'],
    [/\bglo\b/i, 'Glo'],
    [/\b9mobile\b/i, '9mobile'],
    [/\bikedc\b/i, 'IKEDC'],
    [/\bekedc\b/i, 'EKEDC'],
    [/\baedc\b/i, 'AEDC'],
    [/\bphed\b/i, 'PHED'],
    [/\bibedc\b/i, 'IBEDC'],
    [/\bkedco\b/i, 'KEDCO'],
    [/\bkaedco\b/i, 'KAEDCO'],
    [/\bdstv\b/i, 'DStv'],
    [/\bgotv\b/i, 'GOtv'],
    [/\bstartimes\b/i, 'StarTimes'],
    [/\bnetflix\b/i, 'Netflix'],
    [/\bshowmax\b/i, 'Showmax'],
    [/\bspectranet\b/i, 'Spectranet'],
    [/\bsmile\b/i, 'Smile'],
    [/\bswift\s+networks?\b/i, 'Swift Networks'],
    [/\bstarlink\b/i, 'Starlink'],
    [/\bipnx\b/i, 'ipNX'],
    [/\bchicken\s+republic\b/i, 'Chicken Republic'],
    [/\bshoprite\b/i, 'Shoprite'],
    [/\bebeano\b/i, 'Ebeano'],
    [/\bchowdeck\b/i, 'Chowdeck'],
    [/\bdomino'?s\b/i, 'Domino\'s'],
    [/\bpalmcredit|palm\s*credit\b/i, 'PalmCredit'],
    [/\bfairmoney\b/i, 'FairMoney'],
    [/\bsportybet\b/i, 'SportyBet'],
    [/\bbet9ja\b/i, 'Bet9ja'],
    [/\bslot(?:\s+systems)?\b/i, 'Slot'],
    [/\bpointek\b/i, 'Pointek'],
    [/\bjumia\b/i, 'Jumia'],
    [/\bkonga\b/i, 'Konga'],
    [/\buber\b/i, 'Uber'],
    [/\bbolt\b/i, 'Bolt'],
    [/\bindrive\b/i, 'inDrive'],
    [/\bair\s+peace\b/i, 'Air Peace'],
    [/\bfilmhouse\b/i, 'Filmhouse Cinemas'],
    [/\bnewedge\s+finance(?:\s+limited)?\b/i, 'NewEdge Finance Limited'],
    [/\bglovo\b/i, 'Glovo'],
    [/\bnnpc\b/i, 'NNPC'],
  ];
  for (const [pattern, label] of checks) {
    if (pattern.test(text)) return label;
  }
  return null;
}

export function canonicalFeeLabel(description: string): string {
  const text = description.toLowerCase();
  if (/ussd/.test(text)) return 'USSD charges';
  if (/electronic money transfer levy|emt levy|stamp duty/.test(text)) return 'Transfer levy';
  if (/sms/.test(text)) return 'SMS alerts';
  if (/card maintenance|card fee|annual fee/.test(text)) return 'Card fees';
  if (/commission/.test(text)) return 'Commissions';
  if (/\bvat\b|value added tax/.test(text)) return 'VAT';
  if (/maintenance|monthly|account fee/.test(text)) return 'Account maintenance';
  if (/transfer.*(?:fee|charge)|(?:fee|charge).*transfer/.test(text)) return 'Transfer fees';
  if (/withdrawal/.test(text)) return 'Withdrawal fees';
  if (/airtime|data|recharge/.test(text)) return 'Airtime charges';
  if (/bill|cable|electric|tv/.test(text)) return 'Bill charges';
  return 'Other charges';
}

export interface CounterpartyInfo {
  name: string;
  kind: CounterpartyKind;
}

/** Derive a readable counterparty and kind from an OPay-style narration. */
export function extractCounterparty(
  description: string,
  category: CategoryKey,
  direction: Direction,
): CounterpartyInfo {
  const text = (description || '').replace(/\s+/g, ' ').trim();
  void direction;

  if (category === 'fees') {
    return { name: canonicalFeeLabel(text), kind: 'fee' };
  }
  if (category === 'savings') {
    return { name: /owealth/i.test(text) ? 'OWealth' : 'Savings', kind: 'savings' };
  }

  // Transfers: "Transfer to NAME | Bank | Account" / "Transfer from NAME | Bank"
  let m = text.match(/^(?:transfer\s+to|sent\s+to|debit\s+to|outward\s+transfer\s+to|payment\s+to)\s+(.+)$/i);
  if (m) {
    const parts = m[1].split(/\s*[|]\s*/).map((p) => p.trim()).filter(Boolean);
    let candidate = parts[0] ?? '';
    if (/^(?:bank|other\s+bank|opay|wallet)$/i.test(candidate) && parts[1]) candidate = parts[1];
    const name = cleanCounterpartyName(candidate);
    const kind: CounterpartyKind = category === 'transfers' || category === 'other' ? 'person' : 'merchant';
    if (name) return { name, kind };
  }
  m = text.match(/^(?:transfer\s+from|received\s+from|credit\s+from|inward\s+transfer\s+from|sent\s+from)\s+(.+)$/i);
  if (m) {
    const parts = m[1].split(/\s*[|]\s*/).map((p) => p.trim()).filter(Boolean);
    let candidate = parts[0] ?? '';
    if (/^(?:nip|bank|other\s+bank|opay|wallet)$/i.test(candidate) && parts[1]) candidate = parts[1];
    const name = cleanCounterpartyName(candidate);
    const kind: CounterpartyKind = category === 'transfers' || category === 'other' ? 'person' : 'merchant';
    if (name) return { name, kind };
  }

  // Card / POS / merchant payments: "OPay Card Payment | Merchant"
  m = text.match(/^(?:opay\s+card\s+payment|card\s+payment|pos\s+(?:payment|purchase)|card\s+(?:purchase|payment)|merchant\s+payment|web\s+payment)\s*[|:\-]\s*(.+)$/i);
  if (m) {
    const parts = m[1].split(/\s*[|]\s*/).map((p) => p.trim()).filter(Boolean);
    const provider = knownProvider(parts[0] || '');
    const name = provider ?? cleanCounterpartyName(parts[0] ?? '');
    if (name) return { name, kind: category === 'transfers' ? 'person' : 'merchant' };
  }

  // Airtime / data / bill payments where the provider follows a pipe or sits in the narration.
  if (category === 'airtime' || category === 'bills') {
    const provider = knownProvider(text);
    if (provider) return { name: provider, kind: 'merchant' };
    const pipe = text.split(/\s*[|]\s*/).map((p) => p.trim()).filter(Boolean);
    if (pipe.length > 1) {
      const candidate = cleanCounterpartyName(pipe[pipe.length - 1]);
      if (candidate) return { name: candidate, kind: 'merchant' };
    }
    if (/\bairtime\b|\bdata\b/i.test(text)) return { name: 'Airtime & data', kind: 'merchant' };
    if (/\bbill\b/i.test(text)) return { name: 'Bills', kind: 'merchant' };
  }

  const provider = knownProvider(text);
  if (provider) return { name: provider, kind: category === 'loans' ? 'merchant' : 'merchant' };

  // Generic fallbacks: text after a pipe, otherwise the cleaned narration.
  const pipe = text.split(/\s*[|]\s*/).map((p) => p.trim()).filter(Boolean);
  if (pipe.length > 1) {
    const candidate = cleanCounterpartyName(pipe[1]);
    if (candidate) return { name: candidate, kind: category === 'transfers' ? 'person' : 'merchant' };
  }
  if (category === 'income') {
    const label = /\binterest\b/i.test(text)
      ? 'OWealth interest'
      : /\bsalary|payroll\b/i.test(text)
        ? 'Salary'
        : /\brefund|reversal|cashback|chargeback\b/i.test(text)
          ? 'Refund & cashback'
          : /\bbonus\b/i.test(text)
            ? 'Bonus'
            : 'Other income';
    return { name: label, kind: 'other' };
  }
  const fallback = cleanCounterpartyName(text.replace(/^(?:opay|payment|purchase|debit|credit|web|mobile|ussd)\s+/i, ''));
  return { name: fallback || 'Unnamed transaction', kind: 'other' };
}

export function counterpartyKindForCategory(category: CategoryKey, fallback: CounterpartyKind): CounterpartyKind {
  if (category === 'fees') return 'fee';
  if (category === 'savings') return 'savings';
  return fallback;
}
