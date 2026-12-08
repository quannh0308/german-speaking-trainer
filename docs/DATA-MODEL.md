# Data Model & Storage Architecture

_Last updated: 2026-06-07_

## Principles

1. **ALL data persisted in AWS** (DynamoDB/S3) — single source of truth
2. **S3 only for binary media** (audio, images, video) — never for structured data
6. **Generated media lives in git** (`data/s3-media/`, Git LFS). DynamoDB holds only the S3 key; the API presigns it. See [MEDIA.md](MEDIA.md)
3. **Bucket names never hardcoded** — resolved from CDK stack outputs
4. **localStorage is CACHE only** — for offline/performance, never primary
5. **Audio is regeneratable** — Polly is deterministic (same text + voice = same output)

---

## DynamoDB Tables

### `GermanTrainer-Storage-Content` (universal content store)

| PK | SK | What |
|----|-----|------|
| `CONTENT#{id}` | `META` | Content item metadata (title, englishTitle, topic, difficulty, voice, tone, totalSegments, maxScore, `coverImageUrl`, `videoUrl`) |
| `CONTENT#{id}` | `SEG#{n}` | Segment (germanText, englishTranslation, words[{german, english, startTime, endTime}], `imageUrl`) |
| `GRAMMAR#{id}` | `META` | Grammar drill metadata (title, englishTitle, level, topic, description) |
| `GRAMMAR#{id}` | `DRILL#{n}` | Individual question (type, prompt, options, answer, explanation) |
| `DIALOG#{id}` | `META` | Dialog metadata (scenario, scenarioEmoji, level, characters[{name, voice}]) |
| `DIALOG#{id}` | `TURN#{n}` | Turn (speaker, german, english, prompt?, expected?, alternatives?) |
| `EXAM#{id}` | `META` | Exam metadata (level, title, timeLimit) |
| `EXAM#{id}` | `SECTION#{sectionId}` | Section with embedded questions array |
| `WRITING#{level}` | `EX#{id}` | Writing exercise (type, words/sentence/english, answer, hint, alternatives) |
| `EXERCISE#{contentId}` | `SET#{setId}` | Pre-generated exercise set (exercises array) |
| `VOCAB#` | `SEED#{word}` | Vocabulary seed entry (german, english, contentId, partOfSpeech?) |
| `CURRICULUM#{level}` | `UNIT#{unitId}` | Curriculum unit (title, englishTitle, lessons array) |

### `GermanTrainer-Storage-Scores` (user state)

| PK | SK | What |
|----|-----|------|
| `USER#{userId}` | `SCORE#{contentId}#{timestamp}` | Speaking session score |
| `USER#{userId}` | `SUMMARY#{contentId}` | Best score per content |
| `USER#{userId}` | `STREAK` | Streak (current, longest, todayCount, dailyGoal, lastActiveDate, totalXP, badges[]) |
| `USER#{userId}` | `SRS#{word}` | Spaced repetition state (interval, ease, nextReview, repetitions) |
| `USER#{userId}` | `PROGRESS#{unitId}` | Curriculum progress (lessonsCompleted[], testScore) |
| `SESSION#{id}` | `META` | Session metadata (contentId, userId, status, createdAt) |
| `SESSION#{id}` | `SEG#{n}` | Per-segment score (score, wordScores[], method) |

### `GermanTrainer-Storage-Translations` (cache)

| PK | SK | What |
|----|-----|------|
| `WORD#{german}` | `LANG#en` | Translation cache (english, ipa, partOfSpeech) |

---

## S3 Bucket: `germantrainer-v2-media-{accountId}`

**Contains only binary audio files.** Path convention:

```
content/{contentId}/seg-{n}.mp3     — Polly native speaker audio
recordings/{userId}/{sessionId}/seg-{n}.webm — user speech recordings
```

### Why S3 and not DynamoDB for audio:
- Binary data, 50-200KB per file
- DynamoDB item limit is 400KB
- S3 is cheaper for large objects
- Served directly to browser via pre-signed URLs or CloudFront

### Account migration for S3:
- **Audio files: REGENERATE** (Polly is deterministic, ~$0.50, ~5 min)
- **User recordings: download + re-upload** (non-regeneratable user data)

---

## Account Migration Procedure

```bash
# ===== BEFORE old account expires =====

# 1. Export all DynamoDB data
npm run sync:pull              # Content/Grammar/Dialogs/Exams/Writing/Exercises/Vocab/Curriculum → data/
npm run progress:export        # User scores/streaks/SRS/progress → data/progress-backup.json

# 2. Save user recordings (non-regeneratable)
aws s3 sync s3://OLD_BUCKET/recordings/ ./data/s3-recordings/

# 3. Commit & push
git add -A && git commit -m "chore: pre-migration data export" && git push


# ===== AFTER new burner account created =====

# 1. Deploy infrastructure
ada credentials update --account NEW_ACCOUNT --role IibsAdminAccess-DO-NOT-DELETE --once
cdk deploy                     # Creates tables + buckets + Lambda + API Gateway

# 2. Import all data
npm run sync:push              # data/ → DynamoDB (all content types)
npm run progress:import        # progress-backup.json → Scores table

# 3. Regenerate audio (~$0.50, ~5 min)
node scripts/generate-audio-v2.js

# 4. Restore user recordings
aws s3 sync ./data/s3-recordings/ s3://NEW_BUCKET/recordings/

# 5. Deploy frontend
npm run deploy:frontend

# 6. Verify
aws dynamodb scan --table-name GermanTrainer-Storage-Content --select COUNT
aws dynamodb scan --table-name GermanTrainer-Storage-Scores --select COUNT
aws s3 ls s3://NEW_BUCKET/content/ | wc -l
```

**Total migration time: ~10 minutes. Zero data loss.**

---

## What Is NOT Stored in AWS (cache/derived only)

| Data | Where | Why |
|------|-------|-----|
| localStorage vocabulary bank | Browser | Cache of DynamoDB VOCAB# entries + words from speaking sessions |
| localStorage streak/XP | Browser | Cache of USER# STREAK row. Synced back to DynamoDB on write. |
| localStorage SRS state | Browser | Cache of USER# SRS# rows. Synced back on write. |

These are write-through caches: write to both localStorage (instant UI) AND DynamoDB (persistence). On load: read from DynamoDB, populate localStorage.

---

## API Endpoints

| Endpoint | Method | Source Table |
|----------|--------|--------------|
| `/content` | GET | Content (PK prefix CONTENT#) |
| `/content/{id}` | GET | Content (CONTENT#{id}) |
| `/grammar` | GET | Content (PK prefix GRAMMAR#) |
| `/grammar/{id}` | GET | Content (GRAMMAR#{id}) |
| `/dialogs` | GET | Content (PK prefix DIALOG#) |
| `/dialogs/{id}` | GET | Content (DIALOG#{id}) |
| `/exams` | GET | Content (PK prefix EXAM#) |
| `/exams/{id}` | GET | Content (EXAM#{id}) |
| `/writing/{level}` | GET | Content (WRITING#{level}) |
| `/exercises/{contentId}` | GET | Content (EXERCISE#{contentId}) |
| `/vocabulary/seed` | GET | Content (PK prefix VOCAB#) |
| `/curriculum/{level}` | GET | Content (CURRICULUM#{level}) |
| `/scores` | GET/POST | Scores |
| `/translate` | POST | Translations (cache) + Bedrock (miss) |
| `/tts` | POST | Polly → S3 |
| `/sessions/{id}/analyze` | POST | Transcribe + SageMaker/Bedrock → Scores |

---

## Content Generation Guidelines

When generating new content (lessons), each batch should include:

1. **Varied tones** — not just one single tone. Rotate across: instructional, conversational, formal, informal, humorous, dramatic, motivational, factual, storytelling, poetic, sarcastic, philosophical, news, political, romantic
2. **Varied voices** — rotate across Polly voices: Daniel, Vicki, Hannah (de-DE neural)
3. **Varied difficulty** — mix of beginner (40%), intermediate (40%), advanced (20%)
4. **Complete data unit** — each lesson generates ALL related data atomically:
   - `data/content/{id}.json` — lesson with segments + word translations
   - `data/exercises/{id}.json` — pre-generated practice exercises
   - Grammar contribution (if applicable)
   - Vocabulary entries (deduplicated)
   - Audio (Polly, regeneratable)
5. **Non-empty word translations** — every word in every segment MUST have a non-empty `english` field
6. **English title** — every content item MUST have `englishTitle` field

Tone and voice are stored as metadata on each content item (`tone`, `voiceId` fields).
