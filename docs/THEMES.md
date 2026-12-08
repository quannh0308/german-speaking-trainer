# Themes

Colours are data. Themes come in light/dark pairs called families, defined in
`packages/shared/src/themes/index.ts`. The UI only uses semantic token classes, so
changing or adding a theme never touches a page.

## Families

| Family id | Name | Light theme | Dark theme |
|---|---|---|---|
| `klassik` | Klassik | `papier` Papier | `nacht` Nacht |
| `ostsee` | Ostsee | `ostsee` Ostsee | `ostsee-nacht` Ostsee Nacht |
| `schwarzwald` | Schwarzwald | `wald-tag` Wald Tag | `schwarzwald` Schwarzwald |

`THEME_FAMILIES` lists them; `THEMES` is every family's light and dark theme.

## The entities

`packages/shared/src/model/theme.ts`:

| Type | Fields |
|---|---|
| `Theme` | `id`, `name`, `mode` (`light` or `dark`), `tokens` (one hex colour per name in `THEME_TOKENS`, 34 today) |
| `ThemeFamily` | `id`, `name`, `light: Theme`, `dark: Theme` |
| `ThemePreference` | `familyId`, `mode` (`auto`, `light`, `dark`, `schedule`), optional `schedule: { lightFrom, darkFrom }` as `HH:MM` (default 07:00 / 19:00) |

Tokens: `bg`, `surface`, `surface-2`, `surface-3`, `border`, `border-strong`, `fg`,
`fg-muted`, `fg-subtle`, `accent`, `accent-strong`, `accent-soft`, `accent-fg`,
`nav-bg`, `nav-fg`, `success|warning|danger|info` each with `-strong` and `-soft`,
`level-a1` … `level-c2` and `level-fg` (CEFR colours).

## Modes

| Mode | Label in Settings | Picks |
|---|---|---|
| `auto` | Auto | The device's `prefers-color-scheme` (many devices switch at sunset) |
| `light` | Hell | Always the family's light theme |
| `dark` | Dunkel | Always the family's dark theme |
| `schedule` | Zeitplan | Light from `lightFrom` until `darkFrom`, dark otherwise. A window that crosses midnight works (for example light 22:00, dark 06:00). Equal times mean light. |

Pure functions in `themes/index.ts`: `resolveThemeMode(pref, systemMode, now)`,
`resolveTheme(pref, systemMode, now)` and `parseThemePreference(raw)`.
`parseThemePreference` repairs bad values and maps the old cloud value `{ themeId }`:
`papier` → klassik/light, `nacht` → klassik/dark, `ostsee` → ostsee/light,
`schwarzwald` → schwarzwald/dark, `auto` or anything unknown → klassik/auto.

## How it is applied

1. `src/theme/theme.ts` `applyThemePreference(pref)` resolves the theme and writes
   every token as `--gt-<token>` on `<html>`, sets `data-theme`, the `dark` class and
   `color-scheme`. `main.tsx` calls it before React renders. `watchThemeChanges()`
   listens to `prefers-color-scheme` and checks every 60 seconds (for `schedule`); it
   re-applies only when the resolved theme changes.
2. An inline script in `index.html` resolves the same preference (system mode and
   schedule included) and paints the background and `dark` class first, so the page
   never flashes. It holds a copy of each family's two `bg` colours.
3. `src/index.css` maps `--color-<token>: var(--gt-<token>)` in `@theme inline`, so
   Tailwind generates `bg-surface`, `text-fg-muted`, `border-border`, `bg-accent/20`
   and so on.
4. The preference is stored as JSON in `localStorage` (`theme_pref`) and in DynamoDB
   (`USER#<username>` / `STATE#theme`, `GET|PUT /userstate/theme`, body is the
   `ThemePreference`). The old keys `theme_id` and `dark_mode` are migrated once and
   removed. On load the cloud value wins when it differs.

## Rules

- UI code uses token classes only. `src/theme/no-raw-palette.test.ts` fails the build
  on raw palette colours (`text-gray-700`, `bg-indigo-600`, `bg-white`) and on any
  `dark:` variant. Kept on purpose: `text-white`, `bg-black`, white/black with
  opacity (overlays on images and video), `bg-gray-700…900` (always-dark media
  areas), and a few category colours (purple). Settings previews use token values
  inline, because they show themes other than the active one.
- Contrast for a new theme: `fg` on `bg` and on `surface` ≥ 4.5:1, `accent-fg` on
  `accent` ≥ 4.5:1, `level-fg` readable on every `level-*` colour.

## To add a family

1. Add a light `Theme` and a dark `Theme` (all 34 tokens, hex) in `themes/index.ts`.
2. Add `{ id, name, light, dark }` to `THEME_FAMILIES`.
3. Add the family's two `bg` colours to the `families` map in `index.html`.
4. Run `npx vitest run packages/shared`: `themes.test.ts` checks the modes and that
   every token is set.

To add a token: add the name to `THEME_TOKENS`, give it a value in every theme, and
add the `--color-` line in `src/index.css`.
