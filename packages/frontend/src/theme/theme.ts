import {
  THEME_STATE_TYPE,
  THEME_TOKENS,
  parseThemePreference,
  resolveTheme,
  themeCssVariable,
  type Theme,
  type ThemeMode,
  type ThemePreference,
} from '@german-trainer/shared';
import { api } from '../services/api';

export const THEME_PREFERENCE_KEY = 'theme_pref';
const LEGACY_THEME_ID_KEY = 'theme_id';
const LEGACY_DARK_MODE_KEY = 'dark_mode';
const SCHEDULE_CHECK_MS = 60_000;

let appliedThemeId: string | null = null;

function readSystemMode(): ThemeMode {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function migrateLegacyPreference(): ThemePreference {
  const themeId = localStorage.getItem(LEGACY_THEME_ID_KEY);
  const darkMode = localStorage.getItem(LEGACY_DARK_MODE_KEY);
  const legacyId = themeId ?? (darkMode === 'true' ? 'nacht' : darkMode === 'false' ? 'papier' : 'auto');
  const pref = parseThemePreference({ themeId: legacyId });
  localStorage.setItem(THEME_PREFERENCE_KEY, JSON.stringify(pref));
  localStorage.removeItem(LEGACY_THEME_ID_KEY);
  localStorage.removeItem(LEGACY_DARK_MODE_KEY);
  return pref;
}

export function readThemePreference(): ThemePreference {
  const saved = localStorage.getItem(THEME_PREFERENCE_KEY);
  if (!saved) return migrateLegacyPreference();
  try {
    return parseThemePreference(JSON.parse(saved));
  } catch {
    return parseThemePreference(null);
  }
}

function writeTheme(theme: Theme): void {
  const root = document.documentElement;
  for (const token of THEME_TOKENS) {
    root.style.setProperty(themeCssVariable(token), theme.tokens[token]);
  }
  root.style.backgroundColor = theme.tokens.bg;
  root.dataset.theme = theme.id;
  root.classList.toggle('dark', theme.mode === 'dark');
  root.style.colorScheme = theme.mode;
  appliedThemeId = theme.id;
}

export function applyThemePreference(pref: ThemePreference): Theme {
  const theme = resolveTheme(pref, readSystemMode(), new Date());
  writeTheme(theme);
  return theme;
}

function reapplyIfChanged(): void {
  const theme = resolveTheme(readThemePreference(), readSystemMode(), new Date());
  if (theme.id !== appliedThemeId) writeTheme(theme);
}

export function chooseThemePreference(pref: ThemePreference): Theme {
  localStorage.setItem(THEME_PREFERENCE_KEY, JSON.stringify(pref));
  api.put(`/userstate/${THEME_STATE_TYPE}`, pref).catch(() => {});
  return applyThemePreference(pref);
}

export async function syncThemeFromCloud(): Promise<void> {
  try {
    const cloud = await api.get<unknown>(`/userstate/${THEME_STATE_TYPE}`);
    if (!cloud) return;
    const pref = parseThemePreference(cloud);
    if (JSON.stringify(pref) !== JSON.stringify(readThemePreference())) {
      localStorage.setItem(THEME_PREFERENCE_KEY, JSON.stringify(pref));
      applyThemePreference(pref);
      window.dispatchEvent(new CustomEvent('theme-preference-change'));
    }
  } catch {
    return;
  }
}

export function watchThemeChanges(): void {
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', reapplyIfChanged);
  window.setInterval(reapplyIfChanged, SCHEDULE_CHECK_MS);
}
