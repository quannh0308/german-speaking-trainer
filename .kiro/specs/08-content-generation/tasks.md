# Content Generation — AI generation Lambdas, CLI import tool, content pipeline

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
> **Prerequisites:** Spec 03-backend-apis completed.

---

## Task 1: Implement AI text generation service
- [x] 1.1 Create `packages/backend/src/services/content-generator.ts` — invoke Bedrock (Claude) to generate German paragraphs by topic and difficulty level
- [x] 1.2 Define generation prompts: include topic constraints, difficulty level (vocabulary complexity, sentence length), output format (German text + segment boundaries)
- [x] 1.3 Create `packages/backend/src/services/translation-generator.ts` — invoke Bedrock to generate English translations for each segment
- [x] 1.4 Write unit tests with mocked Bedrock responses
- [x] 1.5 Git commit and push: `git add -A` then `git commit -m "feat(08.1): AI text generation service"` then `git push`

## Task 2: Implement Polly audio generation
- [x] 2.1 Create `packages/backend/src/services/audio-generator.ts` — invoke Polly with German neural voice (Vicki), request speech marks for word-level timestamps
- [x] 2.2 Parse Polly speech marks response to extract word start/end times
- [x] 2.3 Generate per-segment audio clips (or single audio with segment boundaries from timestamps)
- [x] 2.4 Store generated audio in S3 media bucket with content ID as key prefix
- [x] 2.5 Write unit tests with mocked Polly responses
- [-] 2.6 Git commit and push: `git add -A` then `git commit -m "feat(08.2): Polly audio generation"` then `git push`

## Task 3: Implement Bedrock image generation
- [~] 3.1 Create `packages/backend/src/services/image-generator.ts` — invoke Bedrock (Titan Image Generator or Stability AI) to generate contextual cover images
- [~] 3.2 Define image prompts derived from content topic and title (e.g., "German parliament building, political speech, photorealistic")
- [~] 3.3 Store generated images in S3 media bucket as `{contentId}.jpg`
- [~] 3.4 Write unit tests with mocked Bedrock image responses
- [~] 3.5 Git commit and push: `git add -A` then `git commit -m "feat(08.3): Bedrock image generation"` then `git push`

## Task 4: Implement content generation orchestrator
- [~] 4.1 Create `packages/backend/src/handlers/content-generate.ts` — POST /content/generate handler: orchestrate text → translation → audio → image → store
- [~] 4.2 Implement pipeline: generate German text → generate English translations → generate Polly audio with timestamps → generate cover image → write ContentItem + ContentSegments to DynamoDB → upload media to S3
- [~] 4.3 Set licensing metadata: `license: "owned"`, `monetizable: true`, `sourceAttribution: "AI-generated"`
- [~] 4.4 Trigger dual-write sync event after storing
- [~] 4.5 Write integration test for full generation pipeline with mocked AI services
- [~] 4.6 Git commit and push: `git add -A` then `git commit -m "feat(08.4): content generation orchestrator"` then `git push`

## Task 5: Implement CLI content import tool
- [~] 5.1 Create `packages/cli/src/commands/import-content.ts` — Commander CLI accepting: `--url <media-url>` or `--file <local-path>`, `--transcript <path>` (optional), `--license <type>`, `--topic <topic>`, `--difficulty <level>`
- [~] 5.2 Implement media download: if URL provided, download using node-fetch or spawn yt-dlp for YouTube URLs; preserve full video (mp4) for overlay playback
- [~] 5.3 Implement audio extraction: use ffmpeg (spawned process) to extract audio track from video as mp3 for speech analysis
- [~] 5.4 Implement auto-transcription: if no transcript provided, upload audio to S3 → call Transcribe → poll for results → parse word-level timestamps
- [~] 5.5 Implement translation generation: send each segment to Bedrock for English translation
- [~] 5.6 Implement thumbnail extraction: extract frame from video at 10% duration using ffmpeg, or generate via Bedrock if audio-only
- [~] 5.7 Prompt user for license classification if not provided via flag (interactive CLI prompt)
- [~] 5.8 Store all assets in both Local_Store (data/ directory) and Remote_Store (DynamoDB + S3) with full licensing metadata
- [~] 5.9 Write unit tests for import pipeline logic
- [~] 5.10 Git commit and push: `git add -A` then `git commit -m "feat(08.5): CLI content import tool"` then `git push`

## Task 6: Implement source-specific import helpers
- [~] 6.1 Create `packages/cli/src/importers/dw-importer.ts` — Deutsche Welle helper: parse DW RSS feed or page URL, extract audio/video download link, auto-set `license: "cc-educational"`
- [~] 6.2 Create `packages/cli/src/importers/bundestag-importer.ts` — Bundestag helper: download from Bundestag media library, auto-set `license: "public-domain"`
- [~] 6.3 Create `packages/cli/src/importers/youtube-importer.ts` — YouTube helper: use yt-dlp to download video, auto-set `license: "personal-use-only"`, add warning about non-commercial use
- [~] 6.4 Wire importers into main import-content command based on URL pattern detection
- [~] 6.5 Git commit and push: `git add -A` then `git commit -m "feat(08.6): source-specific import helpers"` then `git push`

## Task 7: Verify content generation builds
- [~] 7.1 Run `npx tsc --noEmit` across backend and CLI packages
- [~] 7.2 Run `npx vitest run` to verify all tests pass
- [~] 7.3 Git commit and push: `git add -A` then `git commit -m "feat(08.7): verify content generation build"` then `git push`
