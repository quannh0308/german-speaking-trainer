# UX Polish — Onboarding, accessibility, and quality-of-life improvements

#[[file:.kiro/specs/german-speaking-trainer/requirements.md]]
#[[file:.kiro/specs/german-speaking-trainer/design.md]]

> **All tasks in this file can be executed with "run all tasks".** No external services or human interaction required.
>
> ## ⚠️ Important Notes
>
> **Command line caution:** Break long commands into short, single-line commands. Never paste multi-line commands. If a command is long, write it to a shell script file first, then execute the script.
>
> **Commit after each task:** After completing each top-level task, commit and push all changes. Do NOT commit after individual subtasks. Each task has an explicit commit subtask at the end.
>
> **Prerequisites:** Specs 10-11 completed (local dev mode and speaking player working).

---

## Task 1: Onboarding flow
- [x] 1.1 Create `packages/frontend/src/components/Onboarding.tsx` — full-screen onboarding overlay shown on first visit (check localStorage flag)
- [x] 1.2 Implement 3-step onboarding: (1) Welcome + app purpose, (2) How speaking practice works (play → record → score), (3) Mic permission request with level indicator
- [x] 1.3 Request microphone permission during onboarding step 3 — show real-time audio level meter to confirm mic works
- [x] 1.4 Store `onboarding_complete` flag in localStorage after completion
- [x] 1.5 Add "Replay Onboarding" button to Settings page
- [x] 1.6 Write unit tests for onboarding component
- [x] 1.7 Git commit and push: `git add -A` then `git commit -m "feat(13.1): onboarding flow"` then `git push`

## Task 2: Mic level indicator
- [x] 2.1 Create `packages/frontend/src/components/player/MicLevelIndicator.tsx` — real-time audio level bar using Web Audio API AnalyserNode
- [x] 2.2 Show MicLevelIndicator in RecordingOverlay before and during recording
- [x] 2.3 Show warning if mic level is too low (< 10% threshold for 3 seconds)
- [x] 2.4 Show error if no audio input detected after 5 seconds of recording
- [x] 2.5 Write unit tests with mocked AudioContext
- [x] 2.6 Git commit and push: `git add -A` then `git commit -m "feat(13.2): mic level indicator"` then `git push`

## Task 3: Playback speed control
- [x] 3.1 Add playback speed selector to SessionControls: 0.5x, 0.75x, 1x (default), 1.25x, 1.5x
- [x] 3.2 Wire speed control to MediaPlayer — update HTMLMediaElement.playbackRate
- [x] 3.3 Persist selected speed in localStorage (remember user preference)
- [x] 3.4 Show current speed indicator in player UI
- [x] 3.5 Write unit test for speed control
- [x] 3.6 Git commit and push: `git add -A` then `git commit -m "feat(13.3): playback speed control"` then `git push`

## Task 4: Keyboard shortcuts
- [x] 4.1 Create `packages/frontend/src/hooks/useKeyboardShortcuts.ts` — global keyboard event handler for the speaking player
- [x] 4.2 Implement shortcuts: Space = play/pause, R = start/stop recording, N = next segment, P = previous segment, Escape = close popover/modal
- [x] 4.3 Add keyboard shortcut help tooltip (? key shows overlay with all shortcuts)
- [x] 4.4 Ensure shortcuts are disabled when focus is in an input field
- [x] 4.5 Write unit tests for keyboard handler
- [x] 4.6 Git commit and push: `git add -A` then `git commit -m "feat(13.4): keyboard shortcuts"` then `git push`

## Task 5: Dark mode
- [x] 5.1 Add dark mode toggle to Settings page — store preference in localStorage
- [x] 5.2 Update `packages/frontend/tailwind.config.ts` to enable `darkMode: 'class'`
- [x] 5.3 Add `dark:` variants to all major components: Layout, ContentCard, SpeakingPlayer, ScoresDashboard, ExerciseView
- [x] 5.4 Default to system preference (`prefers-color-scheme`) if no explicit choice stored
- [x] 5.5 Add dark mode class toggle to root `<html>` element via Layout component
- [x] 5.6 Write visual regression test (snapshot) for dark mode
- [x] 5.7 Git commit and push: `git add -A` then `git commit -m "feat(13.5): dark mode"` then `git push`

## Task 6: Session recovery
- [x] 6.1 Create `packages/frontend/src/services/session-recovery.ts` — auto-save session state to localStorage every segment completion
- [x] 6.2 On SpeakingPlayer mount, check for saved session state — if found, show "Resume session?" prompt
- [x] 6.3 If user resumes: restore segment index, scores so far, and continue from where they left off
- [x] 6.4 If user declines: clear saved state and start fresh
- [x] 6.5 Clear saved state on session completion
- [x] 6.6 Write unit tests for session recovery logic
- [x] 6.7 Git commit and push: `git add -A` then `git commit -m "feat(13.6): session recovery"` then `git push`

## Task 7: Verify UX polish
- [x] 7.1 Run `npx tsc --noEmit` in frontend package
- [x] 7.2 Run `npx vitest run` — verify all tests pass
- [x] 7.3 Git commit and push: `git add -A` then `git commit -m "feat(13.7): verify UX polish"` then `git push`
