# Local Dev Mode — Mock API layer for offline frontend development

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
> **Prerequisites:** Specs 01-08 completed. Sample content JSON files exist in data/content/.

---

## Task 1: Create local data service
- [ ] 1.1 Create `packages/frontend/src/services/local-data.ts` — reads content JSON files from `data/content/` via Vite's import.meta.glob or fetch from dev server static path
- [ ] 1.2 Implement `listContent()` — returns all content items from local JSON files with filtering by topic and difficulty
- [ ] 1.3 Implement `getContent(id)` — returns full content item with segments from local JSON
- [ ] 1.4 Implement `getMediaUrl(path)` — returns local dev server URL for media files in `data/content/media/`
- [ ] 1.5 Write unit tests for local data service
- [ ] 1.6 Git commit and push: `git add -A` then `git commit -m "feat(10.1): local data service"` then `git push`

## Task 2: Create mock API adapter
- [ ] 2.1 Create `packages/frontend/src/services/mock-api.ts` — implements the same interface as `api.ts` but returns local/mock data
- [ ] 2.2 Mock auth: bypass Cognito, return a hardcoded user session (no login required in local mode)
- [ ] 2.3 Mock session API: create sessions in memory, return session IDs
- [ ] 2.4 Mock scoring: accept recordings, return deterministic scores (80% of maxScore) with per-word feedback (all words marked "correct")
- [ ] 2.5 Mock TTS: return placeholder audio URL or use Web Speech API synthesis as fallback
- [ ] 2.6 Mock translation: return pre-stored translations from content JSON word data, or return "[translation unavailable]" for unknown words
- [ ] 2.7 Mock exercise generation: return a fixed set of sample exercises based on content vocabulary
- [ ] 2.8 Write unit tests for mock API adapter
- [ ] 2.9 Git commit and push: `git add -A` then `git commit -m "feat(10.2): mock API adapter"` then `git push`

## Task 3: Environment-based API switching
- [ ] 3.1 Create `packages/frontend/src/services/api-provider.ts` — factory that returns either real API or mock API based on `VITE_API_MODE` env var
- [ ] 3.2 Update `.env.development` to set `VITE_API_MODE=local` by default
- [ ] 3.3 Create `.env.production` with `VITE_API_MODE=aws`
- [ ] 3.4 Update all pages/components to import API through the provider instead of directly
- [ ] 3.5 Update `packages/frontend/vite.config.ts` to serve `data/` directory as static assets in dev mode
- [ ] 3.6 Write integration test: verify app renders content list in local mode without network calls
- [ ] 3.7 Git commit and push: `git add -A` then `git commit -m "feat(10.3): environment-based API switching"` then `git push`

## Task 4: Mock scores and session persistence
- [ ] 4.1 Create `packages/frontend/src/services/local-storage.ts` — persist session scores to localStorage in local mode
- [ ] 4.2 Implement mock score summary: read from localStorage, calculate cumulative and weekly scores
- [ ] 4.3 Implement mock score history: store completed sessions with timestamps
- [ ] 4.4 Write unit tests for local storage service
- [ ] 4.5 Git commit and push: `git add -A` then `git commit -m "feat(10.4): mock scores and session persistence"` then `git push`

## Task 5: Verify local dev mode end-to-end
- [ ] 5.1 Run `npx tsc --noEmit` in frontend package — verify no type errors
- [ ] 5.2 Run `npx vitest run` — verify all tests pass
- [ ] 5.3 Verify `npm run dev` starts and renders content browser with sample content (manual check description in comments)
- [ ] 5.4 Git commit and push: `git add -A` then `git commit -m "feat(10.5): verify local dev mode"` then `git push`
