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

### Pipeline (sound-level scorer `phoneme-v1`, since 2026-12-13)

```
Audio (webm) → ffmpeg (wav 16 kHz) ─┬→ wav2vec2 phoneme model → heard sounds ─┐
                                     │                                          ├→ align → sound / word / sentence scores
expected text → espeak-ng (de) ──────┼──────────────────→ expected sounds ─────┘
                                     └→ Whisper tiny → transcript + "you said" word (display only)
```

Code: `packages/scoring-model/phonemes.py` (all scoring rules), `scoring.py` (pipeline).

1. **Expected sounds**: espeak-ng (via `phonemizer`) turns each word into IPA phonemes, e.g. `Wissenschaft` → `v ɪ s ə n ʃ a f t`.
2. **Heard sounds**: `facebook/wav2vec2-xlsr-53-espeak-cv-ft` (trained to output espeak phonemes) transcribes the recording into phonemes, greedy CTC decoding.
3. **Alignment**: a weighted edit distance (Gotoh, cheaper runs of missing sounds, ties broken on word boundaries) lines the two lists up, so one skipped word costs only that word.
4. **Each expected sound** gets a status and score:

| Status | Meaning | Score |
|---|---|---|
| ok | same sound | 1.0 |
| variant | accepted variant (vocalised r: `ɐ` ≈ `r`) | 0.95 |
| length | right sound, vowel too short or long | 0.9 |
| close | near miss (`ɪ`/`i`, `ə`/`ɛ`, final `d`/`t`, `ts`/`s` ...) | 0.7 |
| wrong | another sound (`ʃ` said as `s`, `ç` as `ʃ`, `y` as `u`) | 0.1 |
| missing | not heard | 0 |

5. **Word score** = mean of its sound scores (extra sounds count half a sound against it), capped at `0.5 + 0.5 × worst sound`. One wrong sound makes the word red (≤ 0.55), one close sound yellow (≤ 0.85).
6. **Sentence score** = word scores weighted by word length. When fewer than 60% of the sounds were recognised (another sentence, noise), it is multiplied by `(recognised / 0.6)²`.
7. The UI shows each word coloured (green ≥ 90, yellow ≥ 75, red below); tapping a word shows the target and heard IPA and each sound, e.g. `/ʃ/ → /s/`, `/t/ missing`.

Rules equal by design (espeak and the model disagree, not the learner): `ɑ` = `a`, all r sounds = `r`, `ɜ` = `ɐ`, `ɔø` = `ɔʏ`.

### Evaluation (2026-12-13)

`packages/scoring-model/eval/`: `make_manifest.py` (real family recordings from `data/s3-recordings` + native lesson audio + native audio checked against another sentence), `make_synthetic.py` (Polly clips with known mistakes via SSML `<phoneme>`), `run_eval.py` (runs inside the scoring image, old and new scorer), `summarize.py`. Unit tests: `python3 -m unittest tests.test_phonemes` in `packages/scoring-model`.

Sentence scores in % (263 clips, 2026-12-13):

| Clips | n | New median | New range | Old median | Old range |
|---|---|---|---|---|---|
| native lesson audio | 30 | 91 | 66-100 | 86 | 16-99 |
| Polly, correct | 10 | 98 | 89-100 | 86 | 70-96 |
| Polly, missing sounds | 2 | 68 | 63-73 | 46 | 39-54 |
| Polly, wrong sounds | 8 | 76 | 55-100 | 31 | 15-79 |
| Polly, missing word | 2 | 69 | 64-74 | 44 | 43-46 |
| real family recordings | 197 | 63 | 0-93 | 38 | 0-93 |
| English voice reading German | 3 | 52 | 37-66 | 9 | 9-20 |
| native audio, other sentence | 10 | 11 | 2-26 | 16 | 15-32 |
| silence | 1 | 0 | 0 | 0 | 0 |

Real recordings by band, new (old): below 40: 14 (102), 40-59: 61 (57), 60-74: 93 (23), 75-89: 28 (14), 90+: 1 (1).
The two "wrong sounds" clips at 89-100 are Daniel clips where Polly ignored the `<phoneme>` hint. The old scorer gave
correct natives as little as 16 and could not tell a wrong sound from a wrong word; the new one stays strict on
learners (one wrong sound = red word) but no longer punishes a slip in word order or a Whisper mishearing.
Speed: median 0.65 s per clip on 4-8 vCPU in the container (Whisper 0.4 s + wav2vec2 0.3 s, warm).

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
| More torch threads than CPUs | `set_num_threads(os.cpu_count())` on a CPU-limited container (or two models setting threads) made each clip 20-40 s instead of 0.6 s | `scoring.py` uses `len(os.sched_getaffinity(0))`; reset threads after loading a second scorer |
| CTC forced-alignment confidence as a score | Correct native sounds got 0.004-0.1, so natives scored ~85 | Not used. Scores come from the sound match only |
| Polly `<phoneme>` on some voices | Hans (standard) and partly Daniel ignore the IPA, so "mistake" clips are said correctly | Check `heardIpa` before trusting a synthetic label; Vicki (neural) follows it |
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
  "scorer": "phoneme-v1",
  "transcribedText": "Der Tisch",
  "heardIpa": "d ɛ r t ɪ s",
  "completeness": 0.83,
  "overallScore": 0.62,
  "words": [
    {
      "word": "Tisch",
      "wordScore": 0.55,
      "spoken": "Tisch",
      "expectedIpa": "tɪʃ",
      "heardIpa": "tɪs",
      "extraSounds": 0,
      "feedback": "/ʃ/ sounded like /s/",
      "phonemes": [
        {"phoneme": "t", "status": "ok", "heard": "t", "score": 1.0},
        {"phoneme": "ɪ", "status": "ok", "heard": "ɪ", "score": 1.0},
        {"phoneme": "ʃ", "status": "wrong", "heard": "s", "score": 0.1}
      ]
    }
  ]
}
```

The backend stores `overallScore × maxScore` (`maxScore` = letters in the sentence) and passes `phonemes`, `feedback`, `expectedIpa`, `heardIpa` and `spoken` to the player.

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
