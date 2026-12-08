# Project Status — German Speaking Trainer

**Last Updated:** 2026-05-15

## Overview

An EnglishCentral-like German speaking practice app. Users listen to German audio segments, record themselves speaking, and receive pronunciation scoring with per-word feedback.

**Live URL:** https://diokz1hqfbydj.cloudfront.net  
**Login:** learner@germantrainer.app / Deutsch2026!

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│ Frontend (React + Vite + Tailwind)                                   │
│ CloudFront → S3 Static Hosting                                       │
│ Features: Listen → Speak → Score → Compare → Re-record              │
└──────────────────────────────┬──────────────────────────────────────┘
                               │ API Gateway (Cognito Auth)
┌──────────────────────────────▼──────────────────────────────────────┐
│ Backend (Lambda + Node.js)                                           │
│ ┌─────────┐ ┌──────────┐ ┌──────────┐ ┌─────────┐ ┌────────────┐  │
│ │ Content │ │ Sessions │ │ Scoring  │ │Translate│ │    TTS     │  │
│ │ CRUD    │ │ Create   │ │ Analyze  │ │ Bedrock │ │   Polly    │  │
│ └─────────┘ └──────────┘ └────┬─────┘ └─────────┘ └────────────┘  │
└────────────────────────────────┼────────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────────┐
│ Scoring Pipeline                                                     │
│ 1. Upload recording to S3                                            │
│ 2. SageMaker (Whisper) — always warm, ~2s                           │
│ 3. Fallback: Transcribe Streaming → Transcribe Batch                │
│ 4. Word alignment + confidence scoring                               │
└─────────────────────────────────────────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────────┐
│ SageMaker Real-time Endpoint                                         │
│ Docker: Python 3.10 + OpenAI Whisper (tiny) + Flask                 │
│ Instance: ml.c5.xlarge (always warm, 1 instance)                    │
│ Scores: per-word probability from Whisper = pronunciation quality    │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│ Storage                                                              │
│ DynamoDB: Content, Scores, Exercises, Translations (4 tables)       │
│ S3: Media (Polly audio), Recordings, Audio Cache, Sync (4 buckets)  │
│ Cognito: User Pool (us-east-1_G7k4iecHF)                           │
└─────────────────────────────────────────────────────────────────────┘
```

## CDK Stacks (6 total)

| Stack | Purpose | Key Resources |
|-------|---------|---------------|
| GermanTrainer-Storage | Data layer | 4 DynamoDB tables, 4 S3 buckets |
| GermanTrainer-Auth | Authentication | Cognito User Pool + Client |
| GermanTrainer-AI | AI permissions | IAM roles for Bedrock/Polly/Transcribe |
| GermanTrainer-API | Business logic | API Gateway, 6 Lambda functions |
| GermanTrainer-Frontend | Web hosting | CloudFront + S3 |
| GermanTrainer-Scoring | ML scoring | SageMaker endpoint + ECR |

## Features Implemented

| Feature | Status | Notes |
|---------|--------|-------|
| Content browsing (topic/difficulty) | ✅ | 18 items, 5-12 words per segment |
| Audio playback (per-segment Polly) | ✅ | Presigned S3 URLs |
| Recording (MediaRecorder API) | ✅ | webm/opus format |
| Pronunciation scoring (Whisper) | ✅ | SageMaker real-time ml.c5.xlarge, ~2s (docs/SCORING.md) |
| Per-word score display | ✅ | Color coded: green/yellow/red |
| Voice comparison (correct vs mine) | ✅ | Sentence-level playback |
| Word-click translation (Bedrock) | ✅ | Cached in DynamoDB |
| Word-click TTS | ✅ | Browser speechSynthesis |
| Re-record (try again) | ✅ | Keeps best score |
| Numeric scoring (points) | ✅ | 15/40/80 pts by difficulty |
| Segment translation (always visible) | ✅ | English below German text |
| Scoring method badge | ✅ | Shows sagemaker/transcribe/mock |
| Content generation (Bedrock + Polly) | ✅ | CLI and Lambda |
| Session management | ✅ | DynamoDB-backed |

## Scoring Architecture

**Primary:** SageMaker (Whisper tiny) — always warm, ~2s response  
**Fallback 1:** Transcribe Streaming (2-3s, format-dependent)  
**Fallback 2:** Transcribe Batch (15-25s)  
**Last resort:** Mock scoring (random, shows "mock" badge)

**What it measures:** Word recognition confidence from Whisper. High confidence = clearly pronounced. NOT phoneme-level acoustic comparison (would need Azure Speech or forced alignment with acoustic model).

## Known Limitations & Drawbacks

### Scoring Quality
- **Word-level only, not phoneme-level** — can't detect specific sound issues (e.g. missing /l/ in "World")
- **Text matching + confidence** — if Whisper recognizes your word (even with accent), you get a high score
- **Not comparable to EnglishCentral** — they use proprietary acoustic models trained on millions of speakers
- **Ideal solution:** Azure Speech Pronunciation Assessment (not AWS-native) or self-hosted Kaldi GOP

### Infrastructure
- **AWS account expires May 21** — all infrastructure deleted, need to redeploy to new burner
- **SageMaker real-time = $50/month** — free on burner, expensive on paid account
- **No offline mode** — requires internet for all features
- **Single user** — one Cognito account, no registration flow

### Content
- **18 items only** — limited library
- **No cover images** — Titan Image Generator v1 is EOL
- **No video content** — audio-only with text overlay
- **AI-generated only** — no real native speaker recordings

### UX
- **No progress persistence** — scores lost when account expires
- **No spaced repetition** — doesn't resurface weak words
- **No adaptive difficulty** — static content selection
- **iOS Chrome** — uses WebKit, some features limited

## Cost (on burner account = FREE)

| Resource | Monthly Cost (paid account) |
|----------|---------------------------|
| SageMaker ml.c5.xlarge | ~$150 (estimate, ~$0.20/h) |
| Lambda (6 functions) | ~$1 |
| DynamoDB (on-demand) | ~$1 |
| S3 (4 buckets) | ~$1 |
| CloudFront | ~$1 |
| API Gateway | ~$1 |
| Transcribe (fallback) | ~$1 |
| Bedrock (translation) | ~$2 |
| **Total** | **~$58/month** |

**Cost optimization for paid accounts:** Switch SageMaker to serverless + warm-up ping on page load → saves $50/month.

## Data Persistence

All data is stored in git (`data/` directory, 8.8MB). Nothing is lost when accounts expire.

- `scripts/sync-data-local.py` — Download AWS → local (run before account expires)
- `scripts/restore-data.py` — Upload local → new AWS account (run after CDK deploy)

## Redeployment (New Burner Account)

```bash
# 1. Bootstrap + deploy all CDK stacks
cd packages/infrastructure && cdk bootstrap && npx cdk deploy --all

# 2. Build + push scoring container to ECR
cd packages/scoring-model && ./build-and-push.sh <account-id> us-east-1

# 3. Restore all data (content, scores, audio)
python3 scripts/restore-data.py

# 4. Build + deploy frontend
cd packages/frontend && npm run build
aws s3 sync dist/ s3://<bucket-name>/

# 5. Create Cognito users (sumo/nami/papa/mama)
# See docs/DEPLOYMENT.md for commands
```

## Git History

- 100+ commits on main
- Specs 01-17 implemented
- All code under personal GitHub identity (quannh0308)

## Future Roadmap (Not Yet Implemented)

| Priority | Feature | Spec | Effort | Notes |
|----------|---------|------|--------|-------|
| 1 | **Phoneme-level scoring** | Spec 17 (partial) | 1-2 days | MFA had Docker dependency issues. Need alternative aligner or fix conda conflicts. |
| 2 | **Exercises after sessions** | Spec 06 (UI exists) | 2 days | Backend exercise generation via Bedrock exists but not wired to player flow. |
| 3 | **Spaced repetition** | Not specced | 3 days | Track weak words, resurface in future sessions. Needs new DynamoDB schema. |
| 4 | **Video content import** | Spec 08 (partial) | 3 days | YouTube/DW import CLI, extract audio, generate timestamps. |
| 5 | **Mobile-optimized UI** | Not specced | 2 days | Current UI works on mobile but not optimized (buttons too small, layout issues). |
| 6 | **Multi-user registration** | Not specced | 1 day | Currently manual Cognito user creation. Need sign-up flow. |
| 7 | **Offline mode** | Not specced | 5 days | Service worker + local audio cache for practice without internet. |
| 8 | **Progress dashboard** | Not specced | 2 days | Weekly stats, streaks, weak areas visualization. |
