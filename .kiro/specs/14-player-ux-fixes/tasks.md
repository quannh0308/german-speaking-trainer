# Player UX Fixes — EnglishCentral-like experience

#[[file:.kiro/specs/german-speaking-trainer/requirements.md]]

> **All tasks in this file can be executed with "run all tasks".** No external services or human interaction required.
>
> ## ⚠️ Important Notes
>
> **Command line caution:** Break long commands into short, single-line commands. Never paste multi-line commands.
>
> **Commit after each task:** After completing each top-level task, commit all changes.
>
> **Context:** The player at packages/frontend/src/pages/SpeakingPlayer.tsx is a simplified EnglishCentral-like flow.
> Backend scoring (Transcribe + Bedrock) is implemented but frontend falls back to mock. S3 recordings bucket
> may need CORS. Content segments are too long for speaking practice.

---

## Task 1: Fix real scoring pipeline (upload → Transcribe → Bedrock)
- [ ] 1.1 Add CORS configuration to the recordings S3 bucket in CDK (allow PUT from CloudFront origin)
- [ ] 1.2 Debug and fix the frontend scoring flow: ensure presigned URL upload works, analyze API is called correctly
- [ ] 1.3 Add console.log breadcrumbs in the scoring flow so failures are visible in browser devtools
- [ ] 1.4 Test end-to-end: record audio → verify it appears in S3 → verify Transcribe job runs → verify Bedrock scores
- [ ] 1.5 If Transcribe/Bedrock fails, show "Mock Score (real scoring unavailable)" label so user knows
- [ ] 1.6 Git commit: `git add -A && git commit -m "fix(14.1): wire real scoring pipeline"`

## Task 2: Shorter segments + regenerate content
- [ ] 2.1 Update content generation prompt to produce 6-8 segments per item, max 8-12 words per segment (speaking-friendly chunks)
- [ ] 2.2 Delete all existing content from DynamoDB
- [ ] 2.3 Regenerate 18 content items (2 per topic×difficulty) with shorter segments and Polly audio
- [ ] 2.4 Verify content loads in browser with new shorter segments
- [ ] 2.5 Git commit: `git add -A && git commit -m "fix(14.2): shorter segments for speaking practice"`

## Task 3: Replay and re-record (EnglishCentral loop)
- [ ] 3.1 Add "Listen Again" button in SPEAK phase that replays the current segment audio
- [ ] 3.2 Fix "Play Again" button in LISTEN phase (ensure audioRef.current.play() works)
- [ ] 3.3 Add "Try Again" button in SCORE phase that returns to SPEAK phase for re-recording
- [ ] 3.4 Keep best score when re-recording (don't overwrite with worse score)
- [ ] 3.5 Git commit: `git add -A && git commit -m "feat(14.3): replay and re-record loop"`

## Task 4: Word-click translation + TTS
- [ ] 4.1 Make each word in the German text clickable (split by whitespace, wrap in <button>)
- [ ] 4.2 On word click: show popover with English translation (call /translate API or use segment.words data)
- [ ] 4.3 On word click: play TTS pronunciation (call /tts API or use browser speechSynthesis as fallback)
- [ ] 4.4 In SCORE phase: clicking a scored word shows comparison info (expected vs transcribed)
- [ ] 4.5 Git commit: `git add -A && git commit -m "feat(14.4): word-click translation and TTS"`

## Task 5: Numeric scoring system
- [ ] 5.1 Add point values per segment based on difficulty: beginner=10-20pts, intermediate=30-50pts, advanced=60-100pts
- [ ] 5.2 Calculate segment points = base_points × (score_percentage / 100)
- [ ] 5.3 Display: segment shows "42/60 pts" alongside the percentage
- [ ] 5.4 Session complete screen shows total points earned vs max possible
- [ ] 5.5 Per-word display: keep color coding (green/yellow/red) + show word-level percentage on hover
- [ ] 5.6 Git commit: `git add -A && git commit -m "feat(14.5): numeric scoring system"`

## Task 6: Deploy and verify
- [ ] 6.1 Build frontend: `cd packages/frontend && npm run build`
- [ ] 6.2 Deploy backend: `cd packages/infrastructure && AWS_DEFAULT_REGION=us-east-1 npx cdk deploy GermanTrainer-API --require-approval never`
- [ ] 6.3 Sync frontend to S3 and invalidate CloudFront
- [ ] 6.4 Verify full flow works at https://diokz1hqfbydj.cloudfront.net
- [ ] 6.5 Git commit: `git add -A && git commit -m "chore(14.6): deploy player UX fixes"`
