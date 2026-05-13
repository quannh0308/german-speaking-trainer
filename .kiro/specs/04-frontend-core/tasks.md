# Frontend Core — React app, auth, content browser, licensing disclaimer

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
> **Prerequisites:** Spec 01-project-scaffold completed.

---

## Task 1: Initialize React + Vite project
- [x] 1.1 Initialize Vite project in `packages/frontend` with React + TypeScript template
- [x] 1.2 Install dependencies: `react-router-dom`, `@aws-amplify/auth` (for Cognito), `tailwindcss`, `postcss`, `autoprefixer`
- [x] 1.3 Configure Tailwind CSS with `tailwind.config.js` and `postcss.config.js`
- [x] 1.4 Create `packages/frontend/src/main.tsx` entry point with React Router
- [x] 1.5 Create `packages/frontend/vite.config.ts` with proxy configuration for local API development
- [x] 1.6 Git commit and push: `git add -A` then `git commit -m "feat(04.1): initialize React Vite project"` then `git push`

## Task 2: Implement app shell and routing
- [x] 2.1 Create `packages/frontend/src/components/Layout.tsx` — app shell with navigation bar (Content, Scores, Settings links)
- [x] 2.2 Create `packages/frontend/src/pages/ContentBrowser.tsx` — placeholder page
- [x] 2.3 Create `packages/frontend/src/pages/ScoresDashboard.tsx` — placeholder page
- [x] 2.4 Create `packages/frontend/src/pages/Settings.tsx` — placeholder page
- [x] 2.5 Create `packages/frontend/src/App.tsx` with React Router routes wrapping Layout
- [x] 2.6 Git commit and push: `git add -A` then `git commit -m "feat(04.2): app shell and routing"` then `git push`

## Task 3: Implement Cognito authentication flow
- [x] 3.1 Create `packages/frontend/src/services/auth.ts` — Amplify Auth configuration with Cognito user pool ID and client ID (from environment variables)
- [x] 3.2 Create `packages/frontend/src/hooks/useAuth.ts` — custom hook for login, logout, session state, token refresh
- [x] 3.3 Create `packages/frontend/src/components/LoginPage.tsx` — simple login form (email + password)
- [x] 3.4 Create `packages/frontend/src/components/ProtectedRoute.tsx` — route guard that redirects to login if not authenticated
- [x] 3.5 Wrap all app routes with ProtectedRoute
- [x] 3.6 Git commit and push: `git add -A` then `git commit -m "feat(04.3): Cognito authentication flow"` then `git push`

## Task 4: Create API client service layer
- [x] 4.1 Create `packages/frontend/src/services/api.ts` — base API client with auth token injection, error handling, base URL configuration
- [x] 4.2 Create `packages/frontend/src/services/content-api.ts` — typed methods: listContent(filters), getContent(id)
- [x] 4.3 Create `packages/frontend/src/services/session-api.ts` — typed methods: createSession(contentId), uploadRecording(sessionId, blob), analyzeRecording(sessionId)
- [x] 4.4 Create `packages/frontend/src/services/scores-api.ts` — typed methods: getScoresSummary(), getContentScores(contentId)
- [x] 4.5 Create `packages/frontend/src/services/translate-api.ts` — typed methods: translate(text), getTTS(text)
- [x] 4.6 Create `packages/frontend/src/services/exercises-api.ts` — typed methods: generateExercises(sessionId), submitExercises(id, answers), getExercises(id)
- [x] 4.7 Git commit and push: `git add -A` then `git commit -m "feat(04.4): API client service layer"` then `git push`

## Task 5: Implement Content Browser page
- [x] 5.1 Create `packages/frontend/src/components/TopicTabs.tsx` — tab bar for topic categories (Political/Economic, Science, Daily Life, All)
- [x] 5.2 Create `packages/frontend/src/components/ContentCard.tsx` — card component showing: thumbnail, title, difficulty badge, progress bar (score/maxScore), licensing badge (monetizable green / personal-use yellow)
- [x] 5.3 Create `packages/frontend/src/components/DifficultyBadge.tsx` — colored badge (beginner=green, intermediate=yellow, advanced=red)
- [x] 5.4 Create `packages/frontend/src/components/LicenseBadge.tsx` — badge showing "Monetizable" (green) or "Personal Use" (yellow) based on content license field
- [x] 5.5 Implement `ContentBrowser.tsx` page: fetch content list, render TopicTabs + grid of ContentCards, handle topic/difficulty filtering
- [x] 5.6 Add loading states and empty states
- [x] 5.7 Git commit and push: `git add -A` then `git commit -m "feat(04.5): Content Browser page"` then `git push`

## Task 6: Implement licensing disclaimer banner
- [x] 6.1 Create `packages/frontend/src/components/DisclaimerBanner.tsx` — persistent dismissible banner with text: "This application contains imported third-party content used for personal educational purposes only. Such content is NOT licensed for commercial redistribution. AI-generated content is fully owned and monetizable."
- [x] 6.2 Store dismissal state in localStorage so it doesn't reappear after dismissal
- [x] 6.3 Show banner on first launch (no localStorage key found)
- [x] 6.4 Add disclaimer section to Settings page with full licensing explanation and ability to re-show banner
- [-] 6.5 Git commit and push: `git add -A` then `git commit -m "feat(04.6): licensing disclaimer banner"` then `git push`

## Task 7: Verify frontend builds and renders
- [~] 7.1 Run `cd packages/frontend && npm run build` to verify production build succeeds
- [~] 7.2 Run `npx tsc --noEmit` to verify TypeScript compilation
- [~] 7.3 Verify dev server starts and renders the app shell with routing
- [~] 7.4 Git commit and push: `git add -A` then `git commit -m "feat(04.7): verify frontend build"` then `git push`
