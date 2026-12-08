# Scoring Architecture

## Overview

The German Speaking Trainer uses a multi-tier scoring system with graceful fallbacks. The goal is phoneme-level pronunciation assessment, with progressively simpler alternatives when the primary system is unavailable.

## Scoring Fallback Chain

```
┌─────────────────────────────────────────────────────────────┐
│ 1. SageMaker Phoneme Scoring (best quality)                 │
│    Whisper + Montreal Forced Aligner                        │
│    Latency: ~2 s (real-time ml.c5.xlarge, always warm)              │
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

## Endpoint and Latency (measured 2026-12-08)

Real-time endpoint `GermanTrainer-Scoring-endpoint` on one `ml.c5.xlarge` (4 vCPU),
always warm, Whisper `tiny` on CPU. Defined in `packages/infrastructure/lib/stacks/scoring-stack.ts`.

| Setup | Typical | Slow (p90) | Worst |
|---|---|---|---|
| Before: Serverless 3 GB, model downloaded at start, temperature retries | 4.6 s | 10.2 s | 45 s |
| Now: `ml.c5.xlarge`, model baked into the image, single-pass decode | 2.1 s | — | 4.5 s (first call) |

Measured with `aws sagemaker-runtime invoke-endpoint` on a real recording (4 calls:
4.5 s, 2.1 s, 2.1 s, 2.1 s). The app adds API Gateway + the sessions Lambda (~0.3 s).

### Pitfalls (each one broke or slowed scoring once)

| Pitfall | Effect | Rule |
|---|---|---|
| gunicorn `--preload` with PyTorch | The model loads in the master, the forked worker deadlocks on the first request: `WORKER TIMEOUT ... SIGKILL` every 2-4 min, the app spins forever | Never add `--preload`. The worker imports `serve.py`, which calls `get_model()` once at boot |
| Whisper temperature fallback (default) | Unsure audio is decoded again at higher temperatures: the same clip took 7 s, 42 s, 32 s | `transcribe(..., temperature=0.0, condition_on_previous_text=False, fp16=False)` in `scoring.py` |
| Model downloaded at container start | Every cold start fetched 75 MB from the internet | The Dockerfile bakes `tiny.pt` into `/opt/ml/whisper` (`WHISPER_DOWNLOAD_ROOT`) |
| Pushing a new image under the same tag | SageMaker never re-pulls a tag, so the endpoint keeps the old code | `build-and-push.sh` tags the image with the git commit; deploy with `-c scoringImageTag=<commit>`, which creates a new model and config |
| Serverless endpoint | Scales to zero, cold starts of 30-60 s | Keep the real-time instance while practising (~$0.20/h list price, estimate) |
| Testing only `/ping` | A healthy ping does not prove scoring works (the `--preload` hang passed it) | After any image change, time a real `invoke-endpoint` call |

If SageMaker fails or times out, the backend falls back to Transcribe (word-level only, slower).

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
- Instance: `ml.c5.xlarge` (~$0.20/h list price, estimate; about $35 per one-week burner account)
- Latency: about 2 s per score (see Endpoint and Latency above)

### For Paid Accounts: Serverless + Warm-up Ping
Serverless scales to zero and saves money, but brings 30-60 s cold starts back. If you switch:
change the endpoint config to `serverlessConfig`, add a `/warm` call when the player opens,
and keep the pitfalls above (no `--preload`, baked model, single-pass decode).

### Instance Type Selection
- `ml.c5.xlarge` (4 vCPU): current choice, about 2 s per score
- `ml.m5.large` (2 vCPU, 8GB RAM): enough for Whisper tiny, slower
- Whisper tiny model: 39M params, ~150MB RAM, ~2s inference on CPU
- Could downgrade to `ml.t3.medium` for cheaper (~$0.03/hr) if latency acceptable
