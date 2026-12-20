import { MASKED_AMOUNT, formatNaira, maskNairaText } from '../money';
import type { Analysis, RecipientBreakdown, ShareOptions, Statement } from '../types';

const PERSON_PLACEHOLDERS = ['A favourite person', 'A close friend', 'A family favourite', 'A familiar name', 'Someone special'];
const MERCHANT_PLACEHOLDERS = ['A regular spot', 'A familiar merchant', 'A favourite bill', 'A usual suspect', 'A repeat stop'];

export function recipientPlaceholder(person: RecipientBreakdown, index: number): string {
  const list = person.kind === 'person' ? PERSON_PLACEHOLDERS : MERCHANT_PLACEHOLDERS;
  return list[index] ?? (person.kind === 'person' ? 'Someone special' : 'A regular spot');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Replace recipient names, the account holder's name and Naira figures in
 * generated copy so sensitive shares can be masked consistently everywhere.
 */
export function maskCopy(text: string, statement: Statement, analysis: Analysis, options: ShareOptions): string {
  let output = options.hideAmounts ? maskNairaText(text) : text;
  if (!options.hideNames) return output;

  const replacements = new Map<string, string>();
  analysis.recipients.forEach((person, index) => {
    if (person.name) replacements.set(person.name, recipientPlaceholder(person, index));
  });
  if (analysis.biggest?.counterparty) {
    const key = analysis.biggest.counterparty;
    if (!replacements.has(key)) {
      replacements.set(key, analysis.biggest.direction === 'in' ? 'A client' : analysis.biggest.category === 'shopping' ? 'A favourite shop' : 'A regular spot');
    }
  }
  // Longest names first so "Ngozi Okonkwo" is replaced before a shorter overlap.
  const entries = [...replacements.entries()].sort((a, b) => b[0].length - a[0].length);
  for (const [name, placeholder] of entries) {
    output = output.replace(new RegExp(escapeRegExp(name), 'gi'), placeholder);
  }
  const first = statement.meta.firstName;
  if (first) output = output.replace(new RegExp(`\\b${escapeRegExp(first)}\\b`, 'gi'), 'You');
  return output;
}

export function shareAmount(value: number, options: ShareOptions, config?: { decimals?: 'auto' | 'always' | 'none'; sign?: boolean }): string {
  return options.hideAmounts ? MASKED_AMOUNT : formatNaira(value, config);
}

export function shareName(name: string, person: RecipientBreakdown | undefined, index: number, options: ShareOptions): string {
  if (!options.hideNames) return name;
  if (person) return recipientPlaceholder(person, index);
  return index === 0 ? 'A favourite person' : 'A familiar name';
}
