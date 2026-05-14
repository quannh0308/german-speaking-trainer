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
- [ ] 1.1 Create `packages/frontend/src/components/Onboarding.tsx` — full-screen onboarding overlay shown on first visit (check localStorage flag)
- [ ] 1.2 Implement 3-step onboarding: (1) Welcome + app purpose, (2) How speaking practice works (play → record → score), (3) Mic permission request with level indicator
- [ ] 1.3 Request microphone permission during onboarding step 3 — show real-time audio level meter to confirm mic works
- [ ] 1.4 Store `onboarding_complete` flag in localStorage after completion
- [ ] 1.5 Add "Replay Onboarding" button to Settings page
- [ ] 1.6 Write unit tests for onboarding component
- [ ] 1.7 Git commit and push: `git add -A` then `git commit -m "feat(13.1): onboarding flow"` then `git push`

## Task 2: Mic level indicator
- [ ] 2.1 Create `packages/frontend/src/components/player/MicLevelIndicator.tsx` — real-time audio level bar using Web Audio API AnalyserNode
- [ ] 2.2 Show MicLevelIndicator in RecordingOverlay before and during recording
- [ ] 2.3 Show warning if mic level is too low (< 10% threshold for 3 seconds)
- [ ] 2.4 Show error if no audio input detected after 5 seconds of recording
- [ ] 2.5 Write unit tests with mocked AudioContext
- [ ] 2.6 Git commit and push: `git add -A` then `git commit -m "feat(13.2): mic level indicator"` then `git push`

## Task 3: Playback speed control
- [ ] 3.1 Add playback speed selector to SessionControls: 0.5x, 0.75x, 1x (default), 1.25x, 1.5x
- [ ] 3.2 Wire speed control to MediaPlayer — update HTMLMediaElement.playbackRate
- [ ] 3.3 Persist selected speed in localStorage (remember user preference)
- [ ] 3.4 Show current speed indicator in player UI
- [ ] 3.5 Write unit test for speed control
- [ ] 3.6 Git commit and push: `git add -A` then `git commit -m "feat(13.3): playback speed control"` then `git push`

## Task 4: Keyboard shortcuts
- [ ] 4.1 Create `packages/frontend/src/hooks/useKeyboardShortcuts.ts` — global keyboard event handler for the speaking player
- [ ] 4.2 Implement shortcuts: Space = play/pause, R = start/stop recording, N = next segment, P = previous segment, Escape = close popover/modal
- [ ] 4.3 Add keyboard shortcut help tooltip (? key shows overlay with all shortcuts)
- [ ] 4.4 Ensure shortcuts are disabled when focus is in an input field
- [ ] 4.5 Write unit tests for keyboard handler
- [ ] 4.6 Git commit and push: `git add -A` then `git commit -m "feat(13.4): keyboard shortcuts"` then `git push`

## Task 5: Dark mode
- [ ] 5.1 Add dark mode toggle to Settings page — store preference in localStorage
- [ ] 5.2 Update `packages/frontend/tailwind.config.ts` to enable `darkMode: 'class'`
- [ ] 5.3 Add `dark:` variants to all major components: Layout, ContentCard, SpeakingPlayer, ScoresDashboard, ExerciseView
- [ ] 5.4 Default to system preference (`prefers-color-scheme`) if no explicit choice stored
- [ ] 5.5 Add dark mode class toggle to root `<html>` element via Layout component
- [ ] 5.6 Write visual regression test (snapshot) for dark mode
- [ ] 5.7 Git commit and push: `git add -A` then `git commit -m "feat(13.5): dark mode"` then `git push`

## Task 6: Session recovery
- [ ] 6.1 Create `packages/frontend/src/services/session-recovery.ts` — auto-save session state to localStorage every segment completion
- [ ] 6.2 On SpeakingPlayer mount, check for saved session state — if found, show "Resume session?" prompt
- [ ] 6.3 If user resumes: restore segment index, scores so far, and continue from where they left off
- [ ] 6.4 If user declines: clear saved state and start fresh
- [ ] 6.5 Clear saved state on session completion
- [ ] 6.6 Write unit tests for session recovery logic
- [ ] 6.7 Git commit and push: `git add -A` then `git commit -m "feat(13.6): session recovery"` then `git push`

## Task 7: Verify UX polish
- [ ] 7.1 Run `npx tsc --noEmit` in frontend package
- [ ] 7.2 Run `npx vitest run` — verify all tests pass
- [ ] 7.3 Git commit and push: `git add -A` then `git commit -m "feat(13.7): verify UX polish"` then `git push`
