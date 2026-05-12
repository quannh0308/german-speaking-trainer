# Project Scaffold — Monorepo, dependencies, directory structure, Git LFS

#[[file:.kiro/specs/german-speaking-trainer/requirements.md]]
#[[file:.kiro/specs/german-speaking-trainer/design.md]]

> **All tasks in this file can be executed with "run all tasks".** No external services or human interaction required.
>
> ## ⚠️ Important Notes
>
> **Command line caution:** The terminal is not good with running long multi-line commands — it tends to ENTER too early, leaving the long command hanging forever. Break long commands into short, single-line commands. Never paste multi-line commands. If a command is long, write it to a shell script file first, then execute the script.
>
> **Commit after each task:** After completing each top-level task (e.g., after all of Task 1, after all of Task 2), commit and push all changes with a descriptive commit message. Do NOT commit after individual subtasks (e.g., not after 1.1 or 2.3). Each task has an explicit commit subtask at the end as a reminder.
>
> **Prerequisites:** Node.js 20+, npm, Git LFS installed (`brew install git-lfs`).

---

## Task 1: Initialize monorepo with workspaces
- [ ] 1.1 Create root `package.json` with npm workspaces configuration pointing to `packages/frontend`, `packages/backend`, `packages/infrastructure`, `packages/cli`
- [ ] 1.2 Create `packages/frontend/package.json` with name `@german-trainer/frontend`
- [ ] 1.3 Create `packages/backend/package.json` with name `@german-trainer/backend`
- [ ] 1.4 Create `packages/infrastructure/package.json` with name `@german-trainer/infrastructure`
- [ ] 1.5 Create `packages/cli/package.json` with name `@german-trainer/cli`
- [ ] 1.6 Create `.nvmrc` with Node.js version 20
- [ ] 1.7 Git commit and push: `git add -A` then `git commit -m "feat(01.1): initialize monorepo with workspaces"` then `git push`

## Task 2: Configure Git LFS and local data store structure
- [ ] 2.1 Run `git lfs install` to initialize Git LFS in the repo
- [ ] 2.2 Create `.gitattributes` with LFS tracking rules for: `data/**/*.mp3`, `data/**/*.mp4`, `data/**/*.webm`, `data/**/*.wav`, `data/**/*.ogg`, `data/**/*.jpg`, `data/**/*.png`
- [ ] 2.3 Create local data store directory structure with `.gitkeep` files: `data/content/media/`, `data/recordings/`, `data/tts-cache/`, `data/scores/sessions/`, `data/scores/weekly/`, `data/exercises/`, `data/translations/`, `data/config/`
- [ ] 2.4 Create `data/config/preferences.json` with default preferences (empty object)
- [ ] 2.5 Create `data/config/licensing.json` with disclaimer text and license type definitions
- [ ] 2.6 Git commit and push: `git add -A` then `git commit -m "feat(01.2): configure Git LFS and local data store"` then `git push`

## Task 3: Install shared dependencies
- [ ] 3.1 Install root dev dependencies: `typescript`, `vitest`, `@types/node`
- [ ] 3.2 Create root `tsconfig.json` with strict mode, ES2022 target, project references
- [ ] 3.3 Create root `vitest.config.ts` with workspace configuration
- [ ] 3.4 Update `.gitignore` to include: `node_modules/`, `dist/`, `build/`, `.env`, `*.log`, `cdk.out/`
- [ ] 3.5 Git commit and push: `git add -A` then `git commit -m "feat(01.3): install shared dependencies and config"` then `git push`

## Task 4: Create shared types package
- [ ] 4.1 Create `packages/shared/package.json` with name `@german-trainer/shared`
- [ ] 4.2 Create `packages/shared/src/types.ts` with TypeScript interfaces: `ContentItem`, `ContentSegment`, `Word`, `Score`, `Session`, `Exercise`, `LicenseType` (owned | cc-educational | public-domain | personal-use-only)
- [ ] 4.3 Create `packages/shared/src/constants.ts` with topic categories, difficulty levels, license definitions
- [ ] 4.4 Create `packages/shared/tsconfig.json`
- [ ] 4.5 Update root `package.json` workspaces to include `packages/shared`
- [ ] 4.6 Git commit and push: `git add -A` then `git commit -m "feat(01.4): create shared types package"` then `git push`

## Task 5: Verify project structure and TypeScript compilation
- [ ] 5.1 Run `npx tsc --noEmit` from root to verify TypeScript compiles
- [ ] 5.2 Create a minimal test file `packages/shared/src/types.test.ts` that validates type exports
- [ ] 5.3 Run `npx vitest run` to verify test framework works
- [ ] 5.4 Create `README.md` with project overview, prerequisites, and getting started instructions
- [ ] 5.5 Git commit and push: `git add -A` then `git commit -m "feat(01.5): verify build and test setup"` then `git push`
