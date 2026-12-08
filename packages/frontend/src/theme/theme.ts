import {
  AUTO_THEME_ID,
  THEME_STATE_TYPE,
  THEME_TOKENS,
  findTheme,
  themeCssVariable,
  type Theme,
  type ThemeMode,
} from '@german-trainer/shared';
import { api } from '../services/api';

export const THEME_STORAGE_KEY = 'theme_id';
const LEGACY_DARK_MODE_KEY = 'dark_mode';

function readSystemMode(): ThemeMode {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function readSavedThemeId(): string {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (saved) return saved;
  const legacy = localStorage.getItem(LEGACY_DARK_MODE_KEY);
  if (legacy === 'true') return 'nacht';
  if (legacy === 'false') return 'papier';
  return AUTO_THEME_ID;
}

export function resolveTheme(themeId: string): Theme {
  return findTheme(themeId, readSystemMode());
}

export function applyTheme(themeId: string): Theme {
  const theme = resolveTheme(themeId);
  const root = document.documentElement;
  for (const token of THEME_TOKENS) {
    root.style.setProperty(themeCssVariable(token), theme.tokens[token]);
  }
  root.dataset.theme = theme.id;
  root.classList.toggle('dark', theme.mode === 'dark');
  root.style.colorScheme = theme.mode;
  return theme;
}

export function chooseTheme(themeId: string): Theme {
  localStorage.setItem(THEME_STORAGE_KEY, themeId);
  api.put(`/userstate/${THEME_STATE_TYPE}`, { themeId }).catch(() => {});
  return applyTheme(themeId);
}

export async function syncThemeFromCloud(): Promise<void> {
  try {
    const cloud = await api.get<{ themeId?: string } | null>(`/userstate/${THEME_STATE_TYPE}`);
    if (cloud?.themeId && cloud.themeId !== localStorage.getItem(THEME_STORAGE_KEY)) {
      localStorage.setItem(THEME_STORAGE_KEY, cloud.themeId);
      applyTheme(cloud.themeId);
    }
  } catch {
    return;
  }
}

export function watchSystemMode(): void {
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (readSavedThemeId() === AUTO_THEME_ID) applyTheme(AUTO_THEME_ID);
  });
}
