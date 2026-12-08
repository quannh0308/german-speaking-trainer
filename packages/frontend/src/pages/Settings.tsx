import { resetOnboarding } from '../components/Onboarding'
import { useEffect, useState } from 'react'
import {
  DEFAULT_THEME_SCHEDULE,
  THEME_FAMILIES,
  type Theme,
  type ThemePreference,
  type ThemePreferenceMode,
} from '@german-trainer/shared'
import { chooseThemePreference, readThemePreference } from '../theme/theme'

const MODE_OPTIONS: { mode: ThemePreferenceMode; label: string }[] = [
  { mode: 'auto', label: 'Auto' },
  { mode: 'light', label: 'Hell' },
  { mode: 'dark', label: 'Dunkel' },
  { mode: 'schedule', label: 'Zeitplan' },
]

function ThemePreview({ theme }: { theme: Theme }) {
  const t = theme.tokens
  return (
    <div className="flex-1 p-2" style={{ background: t.bg }} aria-hidden="true">
      <div className="flex h-3 items-center gap-1 rounded px-1" style={{ background: t['nav-bg'] }}>
        <span className="h-1 w-4 rounded-full" style={{ background: t['nav-fg'] }} />
        <span className="h-1 w-2 rounded-full opacity-60" style={{ background: t['nav-fg'] }} />
      </div>
      <div className="mt-2 rounded p-1.5" style={{ background: t.surface, border: `1px solid ${t.border}` }}>
        <div className="h-1.5 w-3/4 rounded-full" style={{ background: t.fg }} />
        <div className="mt-1 h-1 w-1/2 rounded-full" style={{ background: t['fg-muted'] }} />
        <div className="mt-1.5 flex items-center gap-1">
          <span className="h-2.5 w-6 rounded" style={{ background: t.accent }} />
          {(['level-a1', 'level-a2', 'level-b1', 'level-b2', 'level-c1', 'level-c2'] as const).map((token) => (
            <span key={token} className="h-1.5 w-1.5 rounded-full" style={{ background: t[token] }} />
          ))}
        </div>
      </div>
    </div>
  )
}

function Settings() {
  const [pref, setPref] = useState<ThemePreference>(readThemePreference)
  const schedule = pref.schedule ?? DEFAULT_THEME_SCHEDULE

  useEffect(() => {
    const onChange = () => setPref(readThemePreference())
    window.addEventListener('theme-preference-change', onChange)
    return () => window.removeEventListener('theme-preference-change', onChange)
  }, [])

  const updatePref = (next: ThemePreference) => {
    setPref(next)
    chooseThemePreference(next)
  }

  const selectMode = (mode: ThemePreferenceMode) =>
    updatePref(mode === 'schedule' ? { ...pref, mode, schedule } : { ...pref, mode })

  const updateSchedule = (field: 'lightFrom' | 'darkFrom', value: string) => {
    if (/^\d\d:\d\d$/.test(value)) updatePref({ ...pref, schedule: { ...schedule, [field]: value } })
  }

  const handleShowBanner = () => {
    localStorage.removeItem('disclaimer-dismissed')
    window.location.reload()
  }

  const handleReplayOnboarding = () => {
    resetOnboarding()
    window.location.reload()
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-fg">Settings</h2>
        <p className="mt-2 text-fg-muted">
          Manage your app preferences and view content licensing information.
        </p>
      </div>

      <section>
        <h3 className="text-xl font-semibold text-fg">Appearance</h3>
        <p className="mt-1 text-sm text-fg-muted">
          Choose a theme family. Each family has a light and a dark version.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Theme family">
          {THEME_FAMILIES.map((family) => {
            const selected = pref.familyId === family.id
            return (
              <label
                key={family.id}
                className={`cursor-pointer rounded-xl border-2 p-2 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-bg ${selected ? 'border-accent' : 'border-border hover:border-border-strong'}`}
              >
                <input
                  type="radio"
                  name="theme-family"
                  value={family.id}
                  checked={selected}
                  onChange={() => updatePref({ ...pref, familyId: family.id })}
                  className="sr-only"
                />
                <div className="flex h-20 overflow-hidden rounded-lg border border-border">
                  <ThemePreview theme={family.light} />
                  <ThemePreview theme={family.dark} />
                </div>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="font-medium text-fg">{family.name}</span>
                  <span className="text-xs text-fg-subtle">{family.light.name} · {family.dark.name}</span>
                </div>
              </label>
            )
          })}
        </div>

        <div
          className="mt-4 inline-flex rounded-lg border border-border bg-surface-2 p-1"
          role="radiogroup"
          aria-label="Light or dark mode"
        >
          {MODE_OPTIONS.map((option) => {
            const selected = pref.mode === option.mode
            return (
              <label
                key={option.mode}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${selected ? 'bg-accent text-accent-fg' : 'text-fg-muted hover:text-fg'}`}
              >
                <input
                  type="radio"
                  name="theme-mode"
                  value={option.mode}
                  checked={selected}
                  onChange={() => selectMode(option.mode)}
                  className="sr-only"
                />
                {option.label}
              </label>
            )
          })}
        </div>

        {pref.mode === 'schedule' && (
          <div className="mt-3 flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm text-fg-muted">
              Hell ab
              <input
                type="time"
                value={schedule.lightFrom}
                onChange={(e) => updateSchedule('lightFrom', e.target.value)}
                className="rounded-md border border-border bg-surface px-2 py-1 text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-fg-muted">
              Dunkel ab
              <input
                type="time"
                value={schedule.darkFrom}
                onChange={(e) => updateSchedule('darkFrom', e.target.value)}
                className="rounded-md border border-border bg-surface px-2 py-1 text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </label>
          </div>
        )}

        <p className="mt-2 text-xs text-fg-subtle">
          Auto follows your device's light/dark setting (many devices can switch at sunset).
        </p>
      </section>

      <section>
        <h3 className="text-xl font-semibold text-fg ">
          Content Licensing
        </h3>
        <p className="mt-2 text-fg-muted">
          This application uses content from multiple sources, each with
          different licensing terms. Below is a summary of what you can and
          cannot do with each type of content.
        </p>

        <div className="mt-4 space-y-4">
          <div className="rounded-lg border border-success bg-success-soft p-4">
            <h4 className="font-medium text-success-strong">
              AI-Generated Content (Text, Audio, Images)
            </h4>
            <p className="mt-1 text-sm text-success-strong">
              Fully owned by you and monetizable. This includes all text
              generated by Bedrock, audio generated by Polly, and images
              generated by AI models.
            </p>
          </div>

          <div className="rounded-lg border border-danger bg-danger-soft p-4">
            <h4 className="font-medium text-danger-strong">
              Imported YouTube Content
            </h4>
            <p className="mt-1 text-sm text-danger-strong">
              Personal educational use only. NOT redistributable or monetizable.
              If you plan to monetize, replace with licensed content.
            </p>
          </div>

          <div className="rounded-lg border border-warning bg-warning-soft p-4">
            <h4 className="font-medium text-warning-strong">
              Deutsche Welle Content
            </h4>
            <p className="mt-1 text-sm text-warning-strong">
              May be CC-licensed for educational use. Check the specific terms
              of each piece of content before redistribution.
            </p>
          </div>

          <div className="rounded-lg border border-success bg-success-soft p-4">
            <h4 className="font-medium text-success-strong">
              Bundestag Proceedings
            </h4>
            <p className="mt-1 text-sm text-success-strong">
              Public domain. German parliamentary records are freely usable and
              monetizable.
            </p>
          </div>

          <div className="rounded-lg border border-border bg-surface-2 p-4">
            <h4 className="font-medium text-fg">Per-Item Metadata</h4>
            <p className="mt-1 text-sm text-fg-muted">
              Each content item stores a <code>license</code> field (owned,
              cc-educational, public-domain, or personal-use-only) and a{' '}
              <code>monetizable</code> flag. Use the content browser filter to
              view only monetizable items.
            </p>
          </div>
        </div>

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={handleShowBanner}
            className="rounded-md bg-warning-soft px-4 py-2 text-sm font-medium text-warning-strong hover:bg-warning-soft transition-colors"
          >
            Show Disclaimer Banner
          </button>
          <button
            type="button"
            onClick={handleReplayOnboarding}
            className="rounded-md bg-accent-soft px-4 py-2 text-sm font-medium text-accent-strong hover:bg-accent-soft transition-colors"
          >
            Replay Onboarding
          </button>
          <button
            type="button"
            onClick={() => { localStorage.removeItem('vocabulary_bank'); window.location.reload(); }}
            className="rounded-md bg-info-soft px-4 py-2 text-sm font-medium text-info-strong hover:bg-info-soft transition-colors"
          >
            Refresh Vocabulary from Server
          </button>
          <button
            type="button"
            onClick={() => { localStorage.clear(); window.location.href = '/'; }}
            className="rounded-md bg-danger-soft px-4 py-2 text-sm font-medium text-danger-strong hover:bg-danger-soft transition-colors"
          >
            Log Out
          </button>
        </div>
        <p className="mt-2 text-xs text-fg-subtle">
          Re-displays the licensing disclaimer banner at the top of the app.
        </p>
      </section>
    </div>
  )
}

export default Settings
