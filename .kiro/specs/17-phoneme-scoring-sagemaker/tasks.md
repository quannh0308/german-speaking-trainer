# Phoneme-Level Pronunciation Scoring via SageMaker

#[[file:.kiro/specs/german-speaking-trainer/requirements.md]]

> **Goal:** Replace word-level text matching with phoneme-level pronunciation scoring using
> Whisper + Montreal Forced Aligner (MFA) on SageMaker Serverless Inference.
>
> ## Architecture
> ```
> Browser records audio → S3 upload → Lambda → SageMaker Endpoint → Return phoneme scores
>                                                    ↓
>                                     Docker: Whisper (transcribe) + MFA (forced alignment)
>                                                    ↓
>                                     Per-phoneme confidence + per-word pronunciation score
> ```
>
> ## Key Decisions
> - SageMaker Serverless Inference (scales to 0, no idle cost, redeployable via CDK)
> - Whisper tiny/base for fast transcription (~2s)
> - Montreal Forced Aligner with pretrained German model for phoneme alignment
> - Cold start ~30-60s on first call, subsequent calls ~3-5s
> - All infrastructure in CDK (fully redeployable to new burner account)
> - Model artifacts stored in S3 (part of CDK stack)
>
> ## ⚠️ Important Notes
>
> **Command line caution:** Break long commands into short, single-line commands.
>
> **Commit after each task:** After completing each top-level task, commit all changes.
>
> **Prerequisites:** AWS account with SageMaker access. CDK bootstrap completed.

---

## Task 1: Create SageMaker inference container
- [ ] 1.1 Create `packages/scoring-model/Dockerfile` — Python 3.11 base with: whisper (openai-whisper), montreal-forced-aligner, torch (CPU), flask/gunicorn for serving
- [ ] 1.2 Create `packages/scoring-model/serve.py` — SageMaker inference handler:
  - POST /invocations: accepts {audio_s3_key, expected_text, language: "de"}
  - Whisper transcribes audio → MFA aligns to expected phonemes → compute GOP-like scores
  - Returns: {words: [{word, phonemes: [{phoneme, score}], wordScore}], overallScore}
- [ ] 1.3 Create `packages/scoring-model/requirements.txt` — pin all dependencies
- [ ] 1.4 Create `packages/scoring-model/build-and-push.sh` — script to build Docker image and push to ECR
- [ ] 1.5 Test locally: `docker build` and verify the container starts and responds to /ping
- [ ] 1.6 Git commit: `git add -A && git commit -m "feat(17.1): SageMaker scoring container with Whisper + MFA"`

## Task 2: CDK infrastructure for SageMaker endpoint
- [ ] 2.1 Create `packages/infrastructure/lib/stacks/scoring-stack.ts` — new CDK stack:
  - ECR repository for the scoring container
  - SageMaker Model (references ECR image)
  - SageMaker Serverless Endpoint Config (memory: 4096MB, max concurrency: 2)
  - SageMaker Endpoint
  - IAM role for SageMaker (S3 read access to recordings bucket)
- [ ] 2.2 Update `packages/infrastructure/bin/app.ts` — add ScoringStack to the CDK app
- [ ] 2.3 Export endpoint name as stack output for Lambda to reference
- [ ] 2.4 Add SageMaker InvokeEndpoint permission to sessions Lambda role
- [ ] 2.5 Add SCORING_ENDPOINT_NAME environment variable to sessions Lambda
- [ ] 2.6 Git commit: `git add -A && git commit -m "feat(17.2): CDK stack for SageMaker scoring endpoint"`

## Task 3: Build and deploy scoring container to ECR
- [ ] 3.1 Create ECR repository: `aws ecr create-repository --repository-name german-trainer-scoring`
- [ ] 3.2 Build Docker image: `docker build -t german-trainer-scoring packages/scoring-model/`
- [ ] 3.3 Tag and push to ECR
- [ ] 3.4 Deploy CDK scoring stack: `npx cdk deploy GermanTrainer-Scoring`
- [ ] 3.5 Verify endpoint is InService: `aws sagemaker describe-endpoint`
- [ ] 3.6 Git commit: `git add -A && git commit -m "feat(17.3): deploy scoring container to ECR + SageMaker"`

## Task 4: Integrate scoring endpoint into session-analyze handler
- [ ] 4.1 Create `packages/backend/src/services/sagemaker-scoring.ts`:
  - Invoke SageMaker endpoint with audio S3 key + expected text
  - Parse response into WordScore[] format (compatible with existing frontend)
  - Handle cold start timeout gracefully (retry once after 60s)
- [ ] 4.2 Update `packages/backend/src/handlers/session-analyze.ts`:
  - Try SageMaker scoring first (phoneme-level)
  - Fall back to Transcribe confidence scoring if SageMaker unavailable/cold
  - Return same response format (frontend unchanged)
- [ ] 4.3 Add `feedback` field with phoneme-level detail: "phoneme /l/ scored 0.3 — try lifting tongue tip"
- [ ] 4.4 Git commit: `git add -A && git commit -m "feat(17.4): integrate SageMaker phoneme scoring into analyze handler"`

## Task 5: Frontend updates for phoneme feedback
- [ ] 5.1 Update score display — when phoneme data available, show expandable phoneme breakdown per word
- [ ] 5.2 Color-code phonemes: green (>0.8), yellow (0.5-0.8), red (<0.5)
- [ ] 5.3 Show pronunciation tip from feedback field (e.g. "try lifting tongue tip for /l/")
- [ ] 5.4 Build and deploy frontend
- [ ] 5.5 Git commit: `git add -A && git commit -m "feat(17.5): phoneme-level feedback UI"`

## Task 6: End-to-end testing and deployment
- [ ] 6.1 Test full flow: record → upload → SageMaker scores → phoneme results displayed
- [ ] 6.2 Test cold start scenario: first call after idle → verify graceful handling
- [ ] 6.3 Test fallback: disable SageMaker endpoint → verify Transcribe fallback works
- [ ] 6.4 Deploy all stacks: `npx cdk deploy --all`
- [ ] 6.5 Sync frontend to S3 and invalidate CloudFront
- [ ] 6.6 Git commit: `git add -A && git commit -m "feat(17.6): deploy phoneme scoring end-to-end"`

## Task 7: Update documentation
- [ ] 7.1 Update `docs/ARCHITECTURE.md` — add SageMaker scoring stack, container architecture, data flow
- [ ] 7.2 Update `docs/DEPLOYMENT.md` — add ECR build/push steps, SageMaker deployment
- [ ] 7.3 Update `docs/LIMITATIONS.md` — move phoneme scoring from "limitation" to "implemented", note cold start tradeoff
- [ ] 7.4 Update `docs/API.md` — document enhanced scoring response format with phoneme data
- [ ] 7.5 Create `docs/SCORING.md` — dedicated doc explaining scoring architecture, algorithms, fallback chain
- [ ] 7.6 Update `packages/scoring-model/README.md` — how to build, test, deploy the container locally
- [ ] 7.7 Git commit: `git add -A && git commit -m "docs(17.7): update all documentation for phoneme scoring"`
