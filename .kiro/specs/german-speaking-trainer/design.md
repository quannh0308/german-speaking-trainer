# Design Document: German Speaking Trainer

## Overview

This document describes the technical design for the German Speaking Trainer web application. The system follows a serverless architecture on AWS with a React-based frontend, using AI services for speech analysis, translation, and content generation. All data is dual-stored locally (GitHub) and remotely (AWS) to enable easy redeployment.

## Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Frontend (React SPA)                      │
│  Content Browser │ Speaking Player │ Scoring │ Exercises      │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTPS (API Gateway)
┌──────────────────────────┴──────────────────────────────────┐
│                     API Layer (Lambda)                        │
│  Content API │ Session API │ Score API │ Exercise API         │
└──────┬───────────┬──────────────┬───────────────┬───────────┘
       │           │              │               │
┌──────┴───┐ ┌────┴────┐  ┌─────┴─────┐  ┌─────┴──────┐
│ DynamoDB │ │   S3    │  │  Bedrock  │  │ Transcribe │
│ (data)   │ │ (media) │  │ (AI/LLM)  │  │ (speech)   │
└──────────┘ └─────────┘  └───────────┘  └────────────┘
```

### Technology Stack

| Layer | Technology | Rationale |
|-------|-----------|-----------|
| Frontend | React + TypeScript + Vite | Modern SPA framework, extensible to React Native for mobile |
| Styling | Tailwind CSS | Rapid UI development, responsive design |
| API | AWS API Gateway + Lambda (Node.js) | Serverless, pay-per-use, CDK-native |
| Database | DynamoDB | Serverless NoSQL, easy export/import for redeployment |
| Media Storage | S3 | Audio/video storage, presigned URLs for playback |
| Speech Analysis | Amazon Transcribe + Bedrock | Transcription + LLM-based pronunciation scoring |
| TTS | Amazon Polly | High-quality German speech synthesis |
| Translation | Amazon Bedrock (Claude) | Context-aware German-to-English translation |
| Content Generation | Amazon Bedrock (Claude) + Polly | Text generation + audio synthesis |
| Infrastructure | AWS CDK (TypeScript) | Infrastructure as code, single-command deployment |
| Local Storage | JSON + binary blobs in Git repo (Git LFS for media) | Full clone of AWS state — structured data as JSON, binary assets (audio, video, recordings, TTS cache) as files. Survives AWS account deletion. |
| Auth | Amazon Cognito (single user) | Simple auth, extensible to multi-user later |

## Component Design

### 1. Frontend Application

#### 1.1 Content Browser Component

- Displays Content_Items in a grid/list view organized by topic tabs
- Filters: topic category, difficulty level, completion status
- Shows progress indicators (score achieved vs. max score) per item
- Shows licensing badge per item: "Monetizable" (green) for AI-generated/owned content, "Personal Use" (yellow) for imported third-party content
- Lazy-loads content metadata from the Content API

#### 1.1.1 Licensing Disclaimer Banner

- A persistent, dismissible banner displayed in the app footer/settings:
  > "This application contains imported third-party content (YouTube, etc.) used for personal educational purposes only. Such content is NOT licensed for commercial redistribution. AI-generated content (text, audio, images) is fully owned and monetizable."
- The disclaimer is visible on first launch and accessible from Settings at any time
- Content_Items with `license: "personal-use-only"` display a small badge indicating non-commercial status

#### 1.2 Speaking Player Component

- Video/audio player with segment-by-segment playback control
- **Video overlay layer**: When playing imported video content, the player renders an overlay on top of the video containing:
  - Current segment German text (subtitle-style, bottom of video)
  - Clickable words within the overlay for inline translation/TTS
  - Recording prompt UI overlaid on paused video frame
  - Score feedback overlay after recording
- For audio-only content (AI-generated): displays a static/generated cover image with the same overlay layer
- Transcript display with highlighted current segment (below video)
- Recording interface using Web Audio API / MediaRecorder API
- Real-time waveform visualization during recording
- Score display after each segment recording
- Replay and re-record controls

#### 1.3 Inline Translation Overlay

- Click handler on each word in the transcript
- Phrase selection via click-and-drag or double-click
- Popover showing: English translation, phonetic guide, TTS play button
- TTS playback triggered on word/phrase selection
- No page navigation — overlay dismisses on click-outside

#### 1.4 Scoring Dashboard

- Per-session score breakdown (segment scores)
- Per-item accumulated score with max score reference
- All-time cumulative score
- Weekly score with historical chart
- Progress visualization (bar charts, streak indicators)

#### 1.5 Exercise View

- Post-session exercise prompt (do or skip)
- Exercise types: vocabulary matching, fill-in-the-blank, listening comprehension
- Immediate feedback on answers
- Summary screen with correct/incorrect counts

### 2. Backend Services

#### 2.1 Content API (Lambda)

**Endpoints:**
- `GET /content` — List content items with filtering (topic, difficulty, page)
- `GET /content/{id}` — Get full content item with transcript, translations, segments
- `POST /content/generate` — Trigger AI content generation for a topic
- `POST /content/import` — Import external content with media URL, license classification, and optional transcript

**Data Model (DynamoDB):**
```
ContentItem {
  PK: "CONTENT#{id}"
  SK: "META"
  title: string
  topic: string (political | science | daily)
  difficulty: string (beginner | intermediate | advanced)
  mediaType: string (video | audio-with-image)
  mediaUrl: string (S3 presigned URL reference — video or audio file)
  coverImageUrl: string (S3 presigned URL — generated image or video thumbnail)
  license: string (owned | cc-educational | public-domain | personal-use-only)
  sourceAttribution: string (e.g., "Deutsche Welle", "Bundestag", "YouTube: {channel}", "AI-generated")
  monetizable: boolean (true if license allows commercial use)
  totalSegments: number
  maxScore: number
  createdAt: string (ISO 8601)
}

ContentSegment {
  PK: "CONTENT#{contentId}"
  SK: "SEG#{segmentIndex}"
  germanText: string
  englishTranslation: string
  startTime: number (ms)
  endTime: number (ms)
  words: Array<{ german: string, english: string, startTime: number, endTime: number }>
}
```

#### 2.2 Session API (Lambda)

**Endpoints:**
- `POST /sessions` — Start a new speaking session for a content item
- `POST /sessions/{id}/recordings` — Upload a segment recording (returns presigned S3 URL)
- `POST /sessions/{id}/analyze` — Trigger speech analysis for a recording
- `GET /sessions/{id}` — Get session state and scores

**Flow:**
1. Frontend records audio segment → uploads to S3 via presigned URL
2. Frontend calls analyze endpoint
3. Lambda invokes Transcribe for speech-to-text
4. Lambda invokes Bedrock to compare transcription vs. expected text and score pronunciation
5. Score is calculated and stored, returned to frontend

#### 2.3 Score API (Lambda)

**Endpoints:**
- `GET /scores/summary` — Get cumulative, weekly, and per-item score summary
- `GET /scores/content/{contentId}` — Get detailed scores for a content item
- `GET /scores/weekly` — Get weekly score history

**Data Model (DynamoDB):**
```
Score {
  PK: "USER#{userId}"
  SK: "SCORE#CONTENT#{contentId}#SESSION#{sessionId}"
  segmentScores: Array<{ segmentIndex: number, score: number, maxScore: number }>
  totalScore: number
  maxScore: number
  completedAt: string (ISO 8601)
}

ScoreSummary {
  PK: "USER#{userId}"
  SK: "SUMMARY#WEEKLY#{yearWeek}"
  weeklyScore: number
  sessionsCompleted: number
}

ScoreSummary {
  PK: "USER#{userId}"
  SK: "SUMMARY#CUMULATIVE"
  totalScore: number
  totalMaxScore: number
  contentItemsCompleted: number
}
```

#### 2.4 Exercise API (Lambda)

**Endpoints:**
- `POST /exercises/generate` — Generate exercises for a completed session
- `POST /exercises/{id}/submit` — Submit exercise answers
- `GET /exercises/{id}` — Get exercise set with questions

**Generation Flow:**
1. After session completion, frontend requests exercise generation
2. Lambda sends session vocabulary/phrases to Bedrock
3. Bedrock generates exercise set (vocabulary, fill-blank, listening)
4. Exercises stored in DynamoDB, returned to frontend

#### 2.5 Translation API (Lambda)

**Endpoints:**
- `POST /translate` — Translate a word or phrase from German to English

**Implementation:**
- Uses Bedrock (Claude) for context-aware translation
- Caches frequent translations in DynamoDB to reduce API calls
- Returns: translation, part of speech, example usage

#### 2.6 TTS API (Lambda)

**Endpoints:**
- `POST /tts` — Generate speech audio for a German word or phrase

**Implementation:**
- Uses Amazon Polly with German (de-DE) neural voice
- Caches generated audio in S3 for repeated requests
- Returns presigned S3 URL for audio playback

### 3. Data Synchronization

#### 3.1 Local Store Structure (Git Repository)

The Local_Store is a **full clone** of everything in AWS — not just metadata, but all binary assets too. This means if AWS disappears tomorrow, you lose nothing.

```
data/
├── content/
│   ├── {contentId}.json          # Content metadata + segments + license info
│   └── media/
│       ├── {contentId}.mp3       # Source audio (Git LFS)
│       ├── {contentId}.mp4       # Source video if applicable (Git LFS)
│       ├── {contentId}.jpg       # Cover image / thumbnail (Git LFS)
│       └── {contentId}/
│           └── seg-{n}.mp3       # Per-segment audio clips (Git LFS)
├── recordings/
│   └── {sessionId}/
│       └── seg-{n}.webm          # Learner's own recordings (Git LFS)
├── tts-cache/
│   └── {hash}.mp3                # Cached Polly TTS audio (Git LFS)
├── scores/
│   ├── sessions/
│   │   └── {sessionId}.json      # Individual session scores
│   ├── cumulative.json           # Running totals
│   └── weekly/
│       └── {year}-W{week}.json   # Weekly summaries
├── exercises/
│   └── {exerciseId}.json         # Generated exercises + results
├── translations/
│   └── cache.json                # Translation cache
└── config/
    ├── preferences.json          # User preferences
    └── licensing.json            # Global licensing config and disclaimer text
```

**Git LFS tracking rules** (`.gitattributes`):
```
data/**/*.mp3 filter=lfs diff=lfs merge=lfs -text
data/**/*.mp4 filter=lfs diff=lfs merge=lfs -text
data/**/*.webm filter=lfs diff=lfs merge=lfs -text
data/**/*.wav filter=lfs diff=lfs merge=lfs -text
data/**/*.ogg filter=lfs diff=lfs merge=lfs -text
data/**/*.jpg filter=lfs diff=lfs merge=lfs -text
data/**/*.png filter=lfs diff=lfs merge=lfs -text
```

**Principle**: Local_Store = exact mirror of S3 + DynamoDB. Every object in S3 has a corresponding file locally. Every DynamoDB record has a corresponding JSON file locally. When you `sync:push` to a fresh AWS account, it reconstructs the full AWS state from local files.

#### 3.2 Sync Strategy

- **Write path**: All writes go to both Local_Store and Remote_Store simultaneously
- **Binary assets**: Every S3 object (audio, video, recordings, TTS cache) is mirrored as a local file under `data/`
- **Structured data**: Every DynamoDB record is mirrored as a local JSON file
- **Conflict resolution**: Local_Store is authoritative (last-write-wins from local perspective)
- **Redeployment import**: CLI command reads ALL local files (JSON + blobs) and batch-writes to new DynamoDB tables + S3 buckets
- **Export**: Lambda function exports DynamoDB tables to JSON + copies S3 objects to local filesystem

#### 3.3 Sync Implementation

- **`npm run sync:pull`** — Downloads everything from AWS to local:
  - Scans all DynamoDB tables → writes JSON files
  - Lists all S3 objects across all buckets → downloads binary files to matching local paths
  - Preserves S3 key structure as local directory structure
- **`npm run sync:push`** — Uploads everything from local to AWS:
  - Reads all JSON files → batch-writes to DynamoDB
  - Reads all binary files under `data/` → uploads to corresponding S3 buckets
  - Idempotent: safe to run multiple times (skips unchanged files via ETag/hash comparison)
- **Dual-write in Lambda handlers**: When Lambda writes to DynamoDB or S3, it also queues a sync event (SQS) that a sync Lambda picks up to write to the sync S3 bucket
- **Post-deploy hook**: After `cdk deploy`, automatically runs `sync:push` if local data exists

### 4. Infrastructure (CDK)

#### 4.1 Stack Structure

```
lib/
├── stacks/
│   ├── storage-stack.ts          # DynamoDB tables, S3 buckets
│   ├── api-stack.ts              # API Gateway, Lambda functions
│   ├── auth-stack.ts             # Cognito user pool
│   ├── ai-stack.ts               # Bedrock model access, Polly, Transcribe permissions
│   └── frontend-stack.ts         # CloudFront + S3 static hosting
└── app.ts                        # CDK app entry point
```

#### 4.2 Deployment

- Single command: `npx cdk deploy --all`
- Outputs: CloudFront URL, API Gateway URL, Cognito details
- No hardcoded account IDs — uses `Aws.ACCOUNT_ID` and `Aws.REGION` tokens
- Post-deploy script runs data import from Local_Store if data exists

### 5. Speech Analysis Pipeline

#### 5.1 Scoring Algorithm

1. **Transcription**: Amazon Transcribe converts Learner audio to text
2. **Text Comparison**: Bedrock compares transcribed text vs. expected text
3. **Word-Level Scoring**:
   - Exact match: full points (word length × weight factor)
   - Partial match (phonetically similar): partial points
   - Missing/extra words: zero points
4. **Segment Score**: Sum of word scores / max possible score × 100
5. **Normalization**: Max score per segment = sum of (character count per word × complexity weight)

#### 5.2 Bedrock Prompt for Scoring

```
Compare the learner's spoken German text against the expected text.
For each expected word, rate pronunciation as:
- CORRECT (1.0): Word matches expected
- PARTIAL (0.5): Phonetically close but not exact
- INCORRECT (0.0): Word missing or unrecognizable

Expected: "{expected_text}"
Spoken: "{transcribed_text}"

Return JSON: { words: [{ expected, spoken, score, feedback }], overallScore }
```

### 6. Content Generation Pipeline

#### 6.1 Data Sources Summary

The Content_Library is populated from multiple sources:

| Source | Content Type | How | Licensing | Monetizable? |
|--------|-------------|-----|-----------|:---:|
| AWS Bedrock (Claude) | German text by topic/difficulty | AI-generated paragraphs | Owned by you | ✅ Yes |
| Amazon Polly | Audio speech for generated text | Neural German voice (Vicki) with speech marks | Owned by you | ✅ Yes |
| Amazon Bedrock (Titan/Stability) | Thumbnail/cover images for content items | AI-generated contextual images | Owned by you | ✅ Yes |
| Deutsche Welle (DW) | News audio/video, "Langsam gesprochene Nachrichten" | CLI import: download + transcribe | CC / free for educational use | ⚠️ Check CC terms |
| Bundestag proceedings | Political speeches (video/audio) | CLI import: download + transcribe | Public domain (German parliamentary records) | ✅ Yes |
| YouTube (personal use) | Speeches, interviews, lectures | CLI import: download video via yt-dlp | Personal use only — NOT redistributable | ❌ No |
| User-provided media | Any audio/video file + optional transcript | CLI import: local file path | User's responsibility | Depends |

#### 6.2 AI Text Generation

- Bedrock (Claude) generates German paragraphs on configured topics
- Prompt includes difficulty level constraints (vocabulary complexity, sentence length)
- Output: German text + English translation + segment boundaries

#### 6.3 Audio Generation

- Amazon Polly generates audio for each segment using neural German voice (e.g., Vicki)
- Word-level timestamps extracted from Polly's speech marks feature
- Audio stored in S3 and mirrored locally, referenced by Content_Item

#### 6.4 Image Generation

- Amazon Bedrock (Titan Image Generator or Stability AI) generates contextual thumbnail/cover images for Content_Items
- Prompt derived from content topic and title (e.g., "German parliament building, political speech" for a Bundestag clip)
- Used as visual context in the Content Browser and as a static visual during audio-only playback
- Images stored in S3 and mirrored locally

#### 6.5 External Content Import (CLI)

**Workflow:**
1. User provides: media URL (or local file path) + optional transcript + license type
2. CLI downloads media — keeps video intact (mp4) for video overlay playback; also extracts audio track for speech analysis
3. If no transcript provided: Amazon Transcribe generates German transcript with word-level timestamps
4. Bedrock generates English translations for each segment
5. Bedrock generates a contextual thumbnail image (or user can provide one, or extracted from video frame)
6. CLI prompts for license classification: `owned` | `cc-educational` | `public-domain` | `personal-use-only`
7. Content stored in standard format in both Local_Store and Remote_Store with licensing metadata

**Supported sources:**
- Direct URL to audio/video file (mp3, mp4, etc.) — video preserved for overlay playback
- YouTube URL (full video download via yt-dlp for personal use, audio extracted for analysis)
- Deutsche Welle RSS/page URL (direct download, CC licensed)
- Bundestag media library (public domain)
- Local file path (user's own media)

**Video import specifics:**
- Video files are stored as-is (mp4) in both S3 and local store
- The frontend plays the video with the overlay layer (subtitles, clickable words, recording UI)
- Audio track is separately extracted and stored for speech analysis pipeline
- A thumbnail frame is auto-extracted (or AI-generated) for the content browser grid

#### 6.6 Limitations

- **No AI video generation**: AWS does not offer a video generation service. Video content must be imported from external sources or the app displays a static/generated image alongside AI-generated audio.
- **YouTube content is personal-use only**: Cannot be redistributed or used in a monetized product without licensing agreements. If monetizing later, must replace with licensed content (DW, Bundestag, or original recordings).
- **Polly voice quality**: While neural voices are good, they are not indistinguishable from native speakers. For premium content, real human recordings (imported) are preferred.
- **Transcribe accuracy**: Auto-transcription may have errors, especially for fast speech or dialects. Manual review/correction may be needed for imported content.

## Project Structure

```
german-speaking-trainer/
├── packages/
│   ├── frontend/                 # React SPA
│   │   ├── src/
│   │   │   ├── components/       # UI components
│   │   │   ├── hooks/            # Custom React hooks
│   │   │   ├── services/         # API client services
│   │   │   ├── stores/           # State management
│   │   │   └── types/            # TypeScript types
│   │   ├── package.json
│   │   └── vite.config.ts
│   ├── backend/                  # Lambda functions
│   │   ├── src/
│   │   │   ├── handlers/         # Lambda handler functions
│   │   │   ├── services/         # Business logic
│   │   │   ├── models/           # Data models
│   │   │   └── utils/            # Shared utilities
│   │   └── package.json
│   ├── infrastructure/           # CDK stacks
│   │   ├── lib/
│   │   │   └── stacks/
│   │   ├── bin/
│   │   └── package.json
│   └── cli/                      # Data sync CLI tools
│       ├── src/
│       │   ├── sync-pull.ts
│       │   ├── sync-push.ts
│       │   └── import-content.ts
│       └── package.json
├── data/                         # Local data store (Git-tracked)
│   ├── content/
│   ├── scores/
│   ├── exercises/
│   └── config/
├── package.json                  # Monorepo root
└── README.md
```

## Security Considerations

- Cognito handles authentication (single-user initially, extensible)
- API Gateway authorizer validates Cognito JWT tokens
- S3 buckets are private, accessed only via presigned URLs
- DynamoDB access restricted to Lambda execution roles (least privilege)
- No secrets stored in code — all sensitive config in AWS Secrets Manager or SSM Parameter Store
- HTTPS enforced via CloudFront + API Gateway
- Microphone access requires explicit browser permission grant

## Extensibility Points

- **Mobile**: React frontend can be ported to React Native; API layer remains unchanged
- **Multi-user**: Cognito user pool supports multiple users; DynamoDB schema already uses userId partition key
- **Monetization**: Add Stripe integration, usage tiers, premium content flags
- **Additional languages**: Content model is language-agnostic; add language field to Content_Item
- **Social features**: Leaderboards, shared content, community exercises via additional API endpoints
