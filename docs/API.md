# API Reference

Base URL: `https://{api-id}.execute-api.{region}.amazonaws.com/prod`

All endpoints require Cognito JWT in `Authorization` header (except where noted).

## Content API

### GET /content

List content items with optional filtering.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| `topic` | string | Filter by topic: `political`, `science`, `daily` |
| `difficulty` | string | Filter by level: `beginner`, `intermediate`, `advanced` |
| `page` | number | Page number (1-based) |
| `limit` | number | Items per page (default 20) |

**Response 200:**
```json
{
  "items": [
    {
      "id": "string",
      "title": "string",
      "topic": "political|science|daily",
      "difficulty": "beginner|intermediate|advanced",
      "mediaType": "video|audio-with-image",
      "coverImageUrl": "string",
      "license": "owned|cc-educational|public-domain|personal-use-only",
      "monetizable": true,
      "totalSegments": 5,
      "maxScore": 250,
      "createdAt": "2026-01-01T00:00:00.000Z"
    }
  ],
  "nextPage": 2,
  "total": 42
}
```

### GET /content/{id}

Get full content item with segments.

**Response 200:**
```json
{
  "id": "string",
  "title": "string",
  "topic": "string",
  "difficulty": "string",
  "mediaType": "string",
  "mediaUrl": "string (presigned S3 URL)",
  "coverImageUrl": "string",
  "license": "string",
  "sourceAttribution": "string",
  "monetizable": true,
  "totalSegments": 5,
  "maxScore": 250,
  "createdAt": "string",
  "segments": [
    {
      "segmentIndex": 0,
      "germanText": "string",
      "englishTranslation": "string",
      "startTime": 0,
      "endTime": 5000,
      "words": [
        { "german": "Hallo", "english": "Hello", "startTime": 0, "endTime": 500 }
      ]
    }
  ]
}
```

**Error 404:** `{ "error": "Content not found" }`

### POST /content/generate

Trigger AI content generation.

**Request Body:**
```json
{
  "topic": "political|science|daily",
  "difficulty": "beginner|intermediate|advanced",
  "title": "string (optional)"
}
```

**Response 201:**
```json
{
  "id": "string",
  "title": "string",
  "status": "generating|complete"
}
```

## Session API

### POST /sessions

Create a new speaking session.

**Request Body:**
```json
{ "contentId": "string" }
```

**Response 201:**
```json
{
  "id": "string",
  "contentId": "string",
  "status": "active",
  "segmentScores": [],
  "createdAt": "string"
}
```

### POST /sessions/{id}/recordings

Get a presigned URL to upload a recording.

**Request Body:**
```json
{
  "segmentIndex": 0,
  "contentType": "audio/webm"
}
```

**Response 200:**
```json
{
  "uploadUrl": "string (presigned S3 PUT URL)",
  "recordingKey": "string"
}
```

### POST /sessions/{id}/analyze

Trigger speech analysis for a recorded segment. Returns immediately with a job ID (async pattern to avoid API Gateway 29s timeout).

**Request Body:**
```json
{
  "segmentIndex": 0,
  "expectedText": "Der Bundestag hat heute beschlossen"
}
```

**Response 202 (Accepted):**
```json
{
  "jobId": "string",
  "status": "pending"
}
```

### GET /sessions/{id}/analyze/{jobId}

Poll async analysis job status. Frontend polls every 2s, max 30 attempts (60s timeout).

**Response 200 (pending):**
```json
{
  "status": "pending"
}
```

**Response 200 (complete):**
```json
{
  "status": "complete",
  "result": {
    "segmentIndex": 0,
    "score": 85,
    "maxScore": 100,
    "wordScores": [
      { "expected": "Der", "spoken": "Der", "score": 1.0, "feedback": null },
      { "expected": "Bundestag", "spoken": "Bundestag", "score": 0.5, "feedback": "Stress on second syllable" }
    ],
    "overallFeedback": "Good pronunciation overall"
  }
}
```

**Response 200 (failed):**
```json
{
  "status": "failed",
  "error": "Transcription timed out"
}
```

## Score API

### GET /scores/summary

Get cumulative score summary.

**Response 200:**
```json
{
  "cumulative": {
    "totalScore": 1500,
    "totalMaxScore": 2000,
    "contentItemsCompleted": 12
  },
  "weekly": {
    "score": 350,
    "sessionsCompleted": 5
  },
  "recentScores": [
    { "contentId": "string", "title": "string", "score": 85, "maxScore": 100, "completedAt": "string" }
  ]
}
```

### GET /scores/content/{contentId}

Get detailed scores for a content item.

**Response 200:**
```json
{
  "contentId": "string",
  "sessions": [
    {
      "sessionId": "string",
      "segmentScores": [{ "segmentIndex": 0, "score": 85, "maxScore": 100 }],
      "totalScore": 85,
      "maxScore": 100,
      "completedAt": "string"
    }
  ],
  "bestScore": 92,
  "maxScore": 100
}
```

### GET /scores/weekly

Get weekly score history.

**Response 200:**
```json
{
  "weeks": [
    { "week": "2026-W20", "score": 350, "sessionsCompleted": 5 },
    { "week": "2026-W19", "score": 280, "sessionsCompleted": 4 }
  ]
}
```

## Exercise API

### POST /exercises/generate

Generate exercises for a completed session.

**Request Body:**
```json
{
  "sessionId": "string",
  "vocabulary": [
    { "german": "Bundestag", "english": "parliament" }
  ]
}
```

**Response 201:**
```json
{
  "id": "string",
  "sessionId": "string",
  "exercises": [
    { "type": "vocabulary", "question": "...", "germanWord": "...", "options": ["..."], "correctAnswer": "..." },
    { "type": "fill-blank", "sentence": "...", "blank": "...", "options": ["..."], "correctAnswer": "..." },
    { "type": "listening", "germanWord": "...", "options": ["..."], "correctAnswer": "..." }
  ],
  "createdAt": "string"
}
```

### POST /exercises/{id}/submit

Submit exercise answers.

**Request Body:**
```json
{
  "answers": [
    { "exerciseIndex": 0, "answer": "parliament" },
    { "exerciseIndex": 1, "answer": "geht" }
  ]
}
```

**Response 200:**
```json
{
  "results": [
    { "exerciseIndex": 0, "submittedAnswer": "parliament", "correctAnswer": "parliament", "isCorrect": true },
    { "exerciseIndex": 1, "submittedAnswer": "geht", "correctAnswer": "geht", "isCorrect": true }
  ],
  "score": 2,
  "total": 2
}
```

### GET /exercises/{id}

Get an exercise set.

**Response 200:** Same as POST /exercises/generate response.

## Translation & TTS API

### POST /translate

Translate German text to English.

**Request Body:**
```json
{ "text": "Bundestag" }
```

**Response 200:**
```json
{
  "translation": "parliament",
  "partOfSpeech": "noun",
  "example": "Der Bundestag tagt in Berlin."
}
```

### POST /tts

Generate TTS audio for German text.

**Request Body:**
```json
{ "text": "Guten Morgen" }
```

**Response 200:**
```json
{
  "audioUrl": "string (presigned S3 URL to mp3)"
}
```

## Security

### CORS
All Lambda responses include CORS headers via `packages/backend/src/utils/cors.ts`:
- **Local dev**: `Access-Control-Allow-Origin: *`
- **Production**: `Access-Control-Allow-Origin: https://{cloudfront-domain}` (set via `ALLOWED_ORIGIN` env var)

### Input Sanitization
Endpoints that pass user input to Bedrock (translate, session-analyze, exercises-generate) apply sanitization via `packages/backend/src/utils/sanitize.ts`:
- Strips control characters (U+0000–U+001F except newline/tab)
- Limits string length (configurable, default 10,000 chars)
- Prevents prompt injection attempts

### Request Size Limit
API Gateway enforces a **1MB** maximum request body size.

### Session Ownership
The `POST /sessions/{id}/recordings` handler validates that the session belongs to the authenticated user before generating a presigned upload URL.

## Error Responses

All endpoints return errors in this format:

```json
{ "error": "Error message description" }
```

| Status | Meaning |
|--------|---------|
| 400 | Invalid request body / parameters |
| 401 | Missing or invalid auth token |
| 403 | Insufficient permissions |
| 404 | Resource not found |
| 500 | Internal server error |
