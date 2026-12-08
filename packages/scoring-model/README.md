# Scoring Model — Phoneme-Level Pronunciation Assessment

Docker container for a SageMaker real-time endpoint (ml.c5.xlarge; see docs/SCORING.md for pitfalls) that provides phoneme-level pronunciation scoring using Whisper + Montreal Forced Aligner.

## Architecture

```
Audio (webm/ogg) → Whisper (transcribe) → MFA (forced alignment to expected text) → Per-phoneme scores
```

## Local Development

```bash
# Build
docker build -t german-trainer-scoring .

# Run locally
docker run -p 8080:8080 -e AWS_REGION=us-east-1 german-trainer-scoring

# Test health
curl http://localhost:8080/ping

# Test scoring (requires audio file in S3)
curl -X POST http://localhost:8080/invocations \
  -H "Content-Type: application/json" \
  -d '{"audio_s3_bucket":"germantrainer-storage-recordings","audio_s3_key":"recordings/test/seg-0.webm","expected_text":"Die Regierung möchte","language":"de"}'
```

## Deploy to ECR + SageMaker

```bash
chmod +x build-and-push.sh
./build-and-push.sh 181194338862 us-east-1
```

Then deploy the CDK ScoringStack which creates the SageMaker endpoint.

## Scoring Algorithm

1. **Whisper** transcribes audio with word timestamps and probability scores
2. **MFA** performs forced alignment of audio against expected phoneme sequence
3. **Phoneme scoring**: each phoneme scored by duration (short = poorly articulated)
4. **Word score**: average of constituent phoneme scores
5. **Fallback**: if MFA fails, uses Whisper word probability as pronunciation proxy

## Models Used

- **Whisper tiny** (39M params, ~2s inference on CPU)
- **MFA German acoustic model** (pretrained, ~1s alignment)
- **MFA German dictionary** (word → phoneme mapping)
