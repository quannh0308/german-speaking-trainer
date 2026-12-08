export const THEME_TOKENS = [
  'bg',
  'surface',
  'surface-2',
  'surface-3',
  'border',
  'border-strong',
  'fg',
  'fg-muted',
  'fg-subtle',
  'accent',
  'accent-strong',
  'accent-soft',
  'accent-fg',
  'nav-bg',
  'nav-fg',
  'success',
  'success-strong',
  'success-soft',
  'warning',
  'warning-strong',
  'warning-soft',
  'danger',
  'danger-strong',
  'danger-soft',
  'info',
  'info-strong',
  'info-soft',
  'level-a1',
  'level-a2',
  'level-b1',
  'level-b2',
  'level-c1',
  'level-c2',
  'level-fg',
] as const;
export type ThemeToken = (typeof THEME_TOKENS)[number];

export type ThemeMode = 'light' | 'dark';

export interface Theme {
  id: string;
  name: string;
  mode: ThemeMode;
  tokens: Record<ThemeToken, string>;
}

export interface ThemeFamily {
  id: string;
  name: string;
  light: Theme;
  dark: Theme;
}

export type ThemePreferenceMode = 'auto' | 'light' | 'dark' | 'schedule';

export interface ThemeSchedule {
  lightFrom: string;
  darkFrom: string;
}

export interface ThemePreference {
  familyId: string;
  mode: ThemePreferenceMode;
  schedule?: ThemeSchedule;
}

export const THEME_PREFERENCE_MODES: readonly ThemePreferenceMode[] = ['auto', 'light', 'dark', 'schedule'];

export const DEFAULT_THEME_SCHEDULE: ThemeSchedule = { lightFrom: '07:00', darkFrom: '19:00' };

/** The /userstate/<type> key the theme preference is stored under. */
export const THEME_STATE_TYPE = 'theme' as const;

export function themeCssVariable(token: ThemeToken): string {
  return `--gt-${token}`;
}
