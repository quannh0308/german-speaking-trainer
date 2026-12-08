# Themes

Colours are data. A theme is one entry in `packages/shared/src/themes/index.ts`; the UI
only uses semantic token classes, so changing or adding a theme never touches a page.

## The entity

`packages/shared/src/model/theme.ts`:

| Field | Meaning |
|---|---|
| `id` | Stable id, stored per user (`papier`, `nacht`, `ostsee`, `schwarzwald`) |
| `name` | Label in Settings |
| `mode` | `light` or `dark`; sets `color-scheme` and the `dark` class |
| `tokens` | One hex colour for every name in `THEME_TOKENS` (34 today) |

Tokens: `bg`, `surface`, `surface-2`, `surface-3`, `border`, `border-strong`, `fg`,
`fg-muted`, `fg-subtle`, `accent`, `accent-strong`, `accent-soft`, `accent-fg`,
`nav-bg`, `nav-fg`, `success|warning|danger|info` each with `-strong` and `-soft`,
`level-a1` … `level-c2` and `level-fg` (CEFR colours).

## How it is applied

1. `src/theme/theme.ts` `applyTheme(id)` writes every token as `--gt-<token>` on
   `<html>`, sets `data-theme` and the `dark` class. `main.tsx` calls it before
   React renders; an inline script in `index.html` paints the background first so
   the page never flashes.
2. `src/index.css` maps `--color-<token>: var(--gt-<token>)` in `@theme inline`, so
   Tailwind generates `bg-surface`, `text-fg-muted`, `border-border`, `bg-accent/20`
   and so on.
3. The choice is stored in `localStorage` (`theme_id`) and in DynamoDB
   (`USER#<username>` / `STATE#theme`, `GET|PUT /userstate/theme`). `auto` follows the
   system light/dark setting (Papier / Nacht).

## Rules

- UI code uses token classes only. `src/theme/no-raw-palette.test.ts` fails the build
  on raw palette colours (`text-gray-700`, `bg-indigo-600`, `bg-white`) and on any
  `dark:` variant. Kept on purpose: `text-white`, `bg-black`, white/black with
  opacity (overlays on images and video), `bg-gray-700…900` (always-dark media
  areas), and a few category colours (purple).
- To add a theme: add one `Theme` object, add it to `THEMES`, add its `bg` to the map
  in `index.html`. `themes.test.ts` checks every token is set.
- To add a token: add the name to `THEME_TOKENS`, give it a value in every theme,
  and add the `--color-` line in `src/index.css`.
