# Scoring Model — Sound-Level Pronunciation Assessment

Docker container for a SageMaker real-time endpoint (ml.c5.xlarge). It scores each sound of each word:
espeak-ng gives the expected German sounds, a wav2vec2 phoneme model hears the sounds, and an alignment
marks every sound ok / variant / length / close / wrong / missing. Whisper tiny adds the transcript.
Full rules, evaluation and pitfalls: [docs/SCORING.md](../../docs/SCORING.md).

```
Audio (webm/ogg) → wav2vec2 phonemes ┐
expected text → espeak-ng phonemes ──┴→ alignment → sound, word and sentence scores
Audio → Whisper tiny → transcript ("you said")
```

## Files

- `phonemes.py` — expected and heard sounds, alignment, all scoring rules
- `scoring.py` — pipeline (ffmpeg, Whisper, phonemes)
- `serve.py` — SageMaker `/ping` and `/invocations`
- `tests/test_phonemes.py` — unit tests for the rules (`python3 -m unittest tests.test_phonemes`)
- `eval/` — evaluation on real recordings, native audio and Polly clips with known mistakes

## Evaluate

```bash
# from the repo root
python3 packages/scoring-model/eval/make_manifest.py
python3 packages/scoring-model/eval/make_synthetic.py --profile <aws-profile>
docker build -t gst-scoring-dev packages/scoring-model
docker run --rm --cpuset-cpus=0-3 -v $PWD:/repo -v /tmp/eval:/out -w /repo --entrypoint python gst-scoring-dev \
  packages/scoring-model/eval/run_eval.py synthetic.json manifest.json --out /out/results.json
python3 packages/scoring-model/eval/summarize.py /tmp/eval/results.json
```

## Local server

```bash
docker build -t german-trainer-scoring .
docker run -p 127.0.0.1:8080:8080 -e AWS_REGION=us-east-1 german-trainer-scoring
curl http://127.0.0.1:8080/ping
```

## Deploy to ECR + SageMaker

```bash
./build-and-push.sh <aws-account-id> us-east-1
# then, in packages/infrastructure:
npx cdk deploy GermanTrainer-Scoring -c scoringImageTag=<commit> --require-approval never
```

SageMaker never re-pulls a tag, so always deploy the commit tag the script prints.

## Models

- **wav2vec2-xlsr-53-espeak-cv-ft** (300M params, ~0.3 s for a 3 s clip on 4 vCPU) — heard sounds
- **espeak-ng** German voice — expected sounds
- **Whisper tiny** (39M params, ~0.4 s) — transcript only
