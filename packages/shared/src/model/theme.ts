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

export const AUTO_THEME_ID = 'auto';

/** The /userstate/<type> key the chosen theme id is stored under. */
export const THEME_STATE_TYPE = 'theme' as const;

export function themeCssVariable(token: ThemeToken): string {
  return `--gt-${token}`;
}
