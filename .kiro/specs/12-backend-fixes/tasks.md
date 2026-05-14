# Backend Fixes — Scoring consistency, async Transcribe, security hardening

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
> **Prerequisites:** Specs 01-08 completed.

---

## Task 1: Fix maxScore calculation inconsistency
- [ ] 1.1 Audit `packages/backend/src/services/scoring-engine.ts` — document current maxScore formula (sum of word character lengths, no spaces)
- [ ] 1.2 Audit `packages/backend/src/handlers/content-generate.ts` — document current maxScore formula used during generation
- [ ] 1.3 Standardize on one formula: `maxScore = sum of germanText.replace(/\s/g, '').length for each segment` (character count excluding whitespace)
- [ ] 1.4 Update content-generate.ts to use the standardized formula
- [ ] 1.5 Update scoring-engine.ts to use the same standardized formula
- [ ] 1.6 Update sample content JSON files in `data/content/` to use correct maxScore values
- [ ] 1.7 Update all affected unit tests
- [ ] 1.8 Git commit and push: `git add -A` then `git commit -m "fix(12.1): standardize maxScore calculation"` then `git push`

## Task 2: Convert Transcribe to async pattern
- [ ] 2.1 Refactor `packages/backend/src/services/transcribe.ts` — replace synchronous polling with start-job + callback pattern
- [ ] 2.2 Create `packages/backend/src/handlers/session-analyze-start.ts` — starts Transcribe job, stores job ID in DynamoDB, returns 202 Accepted with job ID
- [ ] 2.3 Create `packages/backend/src/handlers/session-analyze-status.ts` — GET endpoint that checks Transcribe job status and returns result when complete
- [ ] 2.4 Update `packages/infrastructure/` CDK stack — add new Lambda for status endpoint, add API Gateway route `GET /sessions/{id}/analyze/{jobId}`
- [ ] 2.5 Update frontend `recording-flow.ts` — poll status endpoint every 2s until complete (max 30 attempts = 60s timeout)
- [ ] 2.6 Update mock API to simulate async pattern (immediate completion after 1 poll)
- [ ] 2.7 Update all affected unit tests
- [ ] 2.8 Git commit and push: `git add -A` then `git commit -m "fix(12.2): async Transcribe pattern"` then `git push`

## Task 3: Security hardening
- [ ] 3.1 Create `packages/backend/src/utils/cors.ts` — CORS helper that reads allowed origin from environment variable `ALLOWED_ORIGIN` (defaults to `*` for local dev)
- [ ] 3.2 Update all Lambda handlers to use the CORS helper instead of hardcoded `*`
- [ ] 3.3 Update CDK stack to pass CloudFront domain as `ALLOWED_ORIGIN` env var to all Lambdas
- [ ] 3.4 Create `packages/backend/src/utils/sanitize.ts` — input sanitization utility that strips control characters and limits string length
- [ ] 3.5 Apply sanitization to all endpoints that pass user input to Bedrock prompts: translate, session-analyze, exercises-generate
- [ ] 3.6 Add request body size validation (max 1MB) to API Gateway configuration in CDK
- [ ] 3.7 Add session ownership validation to session-recording handler — verify session belongs to authenticated user before generating presigned URL
- [ ] 3.8 Write unit tests for CORS helper and sanitization utility
- [ ] 3.9 Git commit and push: `git add -A` then `git commit -m "fix(12.3): security hardening"` then `git push`

## Task 4: Verify backend fixes
- [ ] 4.1 Run `npx tsc --noEmit` across backend and infrastructure packages
- [ ] 4.2 Run `npx vitest run` — verify all tests pass
- [ ] 4.3 Git commit and push: `git add -A` then `git commit -m "fix(12.4): verify backend fixes"` then `git push`
