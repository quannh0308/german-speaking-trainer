# Transcribe Streaming — Fast pronunciation scoring (2-3s)

> Replace batch Transcribe (15-30s, times out) with streaming Transcribe.
> Lambda reads recording from S3, streams to Transcribe, gets per-word confidence in 2-3s.

---

## Task 1: Implement streaming transcription service
- [ ] 1.1 Create `packages/backend/src/services/transcribe-streaming.ts`
- [ ] 1.2 Use `@aws-sdk/client-transcribe-streaming` StartStreamTranscriptionCommand
- [ ] 1.3 Read audio from S3, convert to PCM/wav chunks, stream to Transcribe
- [ ] 1.4 Return same interface: `{ transcribedText, confidence, words[] }`
- [ ] 1.5 Git commit

## Task 2: Wire into session-analyze handler
- [ ] 2.1 Replace `transcribeAudio()` call with new streaming version
- [ ] 2.2 Deploy and test end-to-end
- [ ] 2.3 Git commit
