# Data Synchronization — Sync CLI tools, Git LFS integration, dual-write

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

## Task 1: Set up CLI package and shared sync utilities
- [ ] 1.1 Install dependencies in `packages/cli`: `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, `@aws-sdk/client-s3`, `commander`, `ora` (spinner), `chalk`
- [ ] 1.2 Create `packages/cli/tsconfig.json` with strict mode, ES2022 target
- [ ] 1.3 Create `packages/cli/src/utils/aws-clients.ts` — shared DynamoDB and S3 client initialization from environment/profile
- [ ] 1.4 Create `packages/cli/src/utils/local-store.ts` — helpers for reading/writing local data directory structure, path resolution
- [ ] 1.5 Create `packages/cli/src/utils/hash.ts` — MD5/SHA256 hash utility for comparing local vs remote files (ETag comparison)
- [ ] 1.6 Git commit and push: `git add -A` then `git commit -m "feat(07.1): CLI package setup and utilities"` then `git push`

## Task 2: Implement sync-pull CLI
- [ ] 2.1 Create `packages/cli/src/commands/sync-pull.ts` — main sync-pull command using Commander
- [ ] 2.2 Implement DynamoDB export: scan all tables (Content, Scores, Exercises, Translations) → write each record as a JSON file in the matching local directory
- [ ] 2.3 Implement S3 download: list all objects in media, audio-cache, recordings, and sync buckets → download each to matching local path under `data/`
- [ ] 2.4 Implement incremental pull: compare S3 ETag with local file hash, skip unchanged files
- [ ] 2.5 Show progress with ora spinner: "Pulling DynamoDB records... (42/42)", "Downloading S3 objects... (15/128)"
- [ ] 2.6 Write unit tests for sync-pull logic with mocked AWS responses
- [ ] 2.7 Git commit and push: `git add -A` then `git commit -m "feat(07.2): sync-pull CLI"` then `git push`

## Task 3: Implement sync-push CLI
- [ ] 3.1 Create `packages/cli/src/commands/sync-push.ts` — main sync-push command using Commander
- [ ] 3.2 Implement DynamoDB import: read all JSON files from local data directories → batch-write to corresponding DynamoDB tables
- [ ] 3.3 Implement S3 upload: read all binary files from `data/content/media/`, `data/recordings/`, `data/tts-cache/` → upload to corresponding S3 buckets
- [ ] 3.4 Implement incremental push: compute local file hash, compare with S3 ETag, skip unchanged files
- [ ] 3.5 Show progress with ora spinner: "Pushing to DynamoDB... (42/42)", "Uploading to S3... (15/128)"
- [ ] 3.6 Write unit tests for sync-push logic with mocked AWS responses
- [ ] 3.7 Git commit and push: `git add -A` then `git commit -m "feat(07.3): sync-push CLI"` then `git push`

## Task 4: Implement post-deploy auto-import
- [ ] 4.1 Create `packages/cli/src/commands/post-deploy.ts` — detect if local `data/` directory has content, if so run sync-push automatically
- [ ] 4.2 Add npm script in root `package.json`: `"sync:push": "cd packages/cli && npx ts-node src/commands/sync-push.ts"`
- [ ] 4.3 Add npm script: `"sync:pull": "cd packages/cli && npx ts-node src/commands/sync-pull.ts"`
- [ ] 4.4 Add npm script: `"post-deploy": "cd packages/cli && npx ts-node src/commands/post-deploy.ts"`
- [ ] 4.5 Document sync workflow in README: deploy → post-deploy auto-imports → sync:pull for ongoing backup
- [ ] 4.6 Git commit and push: `git add -A` then `git commit -m "feat(07.4): post-deploy auto-import"` then `git push`

## Task 5: Write integration tests for sync cycle
- [ ] 5.1 Create `packages/cli/src/__tests__/sync-cycle.test.ts` — test with mocked AWS: write local data → sync-push → verify DynamoDB/S3 state → sync-pull to new directory → verify identical
- [ ] 5.2 Test edge cases: empty local store, large files, special characters in filenames
- [ ] 5.3 Test idempotency: run sync-push twice, verify no duplicate writes
- [ ] 5.4 Git commit and push: `git add -A` then `git commit -m "feat(07.5): sync cycle integration tests"` then `git push`
