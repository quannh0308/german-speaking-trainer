# Data Model

## DynamoDB Design

All tables use a single-table-style design with generic `pk`/`sk` partition and sort keys. Billing is PAY_PER_REQUEST with point-in-time recovery enabled.

### Tables

| Table | Purpose |
|-------|---------|
| Content | Content metadata + segments |
| Scores | Per-session scores + summaries |
| Exercises | Generated exercises + results |
| Translations | Translation cache |

## Entity Types & Key Patterns

### ContentItem

Stores content metadata.

| Field | Type | Description |
|-------|------|-------------|
| `PK` | string | `CONTENT#{contentId}` |
| `SK` | string | `META` |
| `title` | string | Content title |
| `topic` | enum | `political` \| `science` \| `daily` |
| `difficulty` | enum | `beginner` \| `intermediate` \| `advanced` |
| `mediaType` | enum | `video` \| `audio-with-image` |
| `mediaUrl` | string | S3 key for media file |
| `coverImageUrl` | string | S3 key for cover image |
| `license` | enum | `owned` \| `cc-educational` \| `public-domain` \| `personal-use-only` |
| `sourceAttribution` | string | Source description |
| `monetizable` | boolean | Whether content can be commercialized |
| `totalSegments` | number | Number of segments |
| `maxScore` | number | Maximum achievable score |
| `createdAt` | string | ISO 8601 datetime |

### ContentSegment

Stores individual speaking segments within a content item.

| Field | Type | Description |
|-------|------|-------------|
| `PK` | string | `CONTENT#{contentId}` |
| `SK` | string | `SEG#{segmentIndex}` |
| `germanText` | string | German text for this segment |
| `englishTranslation` | string | English translation |
| `startTime` | number | Start time in ms |
| `endTime` | number | End time in ms |
| `words` | array | Word-level data (german, english, startTime, endTime) |

### Score

Per-session score record.

| Field | Type | Description |
|-------|------|-------------|
| `PK` | string | `USER#{userId}` |
| `SK` | string | `SCORE#CONTENT#{contentId}#SESSION#{sessionId}` |
| `segmentScores` | array | `[{ segmentIndex, score, maxScore }]` |
| `totalScore` | number | Sum of segment scores |
| `maxScore` | number | Maximum possible score |
| `completedAt` | string | ISO 8601 datetime |

### ScoreSummary (Weekly)

| Field | Type | Description |
|-------|------|-------------|
| `PK` | string | `USER#{userId}` |
| `SK` | string | `SUMMARY#WEEKLY#{yearWeek}` |
| `weeklyScore` | number | Total score for the week |
| `sessionsCompleted` | number | Sessions completed that week |

### ScoreSummary (Cumulative)

| Field | Type | Description |
|-------|------|-------------|
| `PK` | string | `USER#{userId}` |
| `SK` | string | `SUMMARY#CUMULATIVE` |
| `totalScore` | number | All-time total score |
| `totalMaxScore` | number | All-time max possible |
| `contentItemsCompleted` | number | Unique items completed |

### Session

Active or completed speaking session.

| Field | Type | Description |
|-------|------|-------------|
| `PK` | string | `USER#{userId}` |
| `SK` | string | `SESSION#{sessionId}` |
| `sessionId` | string | Unique session ID |
| `userId` | string | User ID |
| `contentId` | string | Associated content item |
| `status` | enum | `active` \| `completed` |
| `segments` | array | `[{ segmentIndex, score, maxScore, transcribedText, analyzedAt }]` |
| `createdAt` | string | ISO 8601 datetime |
| `updatedAt` | string | ISO 8601 datetime (optional) |

### Exercise (ExerciseSet)

Generated exercise set for a session.

| Field | Type | Description |
|-------|------|-------------|
| `PK` | string | `EXERCISE#{exerciseId}` |
| `SK` | string | `META` |
| `exerciseId` | string | Unique exercise set ID |
| `sessionId` | string | Associated session |
| `exercises` | array | Array of exercise objects (vocabulary, fill-blank, listening) |
| `results` | array | Submitted answers + grading (optional) |
| `createdAt` | string | ISO 8601 datetime |
| `submittedAt` | string | ISO 8601 datetime (optional) |

## Local File Format

The `data/` directory mirrors all DynamoDB + S3 data:

```
data/
├── content/
│   ├── {contentId}.json          # ContentItem + segments (full record)
│   └── media/
│       ├── {contentId}.mp3       # Audio (Git LFS)
│       ├── {contentId}.mp4       # Video (Git LFS)
│       ├── {contentId}.jpg       # Cover image (Git LFS)
│       └── {contentId}/
│           └── seg-{n}.mp3       # Per-segment audio (Git LFS)
├── recordings/
│   └── {sessionId}/
│       └── seg-{n}.webm          # Learner recordings (Git LFS)
├── tts-cache/
│   └── {hash}.mp3                # Cached TTS audio (Git LFS)
├── scores/
│   ├── sessions/
│   │   └── {sessionId}.json      # Session score records
│   ├── cumulative.json           # Running totals
│   └── weekly/
│       └── {year}-W{week}.json   # Weekly summaries
├── exercises/
│   └── {exerciseId}.json         # Exercise sets + results
├── translations/
│   └── cache.json                # Translation cache
└── config/
    ├── preferences.json          # User preferences
    └── licensing.json            # License type definitions
```

## Git LFS Tracking

Binary media files are tracked by Git LFS (configured in `.gitattributes`):

```
data/**/*.mp3   filter=lfs diff=lfs merge=lfs -text
data/**/*.mp4   filter=lfs diff=lfs merge=lfs -text
data/**/*.webm  filter=lfs diff=lfs merge=lfs -text
data/**/*.wav   filter=lfs diff=lfs merge=lfs -text
data/**/*.ogg   filter=lfs diff=lfs merge=lfs -text
data/**/*.jpg   filter=lfs diff=lfs merge=lfs -text
data/**/*.png   filter=lfs diff=lfs merge=lfs -text
```

## Sync Mechanism

### Dual-Write (Lambda → SQS → Sync Worker)
When Lambda writes to DynamoDB or S3, it also sends a sync event to SQS. A sync worker Lambda processes these events and writes to the sync S3 bucket for later pull.

### sync:push (Local → AWS)
- Reads all JSON files → batch-writes to DynamoDB
- Reads all binary files → uploads to S3
- Incremental: compares local file hashes against S3 ETags, skips unchanged
- `--force` flag re-uploads everything

### sync:pull (AWS → Local)
- Scans all DynamoDB tables → writes JSON files locally
- Lists all S3 objects → downloads to matching local paths
- Preserves S3 key structure as directory structure

## Conflict Resolution

- **Local is authoritative** (last-write-wins from local perspective)
- `sync:push` overwrites AWS state with local state
- `sync:pull` overwrites local state with AWS state
- No automatic merge — user chooses direction

## localStorage Schema (Frontend)

The frontend uses localStorage for client-side persistence:

| Key | Type | Purpose |
|-----|------|---------|
| `german-trainer:session-checkpoint` | JSON | Session recovery checkpoint (contentId, segmentIndex, scores so far) |
| `german-trainer:onboarding-complete` | boolean | Whether onboarding has been dismissed |
| `german-trainer:theme` | `"light"` \| `"dark"` \| `"system"` | Dark mode preference |
| `german-trainer:playback-speed` | number | Last used playback speed (0.5–1.5) |

### Session Checkpoint Format

```json
{
  "sessionId": "string",
  "contentId": "string",
  "currentSegment": 3,
  "segmentScores": [
    { "segmentIndex": 0, "score": 85, "maxScore": 100 },
    { "segmentIndex": 1, "score": 72, "maxScore": 100 },
    { "segmentIndex": 2, "score": 91, "maxScore": 100 }
  ],
  "timestamp": "2026-05-14T10:30:00.000Z"
}
```

Checkpoints are written after each segment completion. On page reload, if a checkpoint exists and is less than 24 hours old, the user is prompted to resume.
