import { describe, expect, it } from 'vitest';
import { THEME_TOKENS, themeCssVariable, type ThemePreference } from '../model/theme';
import {
  NACHT,
  OSTSEE_NACHT,
  PAPIER,
  SCHWARZWALD,
  THEMES,
  THEME_FAMILIES,
  WALD_TAG,
  parseThemePreference,
  resolveTheme,
  resolveThemeMode,
} from './index';

function at(time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(2026, 11, 8, hours, minutes);
}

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

  it('text on CEFR level chips, the accent and the page reads at WCAG AA (4.5:1)', () => {
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    for (const theme of THEMES) {
      const t = theme.tokens;
      const pairs: [string, string, string][] = [
        ['fg', t.fg, t.bg],
        ['fg on surface', t.fg, t.surface],
        ['accent-fg', t['accent-fg'], t.accent],
        ...(['level-a1', 'level-a2', 'level-b1', 'level-b2', 'level-c1', 'level-c2'] as const).map(
          (level): [string, string, string] => [level, t['level-fg'], t[level]],
        ),
      ];
      for (const [name, fg, bg] of pairs) {
        expect(contrast(fg, bg), `${theme.id} ${name}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('theme ids are unique', () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
  });

  it('pins the CSS variable name format', () => {
    expect(themeCssVariable('surface-2')).toBe('--gt-surface-2');
  });
});

describe('theme families', () => {
  it('every family pairs a light theme with a dark theme', () => {
    for (const family of THEME_FAMILIES) {
      expect(family.light.mode).toBe('light');
      expect(family.dark.mode).toBe('dark');
    }
  });

  it('family ids are unique and THEMES holds every family half', () => {
    expect(new Set(THEME_FAMILIES.map((f) => f.id)).size).toBe(THEME_FAMILIES.length);
    expect(THEMES).toHaveLength(THEME_FAMILIES.length * 2);
  });
});

describe('resolveThemeMode', () => {
  const noon = at('12:00');

  it('auto follows the system mode', () => {
    const pref: ThemePreference = { familyId: 'klassik', mode: 'auto' };
    expect(resolveThemeMode(pref, 'dark', noon)).toBe('dark');
    expect(resolveThemeMode(pref, 'light', noon)).toBe('light');
  });

  it('light and dark ignore the system mode', () => {
    expect(resolveThemeMode({ familyId: 'klassik', mode: 'light' }, 'dark', noon)).toBe('light');
    expect(resolveThemeMode({ familyId: 'klassik', mode: 'dark' }, 'light', noon)).toBe('dark');
  });

  it('schedule uses 07:00 / 19:00 by default', () => {
    const pref: ThemePreference = { familyId: 'klassik', mode: 'schedule' };
    expect(resolveThemeMode(pref, 'dark', at('06:59'))).toBe('dark');
    expect(resolveThemeMode(pref, 'dark', at('07:00'))).toBe('light');
    expect(resolveThemeMode(pref, 'dark', at('18:59'))).toBe('light');
    expect(resolveThemeMode(pref, 'light', at('19:00'))).toBe('dark');
    expect(resolveThemeMode(pref, 'light', at('00:30'))).toBe('dark');
  });

  it('schedule handles a light window that crosses midnight', () => {
    const pref: ThemePreference = { familyId: 'ostsee', mode: 'schedule', schedule: { lightFrom: '22:00', darkFrom: '06:00' } };
    expect(resolveThemeMode(pref, 'dark', at('23:00'))).toBe('light');
    expect(resolveThemeMode(pref, 'dark', at('02:00'))).toBe('light');
    expect(resolveThemeMode(pref, 'light', at('06:00'))).toBe('dark');
    expect(resolveThemeMode(pref, 'light', at('21:59'))).toBe('dark');
  });

  it('resolveTheme picks the family half for the mode', () => {
    expect(resolveTheme({ familyId: 'klassik', mode: 'auto' }, 'dark', noon)).toBe(NACHT);
    expect(resolveTheme({ familyId: 'ostsee', mode: 'dark' }, 'light', noon)).toBe(OSTSEE_NACHT);
    expect(resolveTheme({ familyId: 'schwarzwald', mode: 'light' }, 'dark', noon)).toBe(WALD_TAG);
    expect(resolveTheme({ familyId: 'unknown', mode: 'light' }, 'dark', noon)).toBe(PAPIER);
  });
});

describe('parseThemePreference', () => {
  it('maps legacy theme ids to a family and mode', () => {
    expect(parseThemePreference({ themeId: 'papier' })).toEqual({ familyId: 'klassik', mode: 'light' });
    expect(parseThemePreference({ themeId: 'nacht' })).toEqual({ familyId: 'klassik', mode: 'dark' });
    expect(parseThemePreference({ themeId: 'ostsee' })).toEqual({ familyId: 'ostsee', mode: 'light' });
    expect(parseThemePreference({ themeId: 'schwarzwald' })).toEqual({ familyId: 'schwarzwald', mode: 'dark' });
    expect(parseThemePreference({ themeId: 'auto' })).toEqual({ familyId: 'klassik', mode: 'auto' });
  });

  it('falls back to Klassik auto for unknown or malformed values', () => {
    const fallback = { familyId: 'klassik', mode: 'auto' };
    expect(parseThemePreference(null)).toEqual(fallback);
    expect(parseThemePreference('garbage')).toEqual(fallback);
    expect(parseThemePreference({ themeId: 'neon' })).toEqual(fallback);
    expect(parseThemePreference({ familyId: 'neon', mode: 'dark' })).toEqual(fallback);
  });

  it('keeps a valid preference and repairs a bad mode or schedule', () => {
    expect(parseThemePreference({ familyId: 'ostsee', mode: 'dark' })).toEqual({ familyId: 'ostsee', mode: 'dark' });
    expect(parseThemePreference({ familyId: 'ostsee', mode: 'sepia' })).toEqual({ familyId: 'ostsee', mode: 'auto' });
    expect(
      parseThemePreference({ familyId: 'schwarzwald', mode: 'schedule', schedule: { lightFrom: '08:15', darkFrom: '25:00' } }),
    ).toEqual({ familyId: 'schwarzwald', mode: 'schedule', schedule: { lightFrom: '08:15', darkFrom: '19:00' } });
    expect(parseThemePreference({ familyId: 'klassik', mode: 'schedule' })).toEqual({
      familyId: 'klassik',
      mode: 'schedule',
      schedule: { lightFrom: '07:00', darkFrom: '19:00' },
    });
  });

  it('keeps SCHWARZWALD as the dark half of its family', () => {
    expect(THEME_FAMILIES.find((f) => f.id === 'schwarzwald')?.dark).toBe(SCHWARZWALD);
  });
});
