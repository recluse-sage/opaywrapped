/**
 * Edition palettes for the Wrapped story and summary.
 *
 * Each theme is a coherent remap of the site's colour tokens (see
 * src/styles/themes.css) so every chapter — paper, indigo, mint, gold — keeps
 * its contrast and composition while taking on a new colour story.
 * Share cards and the recap PDF keep the official OPay edition palette.
 */
export type ThemeId = 'midnight-ledger' | 'mint-condition' | 'gold-standard' | 'sunday-best' | 'after-hours';

export interface EditionTheme {
  id: ThemeId;
  name: string;
  tagline: string;
  /** Swatch strip for pickers: dark field, primary accent, gold, paper. */
  swatches: [string, string, string, string];
}

export const EDITION_THEMES: EditionTheme[] = [
  {
    id: 'midnight-ledger',
    name: 'Midnight Ledger',
    tagline: 'OPay indigo, mint marks, gold tape.',
    swatches: ['#110833', '#1DCF9F', '#F4C95D', '#F3F1E9'],
  },
  {
    id: 'mint-condition',
    name: 'Mint Condition',
    tagline: 'Pine darks, fresh mint, butter highlights.',
    swatches: ['#062B25', '#2BE0B2', '#F6C453', '#EFF7F1'],
  },
  {
    id: 'gold-standard',
    name: 'Gold Standard',
    tagline: 'Espresso ink, warm gold, emerald receipts.',
    swatches: ['#1E1208', '#1FAD84', '#F4C95D', '#FBF4E4'],
  },
  {
    id: 'sunday-best',
    name: 'Sunday Best',
    tagline: 'Cream paper, coral stamps, indigo ink.',
    swatches: ['#181033', '#EF6A4C', '#F4C95D', '#FAF3EC'],
  },
  {
    id: 'after-hours',
    name: 'After Hours',
    tagline: 'Graphite night, neon mint, cream type.',
    swatches: ['#121114', '#5AF5D0', '#F4C95D', '#F3F1EC'],
  },
];

export const DEFAULT_THEME: ThemeId = 'midnight-ledger';

/** Non-sensitive preference only — statement data is never stored. */
const STORAGE_KEY = 'opay-wrapped:edition-palette';

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && EDITION_THEMES.some((theme) => theme.id === value);
}

export function getTheme(id: ThemeId): EditionTheme {
  return EDITION_THEMES.find((theme) => theme.id === id) ?? EDITION_THEMES[0];
}

export function loadStoredTheme(): ThemeId {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isThemeId(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function storeTheme(id: ThemeId): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Storage can be blocked (private mode, file://) — the theme still applies for this visit.
  }
}
