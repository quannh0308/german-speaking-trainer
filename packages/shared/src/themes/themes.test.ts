import { describe, expect, it } from 'vitest';
import { THEME_TOKENS, themeCssVariable } from '../model/theme';
import { NACHT, PAPIER, THEMES, findTheme } from './index';

describe('themes', () => {
  it('every theme defines exactly the theme tokens', () => {
    for (const theme of THEMES) {
      expect(Object.keys(theme.tokens).sort()).toEqual([...THEME_TOKENS].sort());
    }
  });

  it('every token value is a hex colour', () => {
    for (const theme of THEMES) {
      for (const value of Object.values(theme.tokens)) {
        expect(value).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  it('theme ids are unique', () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
  });

  it('falls back to the system mode default for unknown or auto ids', () => {
    expect(findTheme('auto', 'dark')).toBe(NACHT);
    expect(findTheme(undefined, 'light')).toBe(PAPIER);
    expect(findTheme('ostsee', 'dark').id).toBe('ostsee');
  });

  it('pins the CSS variable name format', () => {
    expect(themeCssVariable('surface-2')).toBe('--gt-surface-2');
  });
});
