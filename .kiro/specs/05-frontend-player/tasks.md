# Frontend Player — Video overlay, recording, speech analysis UI

#[[file:.kiro/specs/german-speaking-trainer/requirements.md]]
#[[file:.kiro/specs/german-speaking-trainer/design.md]]

> **All tasks in this file can be executed with "run all tasks".** No external services or human interaction required.
>
> ## ⚠️ Important Notes
>
> **Command line caution:** The terminal is not good with running long multi-line commands — it tends to ENTER too early, leaving the long command hanging forever. Break long commands into short, single-line commands. Never paste multi-line commands. If a command is long, write it to a shell script file first, then execute the script.
>
> **Commit after each task:** After completing each top-level task, commit and push all changes. Do NOT commit after individual subtasks. Each task has an explicit commit subtask at the end.
>
> **Prerequisites:** Spec 04-frontend-core completed.

---

## Task 1: Implement video/audio player component
- [x] 1.1 Create `packages/frontend/src/components/player/MediaPlayer.tsx` — HTML5 video element for mp4 content, audio element fallback for audio-only content
- [x] 1.2 Implement segment-by-segment playback control: play current segment, auto-pause at segment end, next/previous segment navigation
- [x] 1.3 Create `packages/frontend/src/hooks/useMediaPlayer.ts` — custom hook managing playback state, current segment index, time tracking
- [x] 1.4 Handle media source loading: fetch presigned URL from API, set as video/audio src
- [x] 1.5 Git commit and push: `git add -A` then `git commit -m "feat(05.1): video/audio player component"` then `git push`

## Task 2: Implement video overlay layer
- [x] 2.1 Create `packages/frontend/src/components/player/VideoOverlay.tsx` — translucent overlay positioned absolutely over the video element
- [x] 2.2 Render current segment German text as subtitle-style text at bottom of overlay, with each word wrapped in a clickable span
- [x] 2.3 Implement word click handler within overlay: highlight clicked word, trigger translation/TTS (delegates to translation components)
- [x] 2.4 Style overlay: semi-transparent dark background behind text for readability, smooth transitions between segments
- [x] 2.5 Git commit and push: `git add -A` then `git commit -m "feat(05.2): video overlay layer"` then `git push`

## Task 3: Implement audio-only fallback with cover image
- [x] 3.1 Create `packages/frontend/src/components/player/CoverImagePlayer.tsx` — displays cover image (AI-generated or extracted thumbnail) at video dimensions
- [x] 3.2 Apply same VideoOverlay component on top of cover image
- [x] 3.3 Conditionally render CoverImagePlayer when content `mediaType === "audio-with-image"` vs MediaPlayer when `mediaType === "video"`
- [x] 3.4 Git commit and push: `git add -A` then `git commit -m "feat(05.3): audio-only cover image fallback"` then `git push`

## Task 4: Implement transcript display below video
- [x] 4.1 Create `packages/frontend/src/components/player/TranscriptPanel.tsx` — scrollable panel below the video showing all segments
- [x] 4.2 Highlight current segment with distinct background color, auto-scroll to keep current segment visible
- [x] 4.3 Render each word as clickable span (mirrors overlay behavior) for translation/TTS
- [x] 4.4 Show segment index numbers and timestamps
- [x] 4.5 Git commit and push: `git add -A` then `git commit -m "feat(05.4): transcript panel below video"` then `git push`

## Task 5: Implement recording interface
- [x] 5.1 Create `packages/frontend/src/components/player/RecordingOverlay.tsx` — recording UI rendered within the overlay when segment is paused for recording
- [x] 5.2 Create `packages/frontend/src/hooks/useRecorder.ts` — custom hook wrapping MediaRecorder API: request microphone permission, start/stop recording, return audio Blob
- [x] 5.3 Implement waveform visualization during recording using Web Audio API (AnalyserNode → canvas or SVG bars)
- [x] 5.4 Show recording controls: record button (start), stop button, countdown timer
- [x] 5.5 Pause video playback when recording starts, resume segment replay option after recording
- [-] 5.6 Git commit and push: `git add -A` then `git commit -m "feat(05.5): recording interface"` then `git push`

## Task 6: Implement recording upload and analysis flow
- [~] 6.1 Create `packages/frontend/src/services/recording-flow.ts` — orchestrate: get presigned URL → upload audio blob to S3 → call analyze endpoint → return score
- [~] 6.2 Show upload progress indicator in overlay during upload
- [~] 6.3 Show "Analyzing..." spinner while waiting for Transcribe + Bedrock scoring
- [~] 6.4 Handle errors gracefully: network failure, upload timeout, analysis failure — show retry button
- [~] 6.5 Git commit and push: `git add -A` then `git commit -m "feat(05.6): recording upload and analysis flow"` then `git push`

## Task 7: Implement score display in overlay
- [~] 7.1 Create `packages/frontend/src/components/player/SegmentScore.tsx` — display overall segment score (percentage) with color coding (green >80%, yellow 50-80%, red <50%)
- [~] 7.2 Create `packages/frontend/src/components/player/WordFeedback.tsx` — render each word with color: green (correct), yellow (partial), red (incorrect)
- [~] 7.3 Show score breakdown in overlay after analysis completes, with option to dismiss and continue
- [~] 7.4 Git commit and push: `git add -A` then `git commit -m "feat(05.7): score display in overlay"` then `git push`

## Task 8: Implement replay and re-record controls
- [~] 8.1 Add "Replay Segment" button — replays the current segment audio/video without re-recording
- [~] 8.2 Add "Re-record" button — allows recording the same segment again, replaces previous score
- [~] 8.3 Add "Next Segment" button — advances to next segment playback
- [~] 8.4 Add session progress indicator: "Segment 3 of 12" with progress bar
- [~] 8.5 Handle session completion: show total session score, trigger exercise generation prompt
- [~] 8.6 Git commit and push: `git add -A` then `git commit -m "feat(05.8): replay and re-record controls"` then `git push`
