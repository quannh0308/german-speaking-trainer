# Known Limitations

## Scoring & Pronunciation

| Limitation | Impact | Ideal Solution |
|---|---|---|
| **Word-level scoring only** — checks if you said the right word, NOT how well you pronounced it | Can't detect accent issues (e.g. missing L in "World") | Azure Speech Pronunciation Assessment or self-hosted forced alignment (Kaldi/Montreal Forced Aligner) |
| **No phoneme-level feedback** — can't tell you which sound within a word is wrong | User doesn't know WHY a word is red | Forced alignment with acoustic model scoring |
| **Transcribe-based** — if Transcribe recognizes your word (even with bad accent), you get 100% | False positives for accented speech | Acoustic model comparison instead of STT |
| **iOS/Safari: no instant scoring** — Web Speech API doesn't support German on iOS | Falls back to backend Transcribe (15-25s) or times out → Mock | WebSocket streaming or accept latency |
| **API Gateway 29s timeout** — backend Transcribe batch can exceed this | Scoring fails silently, shows Mock | Use Transcribe Streaming (needs ogg format) or async polling |

## Content & Media

| Limitation | Impact | Ideal Solution |
|---|---|---|
| **No cover images** — Amazon Titan Image Generator v1 is EOL, no active replacement | Content cards show "No image" placeholder | Use Stability AI on Bedrock or external image API |
| **No video content** — only AI-generated audio with text | Can't watch native speakers' mouth movements | Build video import pipeline (YouTube/DW) |
| **AI-generated content only** — no real native speaker recordings | Less natural intonation from Polly TTS | Import real German media content |
| **18 content items** — limited library | Users run out of content quickly | Generate more via CLI or add content management UI |

## Platform & Infrastructure

| Limitation | Impact | Ideal Solution |
|---|---|---|
| **AWS burner account expires May 21** — all infrastructure will be deleted | App goes offline in ~6 days | Create new account or sync data locally before expiry |
| **No offline mode** — requires internet for all features | Can't practice without connectivity | Service worker + local audio cache |
| **Single user** — no multi-user support, one Cognito account | Can't share with others | Add user registration flow |
| **No data persistence across accounts** — scores lost if account expires | Progress lost on redeployment | Implement local-first data sync (spec 07) |

## UX Gaps vs EnglishCentral

| Feature | EnglishCentral | Our App | Gap |
|---|---|---|---|
| Pronunciation scoring | Phoneme-level acoustic comparison | Word presence detection via STT | Major — can't detect accent issues |
| Word audio isolation | Click word → hear just that word from YOUR recording | Click word → hear TTS of correct pronunciation | Can't replay your own word-level audio |
| Video with lip sync | Native speaker video with subtitle overlay | Audio-only with text | No visual mouth reference |
| Adaptive difficulty | Adjusts based on your weak phonemes | Static difficulty levels | No personalization |
| Spaced repetition | Resurfaces words you struggle with | No repetition system | No long-term learning optimization |
| Progress tracking | Detailed history, streaks, levels | Session scores only (not persisted across sessions) | No longitudinal tracking |
| Mobile app | Native iOS/Android apps | Web only (limited on iOS) | No native mobile experience |

## Browser Compatibility

| Browser | Instant Scoring | Backend Scoring | Recording | Notes |
|---|---|---|---|---|
| Chrome Desktop | ✅ Web Speech API | ✅ | ✅ | Best experience |
| Firefox Desktop | ❌ No Web Speech API | ✅ | ✅ | Falls back to backend |
| Safari Desktop | ⚠️ Limited | ✅ | ✅ | May not support German |
| Chrome iOS | ❌ Uses WebKit | ⚠️ May timeout | ✅ | All iOS browsers use Safari engine |
| Safari iOS | ❌ | ⚠️ May timeout | ✅ | 15-25s scoring latency |

## Architecture Decisions & Tradeoffs

1. **Why not Azure Speech?** — Project requirement to stay AWS-native. Azure has the best pronunciation API but adds a vendor dependency.

2. **Why not Transcribe Streaming?** — Browser records as webm/opus, but Transcribe Streaming only accepts ogg-opus or PCM. Format conversion in Lambda adds complexity. Batch Transcribe accepts webm but is slow.

3. **Why Browser Speech Recognition?** — Instant results (0 latency), free, no server cost. But only works on Chrome desktop for German. Acceptable tradeoff for MVP.

4. **Why mock scoring fallback?** — Better UX to show approximate scores immediately than to show nothing or a loading spinner for 30s. Users can still practice the flow even when real scoring is unavailable.

## Recently Addressed

| Former Limitation | Resolution | Remaining Tradeoff |
|---|---|---|
| No phoneme-level scoring | SageMaker + Whisper + MFA (Spec 17) | Real-time endpoint costs ~$0.20/h while deployed (no cold starts) |
| Scoring timeout (29s) | Browser Speech API for instant scoring | Only works on Chrome desktop |
| Slow Transcribe batch | Added streaming + browser fallback | iOS still uses batch (15-25s) |

## UX / Frontend

| Limitation | Impact | Fix |
|---|---|---|
| **No pagination on content browser** | All 100 items loaded at once. Will be slow at 500+ items. | Add infinite scroll or page buttons with nextToken from API |
| **No search/filter by title** | Can only filter by topic + difficulty, not keyword search | Add text search on title field |
| **No sorting** | Items shown in DynamoDB scan order (random) | Add sort by date, difficulty, or popularity |
