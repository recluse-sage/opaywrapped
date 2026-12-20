import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, EDITION_THEMES, getTheme, isThemeId, loadStoredTheme } from './themes';

describe('edition palettes', () => {
  it('ships five well-named themes with distinct ids and names', () => {
    expect(EDITION_THEMES).toHaveLength(5);
    const ids = EDITION_THEMES.map((theme) => theme.id);
    const names = EDITION_THEMES.map((theme) => theme.name);
    expect(new Set(ids).size).toBe(5);
    expect(new Set(names).size).toBe(5);
    expect(names).toEqual(['Midnight Ledger', 'Mint Condition', 'Gold Standard', 'Sunday Best', 'After Hours']);
  });

  it('gives every theme a descriptive tagline and a four-colour swatch strip', () => {
    for (const theme of EDITION_THEMES) {
      expect(theme.tagline.length).toBeGreaterThan(16);
      expect(theme.swatches).toHaveLength(4);
      for (const color of theme.swatches) {
        expect(color).toMatch(/^#[0-9a-f]{6}$/i);
      }
      expect(new Set(theme.swatches).size).toBe(4);
    }
  });

  it('keeps OPay indigo and mint as the default theme', () => {
    const defaultTheme = getTheme(DEFAULT_THEME);
    expect(defaultTheme.name).toBe('Midnight Ledger');
    expect(defaultTheme.swatches).toContain('#1DCF9F');
    expect(defaultTheme.swatches).toContain('#110833');
  });

  it('validates stored theme ids and falls back safely without browser storage', () => {
    expect(isThemeId('sunday-best')).toBe(true);
    expect(isThemeId('neon-unicorn')).toBe(false);
    expect(isThemeId(null)).toBe(false);
    expect(getTheme('not-a-theme' as never).id).toBe(DEFAULT_THEME);
    // Node test environment has no localStorage — must fall back, never throw.
    expect(loadStoredTheme()).toBe(DEFAULT_THEME);
  });
});
