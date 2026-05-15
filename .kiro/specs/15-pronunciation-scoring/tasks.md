# Pronunciation Scoring — Switch to Transcribe Confidence-Based Scoring

#[[file:.kiro/specs/german-speaking-trainer/requirements.md]]

> ## Summary
> Replace the current Claude text-matching scoring with Amazon Transcribe's word-level
> confidence scores. This provides actual pronunciation quality feedback rather than
> just checking if the correct words were spoken.
>
> ## How it works
> 1. Transcribe returns per-word confidence (0.0-1.0) reflecting how clearly each word was pronounced
> 2. Map confidence to pronunciation score: high confidence = good pronunciation
> 3. Align transcribed words to expected words using position matching
> 4. Words that are missing get score 0, extra words are ignored

---

## Task 1: Update transcribe service to return word-level confidence
- [ ] 1.1 Modify `packages/backend/src/services/transcribe.ts` — return word-level items with confidence scores from the Transcribe JSON output
- [ ] 1.2 Update `TranscriptionResult` interface to include `words: Array<{ word: string; confidence: number; startTime: number; endTime: number }>`
- [ ] 1.3 Git commit: `git add -A && git commit -m "feat(15.1): transcribe returns word-level confidence"`

## Task 2: Replace Bedrock scoring with confidence-based scoring
- [ ] 2.1 Create new scoring function in `packages/backend/src/services/scoring-engine.ts` that takes transcribed words + expected text and produces per-word scores based on confidence
- [ ] 2.2 Algorithm: align transcribed words to expected words (fuzzy match by position), use confidence as pronunciation score
- [ ] 2.3 Update `session-analyze.ts` to use confidence-based scoring instead of Bedrock comparison (remove Bedrock call from scoring path)
- [ ] 2.4 Keep the same response format: `{ wordScores: [{expected, spoken, score, feedback}], score, maxScore }`
- [ ] 2.5 Git commit: `git add -A && git commit -m "feat(15.2): confidence-based pronunciation scoring"`

## Task 3: Deploy and verify
- [ ] 3.1 Deploy backend: `cd packages/infrastructure && AWS_DEFAULT_REGION=us-east-1 npx cdk deploy GermanTrainer-API --require-approval never`
- [ ] 3.2 Test end-to-end: record speech → verify scores reflect pronunciation quality
- [ ] 3.3 Git commit: `git add -A && git commit -m "chore(15.3): deploy pronunciation scoring"`
