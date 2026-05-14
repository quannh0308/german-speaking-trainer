# Development Guide

## Prerequisites

- **Node.js 20+** (see `.nvmrc`)
- **npm** (comes with Node.js)
- **Git LFS** — `brew install git-lfs` / `apt install git-lfs`
- **AWS CLI** — for deployment only
- **AWS CDK CLI** — `npm install -g aws-cdk` (deployment only)

## Local Setup

```bash
git clone https://github.com/quannh0308/german-speaking-trainer.git
cd GermanLearningApp

git lfs install
npm install
```

## Running Locally

The app runs in **local mode** without any AWS account:

```bash
cd packages/frontend
VITE_API_MODE=local npx vite
```

This starts the Vite dev server at `http://localhost:5173` with:
- Mock API (simulated responses, no network calls)
- Local content from `data/content/*.json`
- Simulated scoring (always returns ~80%)
- Hot module replacement enabled

## Running in AWS Mode

Requires a deployed backend (see [DEPLOYMENT.md](./DEPLOYMENT.md)):

```bash
cd packages/frontend
VITE_API_MODE=aws \
VITE_API_URL=https://xxx.execute-api.region.amazonaws.com/prod \
VITE_COGNITO_USER_POOL_ID=region_xxx \
VITE_COGNITO_CLIENT_ID=xxx \
npx vite
```

## Environment Variables

### Frontend (`packages/frontend`)

| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_API_MODE` | `local` or `aws` | `aws` |
| `VITE_API_URL` | API Gateway base URL | — |
| `VITE_COGNITO_USER_POOL_ID` | Cognito User Pool ID | — |
| `VITE_COGNITO_CLIENT_ID` | Cognito App Client ID | — |

### Backend (Lambda environment, set by CDK)

| Variable | Description |
|----------|-------------|
| `CONTENT_TABLE_NAME` | DynamoDB content table |
| `SCORES_TABLE_NAME` | DynamoDB scores table |
| `EXERCISES_TABLE_NAME` | DynamoDB exercises table |
| `TRANSLATIONS_TABLE_NAME` | DynamoDB translations table |
| `MEDIA_BUCKET` | S3 media bucket |
| `AUDIO_CACHE_BUCKET` | S3 TTS cache bucket |
| `RECORDINGS_BUCKET` | S3 recordings bucket |
| `SYNC_QUEUE_URL` | SQS dual-write queue URL |
| `ALLOWED_ORIGIN` | CORS allowed origin (CloudFront domain in prod, `*` locally) |

## Project Structure

```
GermanLearningApp/
├── packages/
│   ├── frontend/          # React SPA
│   │   ├── src/
│   │   │   ├── components/   # UI components
│   │   │   ├── hooks/        # Custom React hooks
│   │   │   ├── services/     # API client (provider, mock, real)
│   │   │   ├── stores/       # State management
│   │   │   └── pages/        # Route pages
│   │   ├── vite.config.ts
│   │   └── tailwind.config.js
│   ├── backend/           # Lambda functions
│   │   └── src/
│   │       ├── handlers/     # Lambda entry points
│   │       ├── services/     # Business logic
│   │       ├── models/       # Zod schemas + types
│   │       └── utils/        # DynamoDB, S3, CORS helpers
│   ├── infrastructure/    # CDK stacks
│   │   ├── lib/stacks/       # 5 CDK stacks
│   │   └── bin/              # CDK app entry
│   ├── cli/               # CLI tools
│   │   └── src/
│   │       ├── commands/     # sync-push, sync-pull, import-content, post-deploy
│   │       ├── importers/    # DW, Bundestag, YouTube importers
│   │       └── utils/        # local-store, media-download, transcription
│   └── shared/            # Shared types
├── data/                  # Local data store (Git LFS for media)
├── vitest.config.ts       # Test configuration
├── tsconfig.json          # Root TypeScript config
└── package.json           # Monorepo root (npm workspaces)
```

## Common Dev Tasks

### Run tests
```bash
npx vitest run                    # All tests
npx vitest run --reporter=verbose # Verbose output
npx vitest                        # Watch mode
```

### Run a specific package's tests
```bash
npx vitest run packages/backend
npx vitest run packages/cli
```

### Type check
```bash
npx tsc --noEmit -p packages/frontend/tsconfig.json
npx tsc --noEmit -p packages/backend/tsconfig.json
```

### Lint
```bash
npx eslint packages/
```

### Sync data to AWS
```bash
npm run sync:push          # Upload local → AWS
npm run sync:pull          # Download AWS → local
npm run sync:push -- --force  # Force full re-upload
```

### Import external content
```bash
cd packages/cli
npx ts-node src/commands/import-content.ts --url "https://..." --license personal-use-only
```

## Debugging

- Frontend: Vite dev server has source maps enabled. Use browser DevTools.
- Backend: Lambda logs go to CloudWatch. Use `aws logs tail` for live tailing.
- Local mode: All mock API logic is in `packages/frontend/src/services/mock-api.ts`.
- Tests: Run `npx vitest --ui` for the Vitest UI dashboard.

## Keyboard Shortcuts (Speaking Player)

| Key | Action |
|-----|--------|
| `Space` | Play / Pause |
| `R` | Start / Stop recording |
| `Escape` | Cancel current recording |
| `←` / `→` | Previous / Next segment |

Implemented in `packages/frontend/src/hooks/useKeyboardShortcuts.ts`.

## Dark Mode

The app supports system preference detection and manual toggle:
- CSS custom properties define all colors
- Toggle in Settings page (`packages/frontend/src/pages/Settings.tsx`)
- Preference stored in localStorage
- Tailwind `dark:` variants used throughout components

## Session Recovery

If the browser tab crashes or is accidentally closed during a session:
- `session-recovery.ts` checkpoints progress to localStorage every segment
- On reload, a resume prompt appears if an incomplete session is detected
- User can resume from last checkpoint or start fresh

## Onboarding

First-time users see a guided walkthrough (`packages/frontend/src/components/Onboarding.tsx`):
- Detected via localStorage flag
- Explains the speaking practice flow
- Shows mic permission prompt
- Dismissed permanently after completion
