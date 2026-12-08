import {
  DEFAULT_THEME_SCHEDULE,
  THEME_PREFERENCE_MODES,
  type Theme,
  type ThemeFamily,
  type ThemeMode,
  type ThemePreference,
  type ThemePreferenceMode,
  type ThemeSchedule,
} from '../model/theme';

export const PAPIER: Theme = {
  id: 'papier',
  name: 'Papier',
  mode: 'light',
  tokens: {
    bg: '#f7f4ee',
    surface: '#ffffff',
    'surface-2': '#f1ece3',
    'surface-3': '#e6dfd3',
    border: '#e2d9ca',
    'border-strong': '#c9bca8',
    fg: '#2b2520',
    'fg-muted': '#5a5047',
    'fg-subtle': '#8a7f73',
    accent: '#c2410c',
    'accent-strong': '#9a3412',
    'accent-soft': '#fde9dc',
    'accent-fg': '#ffffff',
    'nav-bg': '#2b2520',
    'nav-fg': '#f7f4ee',
    success: '#2f8f5b',
    'success-strong': '#1f6b42',
    'success-soft': '#e2f3e8',
    warning: '#c48a00',
    'warning-strong': '#8a5a00',
    'warning-soft': '#fbf0cf',
    danger: '#c53b4b',
    'danger-strong': '#962634',
    'danger-soft': '#fbe3e6',
    info: '#2f6fb0',
    'info-strong': '#1f4f82',
    'info-soft': '#e2edf8',
    'level-a1': '#2e7d50',
    'level-a2': '#5a7d1c',
    'level-b1': '#8a6400',
    'level-b2': '#ad4c0e',
    'level-c1': '#c9444f',
    'level-c2': '#8e44ad',
    'level-fg': '#ffffff',
  },
};

export const NACHT: Theme = {
  id: 'nacht',
  name: 'Nacht',
  mode: 'dark',
  tokens: {
    bg: '#0f1320',
    surface: '#1a2033',
    'surface-2': '#232a40',
    'surface-3': '#2c3450',
    border: '#2f3756',
    'border-strong': '#46507a',
    fg: '#e8eaf2',
    'fg-muted': '#c3c8da',
    'fg-subtle': '#8f97b3',
    accent: '#6d5ef5',
    'accent-strong': '#5a4ae0',
    'accent-soft': '#2a2752',
    'accent-fg': '#ffffff',
    'nav-bg': '#151a2b',
    'nav-fg': '#e8eaf2',
    success: '#4cc38a',
    'success-strong': '#7fe0b0',
    'success-soft': '#173a2c',
    warning: '#e0b84a',
    'warning-strong': '#f2d68a',
    'warning-soft': '#3a3118',
    danger: '#ef6b78',
    'danger-strong': '#f7a1aa',
    'danger-soft': '#3d1d25',
    info: '#5fa8ef',
    'info-strong': '#9ccbf7',
    'info-soft': '#182c45',
    'level-a1': '#5fd89a',
    'level-a2': '#b4e36b',
    'level-b1': '#f2d36b',
    'level-b2': '#f2a86b',
    'level-c1': '#f2786b',
    'level-c2': '#c08cf2',
    'level-fg': '#0f1320',
  },
};

export const OSTSEE: Theme = {
  id: 'ostsee',
  name: 'Ostsee',
  mode: 'light',
  tokens: {
    bg: '#eef6f8',
    surface: '#ffffff',
    'surface-2': '#e2f0f3',
    'surface-3': '#cfe5ea',
    border: '#c6dde3',
    'border-strong': '#9fc2cb',
    fg: '#13323c',
    'fg-muted': '#355a66',
    'fg-subtle': '#5f8290',
    accent: '#0e7c86',
    'accent-strong': '#0a5f67',
    'accent-soft': '#d4eef0',
    'accent-fg': '#ffffff',
    'nav-bg': '#0e4f5a',
    'nav-fg': '#eef6f8',
    success: '#2e9e6f',
    'success-strong': '#1d7350',
    'success-soft': '#dcf2e8',
    warning: '#b98600',
    'warning-strong': '#7f5c00',
    'warning-soft': '#f8eecb',
    danger: '#c23b4f',
    'danger-strong': '#8f2536',
    'danger-soft': '#f8e0e4',
    info: '#2b6cb0',
    'info-strong': '#1d4c7e',
    'info-soft': '#dfeaf7',
    'level-a1': '#1e7a52',
    'level-a2': '#4c7a22',
    'level-b1': '#866100',
    'level-b2': '#a84a10',
    'level-c1': '#c23b4f',
    'level-c2': '#6c3fb0',
    'level-fg': '#ffffff',
  },
};

export const SCHWARZWALD: Theme = {
  id: 'schwarzwald',
  name: 'Schwarzwald',
  mode: 'dark',
  tokens: {
    bg: '#101a14',
    surface: '#18251d',
    'surface-2': '#213127',
    'surface-3': '#2a3d31',
    border: '#2c4134',
    'border-strong': '#466454',
    fg: '#e6efe8',
    'fg-muted': '#c2d1c6',
    'fg-subtle': '#8ea597',
    accent: '#c9932f',
    'accent-strong': '#a87818',
    'accent-soft': '#3a3019',
    'accent-fg': '#101a14',
    'nav-bg': '#0c140f',
    'nav-fg': '#e6efe8',
    success: '#5cc98d',
    'success-strong': '#9ae3bb',
    'success-soft': '#173527',
    warning: '#e3bd55',
    'warning-strong': '#f2d98f',
    'warning-soft': '#3a321a',
    danger: '#ee7f6f',
    'danger-strong': '#f6b0a6',
    'danger-soft': '#3d201c',
    info: '#69aee0',
    'info-strong': '#a6d0ef',
    'info-soft': '#183044',
    'level-a1': '#6fd39a',
    'level-a2': '#b8dc6a',
    'level-b1': '#f0d070',
    'level-b2': '#f0a860',
    'level-c1': '#ee7f6f',
    'level-c2': '#c69be8',
    'level-fg': '#101a14',
  },
};

export const OSTSEE_NACHT: Theme = {
  id: 'ostsee-nacht',
  name: 'Ostsee Nacht',
  mode: 'dark',
  tokens: {
    bg: '#0a1a21',
    surface: '#10252e',
    'surface-2': '#16303b',
    'surface-3': '#1d3b48',
    border: '#22414d',
    'border-strong': '#37606e',
    fg: '#e2f1f4',
    'fg-muted': '#b5d0d7',
    'fg-subtle': '#7fa3ad',
    accent: '#2bb3bd',
    'accent-strong': '#62d0d8',
    'accent-soft': '#123a43',
    'accent-fg': '#061a20',
    'nav-bg': '#07141a',
    'nav-fg': '#e2f1f4',
    success: '#4cc796',
    'success-strong': '#8fe3c0',
    'success-soft': '#133429',
    warning: '#e2bb4f',
    'warning-strong': '#f2d88d',
    'warning-soft': '#35301a',
    danger: '#ef7484',
    'danger-strong': '#f7a8b2',
    'danger-soft': '#3b1e27',
    info: '#5eaaf0',
    'info-strong': '#9fcdf7',
    'info-soft': '#152f49',
    'level-a1': '#5fd4a0',
    'level-a2': '#a8dd6d',
    'level-b1': '#efd06a',
    'level-b2': '#f2a66a',
    'level-c1': '#f2858c',
    'level-c2': '#b9a0f2',
    'level-fg': '#0a1a21',
  },
};

export const WALD_TAG: Theme = {
  id: 'wald-tag',
  name: 'Wald Tag',
  mode: 'light',
  tokens: {
    bg: '#f5f2e6',
    surface: '#fffdf7',
    'surface-2': '#edefdf',
    'surface-3': '#e0e5cd',
    border: '#d8dbc3',
    'border-strong': '#b1ba96',
    fg: '#1d2a1f',
    'fg-muted': '#435441',
    'fg-subtle': '#6b7a63',
    accent: '#9a580b',
    'accent-strong': '#774306',
    'accent-soft': '#f6e6c6',
    'accent-fg': '#ffffff',
    'nav-bg': '#1e3d2b',
    'nav-fg': '#f5f2e6',
    success: '#2f8650',
    'success-strong': '#1d5f36',
    'success-soft': '#e0efd9',
    warning: '#a87600',
    'warning-strong': '#765300',
    'warning-soft': '#f6ebc6',
    danger: '#b73a30',
    'danger-strong': '#88261f',
    'danger-soft': '#f8e1db',
    info: '#2f6c9c',
    'info-strong': '#1e4d72',
    'info-soft': '#dee9f2',
    'level-a1': '#2d7a4c',
    'level-a2': '#567a1c',
    'level-b1': '#876600',
    'level-b2': '#ac5218',
    'level-c1': '#b0383a',
    'level-c2': '#7a3f9e',
    'level-fg': '#ffffff',
  },
};

export const THEME_FAMILIES: readonly ThemeFamily[] = [
  { id: 'klassik', name: 'Klassik', light: PAPIER, dark: NACHT },
  { id: 'ostsee', name: 'Ostsee', light: OSTSEE, dark: OSTSEE_NACHT },
  { id: 'schwarzwald', name: 'Schwarzwald', light: WALD_TAG, dark: SCHWARZWALD },
];

export const THEMES: readonly Theme[] = THEME_FAMILIES.flatMap((family) => [family.light, family.dark]);

export const DEFAULT_THEME_PREFERENCE: ThemePreference = { familyId: 'klassik', mode: 'auto' };

const LEGACY_THEME_IDS: Record<string, ThemePreference> = {
  auto: { familyId: 'klassik', mode: 'auto' },
  papier: { familyId: 'klassik', mode: 'light' },
  nacht: { familyId: 'klassik', mode: 'dark' },
  ostsee: { familyId: 'ostsee', mode: 'light' },
  schwarzwald: { familyId: 'schwarzwald', mode: 'dark' },
};

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function readMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function isTime(value: unknown): value is string {
  return typeof value === 'string' && TIME_PATTERN.test(value);
}

export function findThemeFamily(familyId: string): ThemeFamily {
  return THEME_FAMILIES.find((family) => family.id === familyId) ?? THEME_FAMILIES[0];
}

export function resolveScheduledMode(schedule: ThemeSchedule, now: Date): ThemeMode {
  const current = now.getHours() * 60 + now.getMinutes();
  const lightFrom = readMinutes(schedule.lightFrom);
  const darkFrom = readMinutes(schedule.darkFrom);
  if (lightFrom === darkFrom) return 'light';
  const inLightWindow =
    lightFrom < darkFrom ? current >= lightFrom && current < darkFrom : current >= lightFrom || current < darkFrom;
  return inLightWindow ? 'light' : 'dark';
}

export function resolveThemeMode(pref: ThemePreference, systemMode: ThemeMode, now: Date): ThemeMode {
  switch (pref.mode) {
    case 'light':
    case 'dark':
      return pref.mode;
    case 'schedule':
      return resolveScheduledMode(pref.schedule ?? DEFAULT_THEME_SCHEDULE, now);
    default:
      return systemMode;
  }
}

export function resolveTheme(pref: ThemePreference, systemMode: ThemeMode, now: Date): Theme {
  return findThemeFamily(pref.familyId)[resolveThemeMode(pref, systemMode, now)];
}

export function parseThemePreference(raw: unknown): ThemePreference {
  if (typeof raw === 'string') return LEGACY_THEME_IDS[raw] ?? DEFAULT_THEME_PREFERENCE;
  if (!raw || typeof raw !== 'object') return DEFAULT_THEME_PREFERENCE;
  const record = raw as Record<string, unknown>;
  if (typeof record.familyId !== 'string' || !THEME_FAMILIES.some((family) => family.id === record.familyId)) {
    return typeof record.themeId === 'string'
      ? (LEGACY_THEME_IDS[record.themeId] ?? DEFAULT_THEME_PREFERENCE)
      : DEFAULT_THEME_PREFERENCE;
  }
  const mode = THEME_PREFERENCE_MODES.includes(record.mode as ThemePreferenceMode)
    ? (record.mode as ThemePreferenceMode)
    : 'auto';
  const schedule = record.schedule as Record<string, unknown> | undefined;
  if (mode !== 'schedule' && !schedule) return { familyId: record.familyId, mode };
  return {
    familyId: record.familyId,
    mode,
    schedule: {
      lightFrom: isTime(schedule?.lightFrom) ? schedule.lightFrom : DEFAULT_THEME_SCHEDULE.lightFrom,
      darkFrom: isTime(schedule?.darkFrom) ? schedule.darkFrom : DEFAULT_THEME_SCHEDULE.darkFrom,
    },
  };
}
