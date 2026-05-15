# Architecture

## System Overview

German Speaking Trainer is a serverless web application for learning German through speaking practice. It uses a React SPA frontend backed by AWS Lambda functions, with AI services for speech analysis, translation, and content generation.

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Frontend (React SPA)                      │
│  Content Browser │ Speaking Player │ Scoring │ Exercises      │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTPS
┌──────────────────────────┴──────────────────────────────────┐
│                  API Gateway (REST, Cognito auth)             │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────┴──────────────────────────────────┐
│                     Lambda Functions                          │
│  Content │ Sessions │ Scores │ Exercises │ TTS │ Translate    │
└──┬────────────┬──────────────┬───────────────┬──────────────┘
   │            │              │               │
┌──┴───┐  ┌────┴────┐  ┌─────┴─────┐  ┌─────┴──────┐
│DynamoDB│ │   S3    │  │  Bedrock  │  │ Transcribe │
│(4 tbl)│ │(4 bkt)  │  │ (Claude)  │  │  + Polly   │
└────────┘ └─────────┘  └───────────┘  └────────────┘
                           │
                    ┌──────┴──────┐
                    │  SQS Queue  │
                    │ (dual-write)│
                    └─────────────┘
```

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 + TypeScript + Vite + Tailwind CSS 4 |
| API | AWS API Gateway (REST) + Lambda (Node.js 20) |
| Database | DynamoDB (4 tables, PAY_PER_REQUEST) |
| Object Storage | S3 (4 buckets: media, audio-cache, recordings, sync) |
| Speech Analysis | Amazon Transcribe + Bedrock (Claude) |
| TTS | Amazon Polly (German neural voice) |
| Translation | Amazon Bedrock (Claude) |
| Content Generation | Bedrock (text) + Polly (audio) + Bedrock (images) |
| Auth | Amazon Cognito (single-user pool) |
| CDN | CloudFront (frontend hosting) |
| Infrastructure | AWS CDK (TypeScript) |
| Local Storage | JSON files + Git LFS for binary media |
| Testing | Vitest + @testing-library/react |
| Validation | Zod v4 |

## Monorepo Structure

```
packages/
├── frontend/          React SPA (Vite + Tailwind)
├── backend/           Lambda handlers + services + models
├── infrastructure/    CDK stacks (5 stacks)
├── cli/               Data sync + content import tools
└── shared/            Shared TypeScript types
```

## Speaking Player Architecture (Spec 11)

The core learning experience uses a state machine pattern:

```
┌──────┐    ┌─────────┐    ┌────────┐    ┌───────────┐    ┌─────────┐
│ idle │───>│ playing │───>│ paused │───>│ recording │───>│ scoring │
└──────┘    └─────────┘    └────────┘    └───────────┘    └────┬────┘
                                                               │
                                              ┌────────────────┘
                                              ▼
                                    ┌──────────────────┐
                                    │ next segment OR  │
                                    │ session complete  │
                                    └──────────────────┘
```

Key components:
- `useSessionStateMachine` — orchestrates segment-by-segment flow
- `useKeyboardShortcuts` — Space (play/pause), R (record), Escape (cancel)
- `SessionControls` — playback speed (0.5x–1.5x), mic level indicator
- `session-recovery.ts` — localStorage checkpoint, resume prompt on reload

## UX Layer (Spec 13)

- **Dark mode**: CSS custom properties + system preference detection + manual toggle (Settings page)
- **Onboarding**: First-time user detection via localStorage flag, guided walkthrough
- **Session recovery**: Periodic checkpoint to localStorage, resume prompt if session interrupted

## Component Relationships

### Frontend → Backend
- Frontend uses `api-provider.ts` to route calls to either real API (AWS mode) or mock API (local mode) based on `VITE_API_MODE` env var.
- Real API calls go through API Gateway with Cognito JWT auth.

### Backend → Storage
- Lambda handlers read/write DynamoDB via `@aws-sdk/client-dynamodb`.
- Media files served via S3 presigned URLs.
- Dual-write service queues sync events to SQS for local store mirroring.

### Backend → AI Services
- Scoring: Transcribe (async start + poll) → Bedrock (pronunciation comparison).
- Translation: Bedrock (Claude) with caching in DynamoDB.
- TTS: Polly (German neural voice) with S3 caching.
- Content generation: Bedrock (text) → Polly (audio) → Bedrock (images).

### Security Layer (Spec 12)
- **CORS**: `packages/backend/src/utils/cors.ts` — reads `ALLOWED_ORIGIN` env var (defaults to `*` for local dev, set to CloudFront domain in production)
- **Input sanitization**: `packages/backend/src/utils/sanitize.ts` — strips control characters, limits string length before passing to Bedrock
- **Request size limit**: API Gateway configured with 1MB max body
- **Session ownership**: Recording handler validates session belongs to authenticated user

## Data Flow

### Speaking Practice Flow (Async)
```
User records audio → S3 presigned upload → POST /sessions/{id}/analyze
  → Returns 202 Accepted + jobId
  → Frontend polls GET /sessions/{id}/analyze/{jobId} every 2s (max 30 attempts)
  → Transcribe (audio → text, async job) → Bedrock (compare vs expected)
  → Score calculated → DynamoDB write + SQS sync event → Poll returns result
```

### Content Generation Flow
```
POST /content/generate → Bedrock (generate German text + translation)
  → Polly (generate audio with speech marks)
  → Bedrock (generate cover image)
  → Store in DynamoDB + S3 → Response
```

## Local vs AWS Mode

| Aspect | Local Mode | AWS Mode |
|--------|-----------|----------|
| API calls | Mock API (in-memory + local JSON) | Real Lambda via API Gateway |
| Data | `data/` directory (JSON files) | DynamoDB + S3 |
| Auth | Always authenticated (mock user) | Cognito JWT |
| Speech scoring | Simulated (80% score) | Real Transcribe + Bedrock |
| TTS | Silent (returns empty audio URL) | Real Polly |
| Env var | `VITE_API_MODE=local` | `VITE_API_MODE=aws` (default) |

## Infrastructure Stacks

| Stack | Resources |
|-------|-----------|
| `StorageStack` | 4 DynamoDB tables + 4 S3 buckets |
| `APIStack` | API Gateway + Lambda functions + SQS queues |
| `AuthStack` | Cognito User Pool + App Client |
| `AIStack` | IAM policies for Bedrock, Transcribe, Polly |
| `FrontendStack` | CloudFront distribution + S3 static hosting |

## Scoring Stack (GermanTrainer-Scoring)

**Purpose:** Phoneme-level pronunciation assessment using ML models.

**Components:**
- ECR Repository: `german-trainer-scoring` (Docker container)
- SageMaker Serverless Endpoint: Whisper + Montreal Forced Aligner
- IAM Role: S3 read access to recordings bucket

**Container:** Python 3.11 + Whisper tiny + MFA German models + Flask

**Data Flow:**
```
Lambda → SageMaker InvokeEndpoint → Container reads audio from S3 → Whisper + MFA → Return scores
```

**Scaling:** Serverless (0 instances when idle, auto-scales on demand, max 2 concurrent)
