# Scoring Architecture

## Overview

The German Speaking Trainer uses a multi-tier scoring system with graceful fallbacks. The goal is phoneme-level pronunciation assessment, with progressively simpler alternatives when the primary system is unavailable.

## Scoring Fallback Chain

```
┌─────────────────────────────────────────────────────────────┐
│ 1. SageMaker Phoneme Scoring (best quality)                 │
│    Whisper + Montreal Forced Aligner                        │
│    Latency: 3-5s (warm) / 30-60s (cold start)              │
│    Returns: per-phoneme scores + per-word scores            │
└─────────────────────┬───────────────────────────────────────┘
                      │ if unavailable/cold
┌─────────────────────▼───────────────────────────────────────┐
│ 2. Transcribe Streaming (fast, word-level)                  │
│    AWS Transcribe StartStreamTranscription                  │
│    Latency: 2-3s                                            │
│    Returns: per-word confidence scores                      │
│    Limitation: requires ogg-opus format                     │
└─────────────────────┬───────────────────────────────────────┘
                      │ if format unsupported
┌─────────────────────▼───────────────────────────────────────┐
│ 3. Transcribe Batch (reliable, slow)                        │
│    AWS Transcribe StartTranscriptionJob + polling           │
│    Latency: 15-25s                                          │
│    Returns: per-word confidence scores                      │
│    Limitation: may exceed API Gateway 29s timeout           │
└─────────────────────┬───────────────────────────────────────┘
                      │ if timeout
┌─────────────────────▼───────────────────────────────────────┐
│ 4. Browser Speech Recognition (instant, Chrome only)        │
│    Web Speech API (SpeechRecognition)                       │
│    Latency: <1s (runs during recording)                     │
│    Returns: text only (word matching)                       │
│    Limitation: Chrome desktop only, no German on iOS        │
└─────────────────────┬───────────────────────────────────────┘
                      │ if unsupported
┌─────────────────────▼───────────────────────────────────────┐
│ 5. Mock Scoring (last resort)                               │
│    Random scores for UX continuity                          │
│    Shows "Mock" badge so user knows                         │
└─────────────────────────────────────────────────────────────┘
```

## Scoring Approaches Compared

| Approach | What it measures | Quality | Speed |
|----------|-----------------|---------|-------|
| **Phoneme (MFA)** | How well each sound was articulated | ⭐⭐⭐⭐⭐ | 3-5s |
| **Confidence (Transcribe)** | How clearly each word was recognized | ⭐⭐⭐ | 2-25s |
| **Text matching (Browser)** | Did you say the right words? | ⭐⭐ | <1s |
| **Mock** | Nothing (random) | ⭐ | instant |

## SageMaker Container Internals

### Pipeline

```
Audio (webm) → ffmpeg (convert to wav 16kHz) → Whisper (transcribe) → MFA (align) → Score
```

### Components

1. **Whisper tiny** (39M params): Transcribes audio to text with word timestamps
2. **Montreal Forced Aligner**: Aligns audio to expected phoneme sequence using German acoustic model
3. **Scoring logic**: Scores each phoneme based on alignment duration (short = poorly articulated)

### Scoring Algorithm

For each expected word:
1. MFA produces phoneme-level alignment with timing
2. Each phoneme scored by duration: `score = min(1.0, duration / 0.08)`
   - Phonemes shorter than 30ms → low score (rushed/missing)
   - Phonemes around 80ms+ → full score (well articulated)
3. Word score = average of constituent phoneme scores
4. Overall score = average of word scores

### Fallback (when MFA fails)

Uses Whisper word-level probability as pronunciation proxy:
- High probability (>0.9) = clearly pronounced
- Low probability (<0.5) = unclear/mispronounced

## Cold Start Behavior

SageMaker Serverless Inference scales to 0 when idle:
- **First call after idle**: 30-60s (container startup + model loading)
- **Subsequent calls**: 3-5s (container warm)
- **Idle timeout**: ~5 minutes before scaling to 0

### Mitigation

The backend catches cold start timeouts and falls back to Transcribe scoring. Users see slightly slower results on first call but never a failure.

## Local Testing

```bash
cd packages/scoring-model

# Build container
docker build -t german-trainer-scoring .

# Run locally
docker run -p 8080:8080 \
  -e AWS_REGION=us-east-1 \
  -e AWS_ACCESS_KEY_ID=... \
  -e AWS_SECRET_ACCESS_KEY=... \
  german-trainer-scoring

# Test
curl -X POST http://localhost:8080/invocations \
  -H "Content-Type: application/json" \
  -d '{"audio_s3_bucket":"...","audio_s3_key":"...","expected_text":"Guten Morgen","language":"de"}'
```

## Response Format

```json
{
  "transcribedText": "Guten Morgen",
  "overallScore": 0.85,
  "words": [
    {
      "word": "Guten",
      "wordScore": 0.88,
      "phonemes": [
        {"phoneme": "ɡ", "score": 0.95, "start": 0.1, "end": 0.18},
        {"phoneme": "uː", "score": 0.82, "start": 0.18, "end": 0.35},
        {"phoneme": "t", "score": 0.90, "start": 0.35, "end": 0.42},
        {"phoneme": "ə", "score": 0.85, "start": 0.42, "end": 0.50},
        {"phoneme": "n", "score": 0.88, "start": 0.50, "end": 0.58}
      ]
    }
  ]
}
```

## Cost Optimization Notes

### Current: Real-time Endpoint (always warm)
- Instance: ml.m5.large (~$0.07/hr, ~$50/month)
- On burner accounts: FREE (account pays, gets deleted weekly)
- Latency: always 3-5s ✅

### For Paid Accounts: Warm-up Ping Approach
When moving to a personal paid AWS account, switch to serverless + warm-up ping:
1. Change CDK back to `serverlessConfig` (scales to 0 when idle)
2. Add a `/warm` API endpoint that pings SageMaker
3. Frontend calls `/warm` when player page loads (background, non-blocking)
4. By the time user finishes listening + recording (~30-60s), endpoint is warm
5. Saves ~$50/month, 95% as reliable

### Instance Type Selection
- `ml.m5.large` (2 vCPU, 8GB RAM): sufficient for Whisper tiny + scoring
- Whisper tiny model: 39M params, ~150MB RAM, ~2s inference on CPU
- Could downgrade to `ml.t3.medium` for cheaper (~$0.03/hr) if latency acceptable
