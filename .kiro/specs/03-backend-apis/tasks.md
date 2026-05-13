# Backend APIs — Lambda handlers, speech analysis pipeline, scoring engine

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
> **Prerequisites:** Spec 01-project-scaffold and 02-cdk-infrastructure completed.

---

## Task 1: Install backend dependencies and configure project
- [x] 1.1 Install runtime dependencies in `packages/backend`: `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `@aws-sdk/client-transcribe`, `@aws-sdk/client-polly`, `@aws-sdk/client-bedrock-runtime`, `@aws-sdk/client-sqs`, `zod`
- [x] 1.2 Install dev dependencies: `@types/aws-lambda`, `esbuild`
- [x] 1.3 Create `packages/backend/tsconfig.json` with strict mode
- [x] 1.4 Create `packages/backend/src/utils/dynamodb.ts` — DynamoDB document client singleton
- [x] 1.5 Create `packages/backend/src/utils/s3.ts` — S3 client singleton with presigned URL helper
- [x] 1.6 Create `packages/backend/src/utils/env.ts` — environment variable validation with Zod
- [x] 1.7 Git commit and push: `git add -A` then `git commit -m "feat(03.1): backend project setup and utilities"` then `git push`

## Task 2: Implement Content API handlers
- [x] 2.1 Create `packages/backend/src/handlers/content-list.ts` — GET /content: query DynamoDB Content table with topic/difficulty filters, pagination via LastEvaluatedKey
- [x] 2.2 Create `packages/backend/src/handlers/content-get.ts` — GET /content/{id}: fetch ContentItem META + all SEG# records, generate presigned URLs for media
- [x] 2.3 Create `packages/backend/src/models/content.ts` — Zod schemas for ContentItem and ContentSegment validation
- [x] 2.4 Write unit tests for content handlers with mocked DynamoDB responses
- [x] 2.5 Git commit and push: `git add -A` then `git commit -m "feat(03.2): Content API handlers"` then `git push`

## Task 3: Implement Session API handlers
- [x] 3.1 Create `packages/backend/src/handlers/session-create.ts` — POST /sessions: create session record in DynamoDB, return session ID
- [x] 3.2 Create `packages/backend/src/handlers/session-recording.ts` — POST /sessions/{id}/recordings: generate presigned S3 upload URL for audio recording
- [x] 3.3 Create `packages/backend/src/handlers/session-analyze.ts` — POST /sessions/{id}/analyze: orchestrate Transcribe → Bedrock scoring → store results
- [x] 3.4 Create `packages/backend/src/models/session.ts` — Zod schemas for session and recording validation
- [x] 3.5 Write unit tests for session handlers
- [x] 3.6 Git commit and push: `git add -A` then `git commit -m "feat(03.3): Session API handlers"` then `git push`

## Task 4: Implement Speech Analysis Pipeline
- [x] 4.1 Create `packages/backend/src/services/transcribe.ts` — submit transcription job to Amazon Transcribe, poll for completion, return transcribed text
- [x] 4.2 Create `packages/backend/src/services/bedrock-scoring.ts` — invoke Bedrock with scoring prompt (compare transcribed vs expected text), parse JSON response with word-level scores
- [x] 4.3 Create `packages/backend/src/services/scoring-engine.ts` — calculate word-level scores, text-length normalization, segment score, handle CORRECT/PARTIAL/INCORRECT ratings
- [x] 4.4 Create `packages/backend/src/services/score-aggregator.ts` — aggregate per-item accumulated score, cumulative total, weekly rollup, write to DynamoDB
- [x] 4.5 Write unit tests for scoring engine with various input scenarios (perfect match, partial, missing words)
- [x] 4.6 Git commit and push: `git add -A` then `git commit -m "feat(03.4): speech analysis pipeline"` then `git push`

## Task 5: Implement Score API handlers
- [x] 5.1 Create `packages/backend/src/handlers/scores-summary.ts` — GET /scores/summary: fetch cumulative, weekly, and per-item score summaries from DynamoDB
- [x] 5.2 Create `packages/backend/src/handlers/scores-content.ts` — GET /scores/content/{contentId}: fetch detailed score history for a content item
- [x] 5.3 Write unit tests for score handlers
- [x] 5.4 Git commit and push: `git add -A` then `git commit -m "feat(03.5): Score API handlers"` then `git push`

## Task 6: Implement Translation and TTS API handlers
- [x] 6.1 Create `packages/backend/src/handlers/translate.ts` — POST /translate: invoke Bedrock for German-to-English translation, cache result in DynamoDB Translations table
- [x] 6.2 Create `packages/backend/src/handlers/tts.ts` — POST /tts: invoke Polly with German neural voice, cache audio in S3 audio-cache bucket, return presigned URL
- [x] 6.3 Create `packages/backend/src/services/translation-cache.ts` — check DynamoDB cache before calling Bedrock, store new translations
- [x] 6.4 Create `packages/backend/src/services/tts-cache.ts` — check S3 cache (by text hash) before calling Polly, store new audio
- [x] 6.5 Write unit tests for translation and TTS handlers
- [-] 6.6 Git commit and push: `git add -A` then `git commit -m "feat(03.6): Translation and TTS API handlers"` then `git push`

## Task 7: Implement Exercise API handlers
- [~] 7.1 Create `packages/backend/src/handlers/exercises-generate.ts` — POST /exercises/generate: invoke Bedrock to generate vocabulary, fill-blank, and listening exercises from session vocabulary
- [~] 7.2 Create `packages/backend/src/handlers/exercises-submit.ts` — POST /exercises/{id}/submit: validate answers, calculate correct/incorrect, store results
- [~] 7.3 Create `packages/backend/src/handlers/exercises-get.ts` — GET /exercises/{id}: fetch exercise set
- [~] 7.4 Create `packages/backend/src/models/exercise.ts` — Zod schemas for exercise types and answers
- [~] 7.5 Write unit tests for exercise handlers
- [~] 7.6 Git commit and push: `git add -A` then `git commit -m "feat(03.7): Exercise API handlers"` then `git push`

## Task 8: Implement dual-write sync handler
- [~] 8.1 Create `packages/backend/src/services/dual-write.ts` — after each DynamoDB/S3 write, send SQS message to sync queue with operation details
- [~] 8.2 Create `packages/backend/src/handlers/sync-worker.ts` — SQS-triggered Lambda that mirrors writes to the sync S3 bucket in local-store-compatible format
- [~] 8.3 Write unit tests for dual-write service
- [~] 8.4 Git commit and push: `git add -A` then `git commit -m "feat(03.8): dual-write sync handler"` then `git push`
