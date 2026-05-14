# Speaking Player Integration — Wire up the core speaking practice feature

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
> **Prerequisites:** Spec 10 (local dev mode) completed. All player sub-components already exist in packages/frontend/src/components/player/.

---

## Task 1: Implement session state machine
- [ ] 1.1 Create `packages/frontend/src/hooks/useSessionStateMachine.ts` — state machine for the speaking session flow: LOADING → PLAYING → PAUSED_FOR_RECORDING → RECORDING → ANALYZING → SHOWING_SCORE → next segment or COMPLETE
- [ ] 1.2 Define state transitions: play segment → auto-pause at end → show record prompt → user records → submit for analysis → show score → advance to next segment
- [ ] 1.3 Handle edge cases: re-record current segment, replay current segment, skip segment, go back to previous segment
- [ ] 1.4 Write unit tests for all state transitions
- [ ] 1.5 Git commit and push: `git add -A` then `git commit -m "feat(11.1): session state machine"` then `git push`

## Task 2: Integrate media playback with segments
- [ ] 2.1 Update `SpeakingPlayer.tsx` — replace stub with full player layout: media area (top) + transcript panel (bottom) + controls
- [ ] 2.2 Wire `useMediaPlayer` hook to ContentPlayer/MediaPlayer — load content audio/video, play segment by segment using startTime/endTime from segment data
- [ ] 2.3 Implement auto-pause: when audio reaches current segment's endTime, pause and transition to PAUSED_FOR_RECORDING state
- [ ] 2.4 Wire SubtitleText component — display current segment's germanText as overlay during playback
- [ ] 2.5 Wire TranscriptPanel — show all segments with current segment highlighted, allow clicking to jump to a segment
- [ ] 2.6 Write integration test: verify segment playback triggers pause at correct time
- [ ] 2.7 Git commit and push: `git add -A` then `git commit -m "feat(11.2): media playback with segments"` then `git push`

## Task 3: Integrate recording flow
- [ ] 3.1 Wire RecordingOverlay — show when state is PAUSED_FOR_RECORDING, display segment text as prompt, show record button
- [ ] 3.2 Wire `useRecorder` hook — start/stop recording on user action, capture audio as blob
- [ ] 3.3 Wire Waveform component — show real-time audio visualization during recording
- [ ] 3.4 Wire UploadProgress — show upload state after recording stops
- [ ] 3.5 Implement recording submission: call session API (or mock) to upload recording and trigger analysis
- [ ] 3.6 Wire RecordingError component — show error state if mic access denied or recording fails
- [ ] 3.7 Write integration test: verify recording flow from prompt to submission
- [ ] 3.8 Git commit and push: `git add -A` then `git commit -m "feat(11.3): recording flow integration"` then `git push`

## Task 4: Integrate scoring display
- [ ] 4.1 Wire SegmentScore component — show after analysis completes, display score for current segment
- [ ] 4.2 Wire WordFeedback component — show per-word pronunciation feedback (correct/incorrect/partial) with color coding
- [ ] 4.3 Implement "Next Segment" button — advance to next segment after viewing score
- [ ] 4.4 Implement "Re-record" button — allow re-recording current segment (replaces previous score)
- [ ] 4.5 Implement "Replay" button — replay current segment audio without recording
- [ ] 4.6 Write unit tests for score display logic
- [ ] 4.7 Git commit and push: `git add -A` then `git commit -m "feat(11.4): scoring display integration"` then `git push`

## Task 5: Integrate inline translation
- [ ] 5.1 Wire TranslationPopover to SubtitleText and TranscriptPanel — clicking a word shows translation + TTS
- [ ] 5.2 Wire `useWordInteraction` and `useWordSelection` hooks — handle single word click and phrase selection (click-drag)
- [ ] 5.3 Wire `useTranslation` hook — fetch translation from API (or mock) on word click
- [ ] 5.4 Wire `useTTS` hook — play pronunciation audio on word click
- [ ] 5.5 Wire `useAutoPlayTTS` — auto-play TTS when popover opens
- [ ] 5.6 Style popover with word-selection-styles utility
- [ ] 5.7 Write integration test: verify word click shows popover with translation
- [ ] 5.8 Git commit and push: `git add -A` then `git commit -m "feat(11.5): inline translation integration"` then `git push`

## Task 6: Session completion flow
- [ ] 6.1 Wire SessionComplete component — show when all segments are recorded and scored, display total score breakdown via ScoreBreakdown
- [ ] 6.2 Wire SessionControls — show progress indicator (segment X of Y), overall session controls
- [ ] 6.3 Connect to ExercisePrompt (already wired) — after SessionComplete, offer exercises
- [ ] 6.4 Persist session score via scores API (or mock localStorage)
- [ ] 6.5 Write integration test: verify full session flow from first segment to completion
- [ ] 6.6 Git commit and push: `git add -A` then `git commit -m "feat(11.6): session completion flow"` then `git push`

## Task 7: Verify speaking player end-to-end
- [ ] 7.1 Run `npx tsc --noEmit` in frontend package — verify no type errors
- [ ] 7.2 Run `npx vitest run` — verify all tests pass
- [ ] 7.3 Verify full flow works in local dev mode: browse → select content → play → record → score → complete (manual check description)
- [ ] 7.4 Git commit and push: `git add -A` then `git commit -m "feat(11.7): verify speaking player integration"` then `git push`
