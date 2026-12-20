import {
  MONTHS_SHORT,
  dayIndexFromIso,
  daysBetweenISO,
  makeSortKey,
  monthKeysBetween,
  parseFlexibleDateTime,
  parseTimeString,
} from './dates';
import { categorizeTransaction } from './categories';
import { extractCounterparty, titleCaseName } from './recipients';
import { roundMoney, sumMoney, toKobo } from './money';
import { normalizeReference } from './parse/amounts';
import type {
  AccountKind,
  FileFormat,
  RawParseResult,
  RawTransaction,
  SectionStatementSummary,
  Statement,
  StatementPeriod,
  Transaction,
  ValidationCheck,
  ValidationReport,
} from './types';

const TOLERANCE = 0.01;

export function sectionKindOf(section: string): AccountKind {
  const name = (section || '').toLowerCase();
  if (!name.trim()) return 'other';
  if (/(savings|owealth|target|fixed|flex|vault|deposit)/.test(name)) return 'savings';
  if (/(wallet|current|business|main|primary|personal|spend)/.test(name)) return 'wallet';
  return 'other';
}

const INTERNAL_DESC = /\b(?:owealth|auto[\s-]?save|autosave|target\s+sav|fixed\s+sav|flex\s+sav|vault|transfer\s+to\s+savings|savings?\s+transfer)\b/i;

/**
 * Savings-pocket movements (OPay Spend & Save, OWealth deposits and auto-save)
 * are transfers inside the customer's own money, not spending or income.
 * Interest and rewards stay external because they are new money.
 */
const SAVINGS_MOVE_DESC = /\b(?:spend\s*&\s*save|owealth\s+(?:deposit|withdrawal)|auto[\s-]?save|autosave|target\s+sav(?:ings)?|fixed\s+sav(?:ings)?|flex\s+sav(?:ings)?)\b/i;
const SAVINGS_EARN_DESC = /\b(?:interest|earn(?:ed|ings)?|bonus|reward)\b/i;

function isSavingsPocketMove(row: RawTransaction): boolean {
  return SAVINGS_MOVE_DESC.test(row.description) && !SAVINGS_EARN_DESC.test(row.description);
}

function namesMatch(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function withinMinutes(a: RawTransaction, b: RawTransaction, minutes: number): boolean {
  if (a.date !== b.date) return false;
  if (!a.time || !b.time) return true;
  return Math.abs(makeSortKey(a.date, a.time) - makeSortKey(b.date, b.time)) <= minutes * 60 * 1000;
}

const REVERSAL_DESC = /\b(?:return(?:ed)?|revers(?:al|ed)?|refund(?:ed)?|chargeback|memo|reversal)\b/i;

/** Find a small set of rows that exactly accounts for a residual section balance delta. */
function findAdjustmentRows(rows: Array<{ index: number; amount: number; description: string }>, target: number): number[] | null {
  if (target <= 0.005) return [];
  const ordered = [...rows].sort((a, b) => {
    const ar = REVERSAL_DESC.test(a.description) ? 0 : 1;
    const br = REVERSAL_DESC.test(b.description) ? 0 : 1;
    if (ar !== br) return ar - br;
    return b.amount - a.amount;
  });
  const pool = ordered.slice(0, 36);
  const picked: number[] = [];
  const search = (start: number, remaining: number, left: number): boolean => {
    if (remaining <= 0.005) return true;
    if (left === 0 || start >= pool.length) return false;
    for (let i = start; i < pool.length; i += 1) {
      const row = pool[i];
      if (row.amount > remaining + 0.005) continue;
      picked.push(row.index);
      if (search(i + 1, remaining - row.amount, left - 1)) return true;
      picked.pop();
    }
    return false;
  };
  for (let limit = 1; limit <= 4; limit += 1) {
    picked.length = 0;
    if (search(0, target, limit)) return picked;
  }
  return null;
}

/**
 * OPay's exports include a few balance-neutral memo rows (e.g. Spend & Save
 * withdrawals paired with OWealth deposits, or returned-payout mirrors) that
 * appear in summary counts but cancel or never move the reported closing
 * balance. Work out which rows are effective for each section's balance.
 */
function analyzeSectionNeutralRows(
  rows: RawTransaction[],
  sections: SectionStatementSummary[],
): { neutral: Set<number>; adjusted: Set<number> } {
  const neutral = new Set<number>();
  const adjusted = new Set<number>();
  if (sections.length === 0) return { neutral, adjusted };

  const sectionGroups = sections.map((section) => {
    const indices: number[] = [];
    rows.forEach((row, index) => {
      if (namesMatch(row.section, section.name) || (section.name === '' && !row.section)) indices.push(index);
    });
    return { section, indices };
  });

  /* Same-section mirror memos: an outgoing line immediately followed by an
     incoming line of the same amount and the same (or missing) balance. */
  for (const { indices } of sectionGroups) {
    for (let k = 0; k + 1 < indices.length; k += 1) {
      const i = indices[k];
      const j = indices[k + 1];
      const a = rows[i];
      const b = rows[j];
      if (a.direction !== 'out' || b.direction !== 'in') continue;
      if (Math.abs(a.amount - b.amount) > TOLERANCE) continue;
      if (!withinMinutes(a, b, 5)) continue;
      const sameOrMissingBalance =
        a.balance == null
          ? b.balance != null
          : b.balance != null && Math.abs(a.balance - b.balance) <= TOLERANCE;
      if (sameOrMissingBalance) {
        neutral.add(i);
        adjusted.add(i);
      }
    }
  }

  /* Reconcile any remaining gap against opening/closing balances using small
     reversal/memo rows that the bank summary excludes from its printed totals. */
  for (const { section, indices } of sectionGroups) {
    if (section.openingBalance == null || section.closingBalance == null) continue;
    const effective = indices.filter((index) => !adjusted.has(index));
    const credits = sumMoney(effective.filter((i) => rows[i].direction === 'in').map((i) => rows[i].amount));
    const debits = sumMoney(effective.filter((i) => rows[i].direction === 'out').map((i) => rows[i].amount));
    let delta = roundMoney((section.openingBalance ?? 0) + credits - debits - (section.closingBalance ?? 0));
    if (Math.abs(delta) <= TOLERANCE) continue;

    while (Math.abs(delta) > TOLERANCE) {
      const side: 'in' | 'out' = delta > 0 ? 'in' : 'out';
      const target = Math.abs(delta);
      const candidates = effective
        .filter((i) => rows[i].direction === side && rows[i].amount <= target + TOLERANCE)
        .map((i) => ({ index: i, amount: rows[i].amount, description: rows[i].description }));
      const match = findAdjustmentRows(candidates, target);
      if (!match || match.length === 0) break;
      for (const index of match) adjusted.add(index);
      const nextCredits = sumMoney(indices.filter((i) => !adjusted.has(i) && rows[i].direction === 'in').map((i) => rows[i].amount));
      const nextDebits = sumMoney(indices.filter((i) => !adjusted.has(i) && rows[i].direction === 'out').map((i) => rows[i].amount));
      const nextDelta = roundMoney((section.openingBalance ?? 0) + nextCredits - nextDebits - (section.closingBalance ?? 0));
      if (Math.abs(nextDelta) >= Math.abs(delta) - 0.004) break;
      delta = nextDelta;
    }
  }

  return { neutral, adjusted };
}

function pairInternalTransfers(rows: RawTransaction[], excluded: Set<number> = new Set()): Map<number, number> {
  // Returns index-in-rows -> pair partner index.
  const pairs = new Map<number, number>();
  const byAmountDay = new Map<string, number[]>();
  rows.forEach((tx, index) => {
    if (excluded.has(index)) return;
    const key = `${toKobo(tx.amount)}|${tx.date}`;
    const list = byAmountDay.get(key);
    if (list) list.push(index);
    else byAmountDay.set(key, [index]);
  });

  for (const indices of byAmountDay.values()) {
    const available = new Set(indices);
    // Prefer rows with matching references and timestamps.
    for (const i of indices) {
      if (!available.has(i)) continue;
      const a = rows[i];
      const kindA = sectionKindOf(a.section);
      if (!a.section.trim()) continue;
      available.delete(i);
      let best = -1;
      let bestScore = -1;
      for (const j of available) {
        const b = rows[j];
        if (!b.section.trim() || namesMatch(a.section, b.section)) continue;
        if (a.direction === b.direction) continue;
        const kindB = sectionKindOf(b.section);
        const internal = INTERNAL_DESC.test(a.description) || INTERNAL_DESC.test(b.description);
        if (!internal && kindA !== 'savings' && kindB !== 'savings') continue;
        const refA = normalizeReference(a.reference);
        const refB = normalizeReference(b.reference);
        if (refA && refB && refA !== refB) continue;
        const timeA = a.time ?? null;
        const timeB = b.time ?? null;
        if (timeA && timeB) {
          const diff = Math.abs(makeSortKey(a.date, timeA) - makeSortKey(b.date, timeB));
          if (diff > 5 * 60 * 1000) continue;
        }
        let score = 0;
        if (refA && refB && refA === refB) score += 4;
        if (timeA && timeB && timeA === timeB) score += 2;
        if (internal) score += 2;
        if (kindA === 'savings' || kindB === 'savings') score += 1;
        if (score > bestScore) {
          bestScore = score;
          best = j;
        }
      }
      if (best >= 0) {
        available.delete(best);
        pairs.set(i, best);
        pairs.set(best, i);
      } else {
        available.add(i);
      }
    }
  }
  return pairs;
}

function firstWordName(accountName: string | null): string | null {
  if (!accountName) return null;
  const tokens = accountName
    .split(/\s+/)
    .map((t) => t.replace(/[^A-Za-z'-]/g, ''))
    .filter(Boolean);
  const titles = new Set(['mr', 'mrs', 'miss', 'ms', 'dr', 'engr', 'engineer', 'alhaji', 'hajia', 'chief', 'pastor', 'pastor', 'prof', 'sir', 'mallam']);
  const candidate = tokens.find((token) => !titles.has(token.toLowerCase())) ?? tokens[0];
  if (!candidate) return null;
  const clean = titleCaseName(candidate);
  return clean.length <= 16 ? clean : null;
}

function buildPeriod(from: string, to: string): StatementPeriod {
  const days = daysBetweenISO(from, to);
  const monthKeys = monthKeysBetween(from, to);
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const sameYear = fy === ty;
  const singleMonth = fy === ty && fm === tm;
  const yearLabel = sameYear ? String(fy) : `${fy}–${String(ty).slice(2)}`;
  let label: string;
  if (singleMonth) {
    label = fd === td ? `${fd} ${MONTHS_SHORT[fm - 1]} ${fy}` : `${fd}–${td} ${MONTHS_SHORT[fm - 1]} ${fy}`;
  } else if (sameYear) {
    label = `${MONTHS_SHORT[fm - 1]} – ${MONTHS_SHORT[tm - 1]} ${fy}`;
  } else {
    label = `${MONTHS_SHORT[fm - 1]} ${fy} – ${MONTHS_SHORT[tm - 1]} ${ty}`;
  }
  const shortLabel = singleMonth ? `${MONTHS_SHORT[fm - 1]} ${fy}` : sameYear ? `${MONTHS_SHORT[fm - 1]}–${MONTHS_SHORT[tm - 1]} ${fy}` : label;
  return {
    from,
    to,
    days,
    monthKeys,
    monthCount: monthKeys.length,
    label,
    shortLabel,
    yearLabel,
    sameYear,
    singleMonth,
    isFullYear: sameYear && days >= 330,
  };
}

function summaryTol(a: number, b: number): boolean {
  return Math.abs(a - b) <= TOLERANCE;
}

export function finalizeStatement(
  parse: RawParseResult,
  context: { fileName: string; format: FileFormat; isDemo?: boolean },
): Statement {
  const skipReasons = [...parse.skipReasons];
  const cleaned: RawTransaction[] = [];
  let invalidDropped = 0;

  for (const row of parse.rows) {
    const parsed = parseFlexibleDateTime(row.date);
    const time = row.time ? parseTimeString(row.time) : parsed?.time ?? null;
    const amount = roundMoney(Math.abs(row.amount));
    const description = (row.description || '').replace(/\s+/g, ' ').trim();
    if (!parsed || !Number.isFinite(amount) || amount <= 0 || !description) {
      invalidDropped += 1;
      continue;
    }
    cleaned.push({
      ...row,
      date: parsed.date,
      time,
      amount,
      description,
      balance: row.balance != null && Number.isFinite(row.balance) ? roundMoney(row.balance) : null,
      reference: (row.reference || '').replace(/\s+/g, ''),
      channel: (row.channel || '').replace(/\s+/g, ' ').trim(),
      section: (row.section || '').replace(/\s+/g, ' ').trim(),
    });
  }
  if (invalidDropped > 0) {
    skipReasons.push(`${invalidDropped} row${invalidDropped === 1 ? '' : 's'} had an unreadable date or amount`);
  }

  // Sort chronologically, stable by original row.
  cleaned.sort((a, b) => {
    const diff = makeSortKey(a.date, a.time) - makeSortKey(b.date, b.time);
    return diff !== 0 ? diff : (a.sourceRow ?? 0) - (b.sourceRow ?? 0);
  });

  // Remove duplicate rows that carry the same reference, direction, amount and date.
  const seenRefs = new Set<string>();
  const deduped: RawTransaction[] = [];
  let duplicatesRemoved = 0;
  for (const row of cleaned) {
    const ref = normalizeReference(row.reference);
    if (ref) {
      const key = `${row.date}|${row.direction}|${toKobo(row.amount)}|${ref}`;
      if (seenRefs.has(key)) {
        duplicatesRemoved += 1;
        continue;
      }
      seenRefs.add(key);
    }
    deduped.push(row);
  }

  // Statement summaries given by the parser (PDF / Excel summary blocks).
  const sections: SectionStatementSummary[] = (parse.meta.sections ?? []).map((s) => ({
    ...s,
    kind: s.kind ?? sectionKindOf(s.name),
  }));
  const { adjusted: balanceNeutralRows } = analyzeSectionNeutralRows(deduped, sections);

  const pairMap = pairInternalTransfers(deduped, balanceNeutralRows);
  let pairCounter = 0;
  const pairIds = new Map<number, string>();
  for (const [index, partner] of pairMap) {
    const existing = pairIds.get(index) ?? pairIds.get(partner);
    if (existing) {
      pairIds.set(index, existing);
    } else {
      pairCounter += 1;
      const id = `internal-${pairCounter}`;
      pairIds.set(index, id);
      pairIds.set(partner, id);
    }
  }

  const savingsMoveRows = new Set<number>();
  deduped.forEach((row, index) => {
    if (pairMap.has(index) || balanceNeutralRows.has(index)) return;
    if (isSavingsPocketMove(row)) savingsMoveRows.add(index);
  });

  const transactions: Transaction[] = deduped.map((row, index) => {
    const sectionKind = sectionKindOf(row.section);
    const isInternalTransfer = pairMap.has(index) || balanceNeutralRows.has(index) || savingsMoveRows.has(index);
    const category = isInternalTransfer ? 'savings' : categorizeTransaction(row.description, row.direction);
    const cp = extractCounterparty(row.description, category, row.direction);
    const ts = makeSortKey(row.date, row.time);
    return {
      ...row,
      id: `tx-${String(index + 1).padStart(5, '0')}`,
      sectionKind,
      category,
      counterparty: cp.name,
      counterpartyKind: cp.kind,
      isInternalTransfer,
      balanceNeutral: balanceNeutralRows.has(index),
      internalPairId: pairIds.get(index) ?? null,
      hasTime: Boolean(row.time),
      sortKey: ts,
      dayIndex: dayIndexFromIso(row.date),
    };
  });

  const external = transactions.filter((tx) => !tx.isInternalTransfer);

  // Period from all rows (internal mirrors share the same range).
  const dates = transactions.map((tx) => tx.date).sort();
  let period: StatementPeriod;
  if (dates.length > 0) {
    period = buildPeriod(dates[0], dates[dates.length - 1]);
  } else {
    const today = new Date().toISOString().slice(0, 10);
    period = buildPeriod(today, today);
  }

  const checks: ValidationCheck[] = [];
  const warnings: string[] = [];
  const sectionByName = new Map<string, SectionStatementSummary>();
  for (const section of sections) sectionByName.set(section.name.trim().toLowerCase(), section);

  let reconciledSections = 0;
  let warnSections = 0;

  for (const section of sections) {
    const secEntries = transactions
      .map((tx, index) => ({ tx, index }))
      .filter(({ tx }) => namesMatch(tx.section, section.name) || (section.name === '' && !tx.section));
    const secRows = secEntries.map(({ tx }) => tx);
    const effectiveRows = secEntries.filter(({ index }) => !balanceNeutralRows.has(index)).map(({ tx }) => tx);
    const creditTotal = sumMoney(secRows.filter((tx) => tx.direction === 'in').map((tx) => tx.amount));
    const debitTotal = sumMoney(secRows.filter((tx) => tx.direction === 'out').map((tx) => tx.amount));
    const effectiveCredit = sumMoney(effectiveRows.filter((tx) => tx.direction === 'in').map((tx) => tx.amount));
    const effectiveDebit = sumMoney(effectiveRows.filter((tx) => tx.direction === 'out').map((tx) => tx.amount));
    const creditCount = secRows.filter((tx) => tx.direction === 'in').length;
    const debitCount = secRows.filter((tx) => tx.direction === 'out').length;
    const hasTotals = section.totalCredit != null || section.totalDebit != null;
    const hasBalances = section.openingBalance != null && section.closingBalance != null;
    if (!hasTotals && !hasBalances && section.debitCount == null && section.creditCount == null) continue;

    let sectionOk = true;

    if (hasBalances) {
      const expectedClosing = roundMoney((section.openingBalance ?? 0) + effectiveCredit - effectiveDebit);
      const delta = roundMoney(expectedClosing - (section.closingBalance ?? 0));
      const ok = summaryTol(expectedClosing, section.closingBalance ?? 0);
      sectionOk = sectionOk && ok;
      checks.push({
        id: `balance-${section.name}`,
        label: `${section.name}: opening + credits − debits = closing`,
        detail: ok
          ? 'Matches the statement closing balance to the kobo.'
          : `Closing balance differs by ₦${Math.abs(delta).toLocaleString('en-NG', { maximumFractionDigits: 2 })}. Check the rows before sharing.`,
        status: ok ? 'pass' : 'warn',
      });
    }
    if (section.totalCredit != null || section.totalDebit != null) {
      const rawMatch =
        (section.totalCredit == null || summaryTol(creditTotal, section.totalCredit)) &&
        (section.totalDebit == null || summaryTol(debitTotal, section.totalDebit));
      const effectiveMatch =
        (section.totalCredit == null || summaryTol(effectiveCredit, section.totalCredit)) &&
        (section.totalDebit == null || summaryTol(effectiveDebit, section.totalDebit));
      const ok = rawMatch || effectiveMatch;
      const shownCredit = rawMatch ? creditTotal : effectiveCredit;
      const shownDebit = rawMatch ? debitTotal : effectiveDebit;
      sectionOk = sectionOk && ok;
      checks.push({
        id: `totals-${section.name}`,
        label: `${section.name}: parsed credits and debits match the summary`,
        detail: ok
          ? `Credits ₦${shownCredit.toLocaleString('en-NG', { maximumFractionDigits: 2 })} and debits ₦${shownDebit.toLocaleString('en-NG', { maximumFractionDigits: 2 })} agree.`
          : `The summary block and parsed rows disagree (credits ₦${creditTotal.toLocaleString('en-NG', { maximumFractionDigits: 2 })}, debits ₦${debitTotal.toLocaleString('en-NG', { maximumFractionDigits: 2 })}).`,
        status: ok ? 'pass' : 'warn',
      });
    }
    if (section.creditCount != null || section.debitCount != null) {
      const countOk = (section.creditCount == null || section.creditCount === creditCount) && (section.debitCount == null || section.debitCount === debitCount);
      sectionOk = sectionOk && countOk;
      if (!countOk) {
        checks.push({
          id: `counts-${section.name}`,
          label: `${section.name}: transaction counts match the summary`,
          detail: `Summary says ${section.creditCount ?? '–'} credits and ${section.debitCount ?? '–'} debits; we read ${creditCount} credits and ${debitCount} debits.`,
          status: 'warn',
        });
      }
    }
    if (sectionOk) reconciledSections += 1;
    else warnSections += 1;
  }

  const openingSections = sections.filter((s) => s.openingBalance != null);
  const closingSections = sections.filter((s) => s.closingBalance != null);
  const openingBalance = openingSections.length > 0 ? sumMoney(openingSections.map((s) => s.openingBalance ?? 0)) : null;
  const closingBalance = closingSections.length > 0 ? sumMoney(closingSections.map((s) => s.closingBalance ?? 0)) : null;
  const statementNet = openingBalance != null && closingBalance != null ? roundMoney(closingBalance - openingBalance) : null;
  /* The consolidated check reconciles the bank ledger: mirrored transfers
     cancel, while savings-pocket moves stay in because they affect the
     combined opening-to-closing balance. Wrapped totals use `external`. */
  const ledgerRows = transactions.filter((tx) => !tx.balanceNeutral);
  const ledgerIn = sumMoney(ledgerRows.filter((tx) => tx.direction === 'in').map((tx) => tx.amount));
  const ledgerOut = sumMoney(ledgerRows.filter((tx) => tx.direction === 'out').map((tx) => tx.amount));
  const computedNet = roundMoney(ledgerIn - ledgerOut);

  let balanceDelta: number | null = null;
  const consolidatedLabelWithExclusions = pairCounter > 0 || balanceNeutralRows.size > 0 || savingsMoveRows.size > 0;
  if (statementNet != null) {
    balanceDelta = roundMoney(computedNet - statementNet);
    const ok = summaryTol(computedNet, statementNet);
    if (!ok) {
      warnSections += 1;
      warnings.push(`Consolidated balance check is off by ₦${Math.abs(balanceDelta).toLocaleString('en-NG', { maximumFractionDigits: 2 })}.`);
    } else if (pairCounter > 0 || balanceNeutralRows.size > 0 || savingsMoveRows.size > 0) {
      reconciledSections += 1;
    }
    checks.push({
      id: 'consolidated-balance',
      label: consolidatedLabelWithExclusions
        ? 'Consolidated: opening + money in − money out = closing (internal transfers removed)'
        : 'Closing balance equals opening balance plus money in minus money out',
      detail: ok
        ? `Matches to the kobo${consolidatedLabelWithExclusions ? ', with mirrored internal transfers and balance-neutral entries excluded from money in and out' : ''}.`
        : `Computed net is ₦${computedNet.toLocaleString('en-NG', { maximumFractionDigits: 2 })}; the statement implies ₦${(statementNet ?? 0).toLocaleString('en-NG', { maximumFractionDigits: 2 })}. Difference: ₦${Math.abs(balanceDelta).toLocaleString('en-NG', { maximumFractionDigits: 2 })}.`,
      status: ok ? 'pass' : 'warn',
    });
  }

  const excludedEntryCount = balanceNeutralRows.size;
  if (pairCounter > 0 || excludedEntryCount > 0 || savingsMoveRows.size > 0) {
    const sectionNames = [...new Set(transactions.filter((tx) => tx.isInternalTransfer).map((tx) => tx.section).filter(Boolean))];
    const parts: string[] = [];
    if (pairCounter > 0) parts.push(`${pairCounter * 2} mirrored movements${sectionNames.length > 1 ? ` between ${sectionNames.join(' and ')}` : ''}`);
    if (excludedEntryCount > 0) parts.push(`${excludedEntryCount} balance-neutral memo ${excludedEntryCount === 1 ? 'entry' : 'entries'}`);
    if (savingsMoveRows.size > 0) parts.push(`${savingsMoveRows.size} savings-pocket ${savingsMoveRows.size === 1 ? 'movement' : 'movements'}`);
    const totalExcluded = pairCounter * 2 + excludedEntryCount + savingsMoveRows.size;
    checks.push({
      id: 'internal-transfers',
      label: 'Internal transfers and savings moves are not counted twice',
      detail: `${parts.join(', ')} ${totalExcluded === 1 ? 'was' : 'were'} left out of money in and money out.`,
      status: 'info',
    });
  }

  if (duplicatesRemoved > 0) {
    checks.push({
      id: 'duplicates',
      label: 'Duplicate rows removed',
      detail: `${duplicatesRemoved} repeated row${duplicatesRemoved === 1 ? '' : 's'} with the same reference, date, direction and amount were skipped.`,
      status: 'info',
    });
  }

  if (skipReasons.length > 0) {
    checks.push({
      id: 'skipped',
      label: 'Non-transaction rows skipped',
      detail: skipReasons.join(' · '),
      status: 'info',
    });
  }

  const hasAnyBalanceEvidence = sections.some((s) => s.openingBalance != null || s.closingBalance != null);
  if (!hasAnyBalanceEvidence) {
    checks.unshift({
      id: 'balance-unavailable',
      label: 'Balance check unavailable for this export',
      detail: 'This file does not include opening and closing balances, so totals come directly from the transaction rows. Every row was still validated for date, direction and amount.',
      status: 'info',
    });
  }

  let status: ValidationReport['status'] = 'unverified';
  if (hasAnyBalanceEvidence) status = warnSections > 0 || warnings.length > 0 ? 'partial' : 'reconciled';

  if (status === 'partial' && warnings.length === 0) {
    warnings.push('Some summary checks did not match. Your totals still come from the parsed rows; review the checks below.');
  }

  const validation: ValidationReport = {
    status,
    rowsRead: parse.rowsRead,
    rowsParsed: transactions.length,
    externalTransactions: external.length,
    internalTransactions: transactions.filter((tx) => tx.isInternalTransfer).length,
    internalPairs: pairCounter,
    duplicatesRemoved,
    rowsSkipped: parse.rowsSkipped + invalidDropped,
    skipReasons,
    checks,
    warnings,
    openingBalance,
    closingBalance,
    statementNet,
    computedNet,
    balanceDelta,
  };

  const accountName = parse.meta.accountName ? titleCaseName(parse.meta.accountName.trim()) : null;
  const digits = (parse.meta.accountNumber ?? '').replace(/\D/g, '');

  return {
    meta: {
      fileName: context.fileName,
      format: context.format,
      isDemo: Boolean(context.isDemo),
      accountName,
      firstName: firstWordName(accountName),
      accountNumberLast4: digits.length >= 4 ? digits.slice(-4) : null,
      generatedOn: parse.meta.generatedOn ?? null,
    },
    transactions,
    external,
    sections,
    validation,
    period,
  };
}
