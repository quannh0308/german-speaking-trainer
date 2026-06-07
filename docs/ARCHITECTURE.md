# GermanLearningApp — Use Cases & Architecture

_Last updated: 2026-06-07_

---

## 1. Use Cases (User Flows)

### UC-1: Speaking Practice ✅ (LIVE)
```
Browse Content → Pick item → SpeakingPlayer
  → Listen to native audio (Polly)
  → Record yourself segment-by-segment
  → Get pronunciation score (SageMaker phoneme OR Bedrock word-match OR browser SpeechRecognition)
  → See word-by-word translation on tap (with IPA)
  → Words auto-accumulate into vocabulary bank
```
**Trigger:** User browses content list (sorted: unspoken first)
**Output:** Pronunciation score saved, vocabulary bank grows

---

### UC-2: Vocabulary Flashcards ✅ (LIVE, untested)
```
Vocabulary tab → See all accumulated words
  → Filter: All | New | Learning | Mastered
  → Flashcard: see German → tap → reveal English + IPA
  → Self-rate: Again | Hard | Good | Easy
```
**Trigger:** User navigates to /vocabulary
**Input:** Words accumulated from UC-1 speaking sessions
**Output:** Words move through mastery states

---

### UC-3: Spaced Repetition Review (NEW — P0)
```
Home → "23 words due" badge → Start Review
  → Card shows German word + audio
  → User thinks or speaks the answer
  → Tap reveal: English + IPA + example sentence from original content
  → Rate: Again (1min) | Hard (10min) | Good (1day) | Easy (4days)
  → SM-2 algorithm adjusts next review date
  → Session ends → streak increments
```
**Trigger:** Due word count > 0 (calculated from SRS intervals)
**Data:** SRS state per word (interval, ease, nextReview, repetitions)
**Output:** Long-term vocabulary retention

---

### UC-4: Grammar Drills (NEW — P0)
```
Grammar tab → Pick topic (Articles | Conjugation | Cases | Word Order)
  → Drill session (10 questions):

  Type A — Fill-the-blank:
    "Ich ___ Wasser." [trinke/trinkst/trinkt] → speak or tap

  Type B — Article drill:
    "___ Hund" [der/die/das] → tap

  Type C — Sentence builder:
    Rearrange: [heute / ich / gehe / ins Kino] → drag to V2 position

  Type D — Conjugation grid:
    "gehen" → fill: ich gehe, du gehst, er geht...

  → Score per drill → XP earned
  → Wrong answers → added to SRS for review
```
**Trigger:** User selects grammar topic
**Data:** Static drill content (data/grammar/*.json)
**Output:** Grammar score, wrong items enter SRS review queue

---

### UC-5: Dictation (NEW — P1)
```
Dictation mode (inside SpeakingPlayer or standalone)
  → Audio plays segment (normal speed)
  → User types what they heard
  → Submit → character-level diff:
    ✅ "Im Dezember öffnen"
    ❌ "Weinachtsmarkte" → "Weihnachtsmärkte" (missing ä, h)
  → Replay: slower / normal
  → Score = character accuracy %
```
**Trigger:** Toggle "Dictation mode" on any content item
**Data:** Reuses existing content segments (no new data)
**Output:** Dictation score, spelling mistakes highlighted

---

### UC-6: Guided Learning Path (NEW — P1)
```
"My Journey" tab → Visual path (vertical tree):
  🟢 Unit 1: Greetings (A1) — COMPLETED
    └─ Lesson 1: Hallo & Tschüss (speaking → UC-1)
    └─ Lesson 2: Sich vorstellen (speaking → UC-1)
    └─ Lesson 3: Grammar — sein/haben (drill → UC-4)
    └─ 🏆 Unit Test (70% to pass)
  🟡 Unit 2: At the Café (A1) — IN PROGRESS
    └─ ...
  ⚪ Unit 3: Daily Routine (A1) — LOCKED
```
**Trigger:** User navigates to /journey
**Data:** Curriculum definitions (data/curriculum/*.json) + user progress
**Output:** Structured A1→B2 progression with unlock gates

---

### UC-7: Conversation / Dialog (NEW — P2)
```
Conversations tab → Pick scenario (e.g., "At the Bakery")
  → NPC speaks: "Guten Morgen! Was darf es sein?"
  → Prompt: "Order a bread roll and coffee"
  → User speaks response → pronunciation scored against expected
  → NPC responds based on user's answer
  → Multi-turn exchange (4-8 turns per scenario)
  → Dialog completion score
```
**Trigger:** User picks a conversation scenario
**Data:** Dialog scripts (data/dialogs/*.json)
**Output:** Conversational confidence score

---

### UC-8: Gamification & Streaks (NEW — P2)
```
Home (always visible):
  🔥 7-day streak | 🎯 3/5 daily goal | ⭐ 1,240 XP

Daily goal = complete 5 activities (any mix):
  - Speak 1 content item (UC-1)
  - Review 10 SRS words (UC-3)
  - Complete 1 grammar drill (UC-4)
  - Do 1 dictation (UC-5)
  - Practice 1 dialog turn (UC-7)

Achievements:
  🏅 "First Words" — speak first content
  🏅 "Casual" — 7-day streak
  🏅 "Dedicated" — 30-day streak
  🏅 "Wortschatz" — 100 words mastered
  🏅 "Grammar Nerd" — all A1 grammar complete
  🏅 "A1 Certified" — all A1 units passed
```
**Trigger:** Automatic after any activity
**Data:** Streak counter, XP total, badge list, daily activity count
**Output:** Motivation + retention

---

## 2. Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                         FRONTEND (React SPA)                         │
│  iOS Chrome / Mobile Web / Desktop                                   │
├─────────────────────────────────────────────────────────────────────┤
│  Pages:                                                              │
│  /home (dashboard + streak + due reviews)                            │
│  /browse (content list, sorted unspoken-first)                       │
│  /player/:id (SpeakingPlayer + dictation toggle)                     │
│  /vocabulary (flashcards + SRS review)                               │
│  /grammar (drill topics + drill sessions)                            │
│  /journey (guided A1→B2 path)                                        │
│  /conversations (dialog scenarios)                                   │
│  /profile (settings, streak history, badges)                         │
│                                                                      │
│  Data layer:                                                         │
│  - localStorage (offline-first: scores, SRS state, streak, vocab)    │
│  - Vite import.meta.glob (static content from data/*.json at build)  │
│  - API calls (recording upload, transcription, scoring, sync)        │
└────────────────────────────┬────────────────────────────────────────┘
                             │ HTTPS
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    API GATEWAY (REST, Cognito auth)                   │
├─────────────────────────────────────────────────────────────────────┤
│  POST /sessions/{id}/analyze  → session-analyze Lambda               │
│  GET  /content                → content Lambda                       │
│  POST /scores                 → scores Lambda                        │
│  GET  /scores/{userId}        → scores Lambda                        │
│  POST /translate              → translate Lambda                     │
│  POST /tts                    → TTS Lambda (Polly)                   │
│  GET  /exercises              → exercises Lambda                     │
│  POST /exercises/generate     → exercises-generate Lambda            │
│  GET  /drills                 → drills Lambda                        │
│  POST /drills/score           → drills Lambda                        │
└──────────┬──────────────────────────────┬───────────────────────────┘
           │                              │
           ▼                              ▼
┌─────────────────────┐      ┌─────────────────────────────┐
│   AWS LAMBDA         │      │   AI/ML SERVICES             │
│   (Node.js 20)       │      │                             │
│                      │      │  ┌─────────────────────┐    │
│  - session-analyze   │─────▶│  │ SageMaker Serverless│    │
│  - content           │      │  │ (Whisper + MFA)     │    │
│  - scores            │      │  │ Phoneme-level score │    │
│  - translate         │      │  └─────────────────────┘    │
│  - tts               │      │                             │
│  - exercises         │      │  ┌─────────────────────┐    │
│  - drills            │      │  │ Amazon Bedrock      │    │
│  - sync-worker       │      │  │ (Claude Haiku)      │    │
│  - content-generate  │      │  │ Word-match scoring  │    │
│                      │      │  └─────────────────────┘    │
└──────────┬───────────┘      │                             │
           │                  │  ┌─────────────────────┐    │
           │                  │  │ Amazon Transcribe   │    │
           │                  │  │ Speech → Text       │    │
           │                  │  └─────────────────────┘    │
           │                  │                             │
           │                  │  ┌─────────────────────┐    │
           │                  │  │ Amazon Polly        │    │
           │                  │  │ Text → Speech (TTS) │    │
           │                  │  │ Daniel/Vicki/Hannah │    │
           │                  │  └─────────────────────┘    │
           │                  └─────────────────────────────┘
           ▼
┌─────────────────────────────────────────────────────────────────────┐
│                          STORAGE LAYER                                │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  DynamoDB Tables (5 existing + 0 new needed):                        │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ GermanTrainer-Storage-Content                                 │   │
│  │ PK: CONTENT#{id}  SK: META | SEG#{n}                         │   │
│  │ Stores: title, englishTitle, topic, difficulty, segments,     │   │
│  │         words, translations, audio refs, voice, tone          │   │
│  └──────────────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ GermanTrainer-Storage-Scores                                  │   │
│  │ PK: USER#{id}  SK: SCORE#{contentId}#{timestamp}              │   │
│  │                    SUMMARY#{contentId}                         │   │
│  │                    STREAK (NEW — gamification state)           │   │
│  │                    SRS#{word} (NEW — spaced repetition)        │   │
│  │                    PROGRESS#{unitId} (NEW — curriculum)        │   │
│  │ Stores: scores, streaks, SRS intervals, unit completion       │   │
│  └──────────────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ GermanTrainer-Storage-Exercises                               │   │
│  │ PK: USER#{id}  SK: EX#{type}#{id}                             │   │
│  │ Stores: generated exercises, user answers, results            │   │
│  └──────────────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ GermanTrainer-Storage-Translations                            │   │
│  │ PK: WORD#{german}  SK: LANG#{target}                          │   │
│  │ Stores: cached translations to avoid repeated API calls       │   │
│  └──────────────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ GermanTrainer-Storage-Drills                                  │   │
│  │ PK: DRILL#{id}  SK: META | Q#{n}                              │   │
│  │ PK: USER#{id}  SK: DRILL_SCORE#{drillId}#{timestamp}          │   │
│  │ Stores: grammar drill definitions + user drill scores         │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                      │
│  S3 Buckets (4):                                                     │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ germantrainer-v2-media-{accountId}                            │   │
│  │ content/{contentId}/seg-{n}.mp3  — Native speaker audio       │   │
│  │ grammar/{drillId}/q-{n}.mp3      — Grammar drill audio (NEW)  │   │
│  │ dialogs/{dialogId}/turn-{n}.mp3  — Dialog NPC audio (NEW)     │   │
│  └──────────────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ germantrainer-v2-recordings-{accountId}                       │   │
│  │ {userId}/{sessionId}/seg-{n}.webm — User speech recordings    │   │
│  └──────────────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ germantrainer-v2-audio-cache-{accountId}                      │   │
│  │ Polly TTS cache (90-day lifecycle)                            │   │
│  └──────────────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ germantrainer-v2-sync-{accountId}                             │   │
│  │ Dual-write sync events (90-day lifecycle)                     │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 3. Data Entities

### STATIC CONTENT (git-committed, sync-able between accounts)

| Entity | Storage | Key Pattern | Example |
|--------|---------|-------------|---------|
| Content Item | DynamoDB Content + `data/content/*.json` | `CONTENT#{id}` / `META` | Speaking lesson metadata |
| Content Segment | DynamoDB Content + `data/content/*.json` | `CONTENT#{id}` / `SEG#{n}` | One sentence with translation + words |
| Grammar Drill | DynamoDB Drills + `data/grammar/*.json` | `DRILL#{id}` / `META` + `Q#{n}` | Fill-blank, article, conjugation |
| Dialog Script | `data/dialogs/*.json` (+ DynamoDB if needed) | `DIALOG#{id}` / `TURN#{n}` | Multi-turn conversation |
| Curriculum Path | `data/curriculum/*.json` | (frontend-only, no DDB) | Unit→Lesson ordering, CEFR level |
| Audio Files | S3 Media bucket | `content/{id}/seg-{n}.mp3` | Polly-generated, re-generable |

### USER STATE (per-user, cloud-backed, exportable)

| Entity | Storage | Key Pattern | Fields |
|--------|---------|-------------|--------|
| Speaking Score | DynamoDB Scores + localStorage | `USER#{id}` / `SCORE#{contentId}#{ts}` | overallScore, wordScores[], method |
| Score Summary | DynamoDB Scores + localStorage | `USER#{id}` / `SUMMARY#{contentId}` | bestScore, attempts, lastAttempt |
| SRS Card | DynamoDB Scores + localStorage | `USER#{id}` / `SRS#{word}` | interval, ease, nextReview, reps |
| Streak | DynamoDB Scores + localStorage | `USER#{id}` / `STREAK` | current, longest, todayCount, dailyGoal, totalXP, badges[], lastActiveDate |
| Curriculum Progress | DynamoDB Scores + localStorage | `USER#{id}` / `PROGRESS#{unitId}` | lessonsCompleted[], testScore, unlocked |
| Grammar Score | DynamoDB Drills | `USER#{id}` / `DRILL_SCORE#{drillId}#{ts}` | correct, total, wrongItems[] |
| Vocabulary Bank | localStorage (+ Scores table backup) | `USER#{id}` / `VOCAB#{word}` | german, english, ipa, sourceContentId, mastery |

---

## 4. AI/ML Services — What Does What

| Service | Purpose | When Used | Cost Model |
|---------|---------|-----------|------------|
| **SageMaker Serverless** | Phoneme-level pronunciation scoring (Whisper + Montreal Forced Aligner) | UC-1: after user records a segment | Pay per invocation, ~30s cold start |
| **Amazon Bedrock (Claude Haiku)** | Word-match scoring fallback (compare transcription to expected text) | UC-1: when SageMaker unavailable or as comparison | Per-token pricing |
| **Amazon Transcribe** | Speech-to-text (user recordings → text) | UC-1: before scoring, UC-5: dictation verification | Per-second of audio |
| **Amazon Polly** | Text-to-speech (content → native audio) | Content generation, UC-4 grammar audio, UC-7 dialog NPC | Per-character |
| **Browser SpeechRecognition** | Client-side speech-to-text (free, no AWS cost) | UC-1: instant feedback mode (lower accuracy, zero cost) | Free |

### Scoring Pipeline (UC-1):
```
User records audio (.webm)
  → Upload to S3 Recordings bucket
  → Lambda: session-analyze
    → Step 1: Transcribe audio → text (Amazon Transcribe OR browser)
    → Step 2: Score pronunciation (one of 3 methods):
       a) SageMaker: phoneme-level (most accurate, slow, $$$)
       b) Bedrock: word-match (fast, cheap, good-enough)
       c) Browser: SpeechRecognition API (instant, free, least accurate)
    → Step 3: Save score to DynamoDB Scores table
    → Return: { overallScore, wordScores[], method }
```

---

## 5. Sync Mechanism (Account Recycling)

```
┌─────────────────┐     git push/pull      ┌──────────────────┐
│  LOCAL (git)     │◄──────────────────────►│  GITHUB           │
│  data/content/   │                        │  (permanent)      │
│  data/grammar/   │                        └──────────────────┘
│  data/dialogs/   │
│  data/curriculum/ │
└────────┬─────────┘
         │ npm run sync:push
         │ npm run sync:pull
         ▼
┌─────────────────────────────────────────────┐
│  AWS ACCOUNT (burner, weekly cycling)        │
│                                              │
│  DynamoDB: Content, Drills tables            │◄── Static content
│  S3: Media bucket (audio)                    │◄── Re-generated via Polly
│                                              │
│  DynamoDB: Scores table                      │◄── User state (per-user)
│  DynamoDB: Exercises, Translations           │◄── Cache (regenerable)
└─────────────────────────────────────────────┘

Sync commands:
  npm run sync:push        → data/*.json → DynamoDB (content + drills)
  npm run sync:pull        → DynamoDB → data/*.json
  npm run progress:export  → USER* rows → progress-backup.json (gitignored!)
  npm run progress:import  → progress-backup.json → DynamoDB
  node scripts/generate-audio-v2.js  → Regenerate all Polly audio (~$0.50)
```

**What goes in git:** Content, grammar, dialogs, curriculum (static, shareable)
**What does NOT go in git:** User scores, SRS state, streaks, recordings, AWS account IDs
**What is regenerable:** Audio files (Polly), translations cache, exercise cache

---

## 6. Implementation Plan (Multi-Agent Batch)

All new features reuse existing infrastructure (DynamoDB tables + S3 + API Gateway). No new CDK stacks needed.

| Agent | Task | New Files | Modifies |
|-------|------|-----------|----------|
| Agent 1 | **SRS Engine** — SM-2 algorithm hook, due-count calculation, review session UI | `useSpacedRepetition.ts`, `ReviewSession.tsx` | VocabularyPage.tsx, App.tsx |
| Agent 2 | **Grammar Content** — Generate A1 grammar drill JSON files (articles, conjugation, cases, word order) | `data/grammar/*.json` (10-15 files), `scripts/generate-grammar.js` | — |
| Agent 3 | **Grammar UI** — Drill page with 4 exercise types (fill-blank, article, sentence-builder, conjugation) | `GrammarPage.tsx`, `DrillSession.tsx`, `useDrill.ts` | App.tsx, Layout.tsx |
| Agent 4 | **Dictation Mode** — Type-what-you-hear with character diff display | `DictationMode.tsx`, `useCharDiff.ts` | SpeakingPlayer.tsx |
| Agent 5 | **Gamification** — Streak counter, XP, daily goals, badge system | `useStreak.ts`, `useXP.ts`, `StreakBanner.tsx`, `BadgesPage.tsx` | Home/Layout |
| Agent 6 | **Curriculum** — A1 path definition + Journey UI with unit/lesson tree | `data/curriculum/a1.json`, `JourneyPage.tsx`, `useProgress.ts` | App.tsx |
| Agent 7 | **Dialog Content + UI** — 5 beginner conversation scripts + dialog player | `data/dialogs/*.json`, `DialogPlayer.tsx`, `ConversationsPage.tsx` | App.tsx |
| Agent 8 | **Sync CLI** — Fix broken sync, add progress:export/import, grammar sync | `sync-push.ts`, `sync-pull.ts` fixes, new `progress-export.ts` | packages/cli/ |

**Dependencies:** Agent 2 → Agent 3 (grammar UI needs grammar data). All others are independent.

---

## 7. Open Design Questions

1. **SRS scope** — Review only vocabulary words? Or also grammar mistakes (wrong articles, wrong conjugations)?
   - Recommendation: BOTH. Wrong grammar answers → auto-create SRS card.

2. **Offline first** — Should SRS/streak work fully offline?
   - Recommendation: YES. localStorage is primary, DynamoDB is backup sync. App works on airplane.

3. **Scoring for grammar** — Binary (right/wrong) or partial credit?
   - Recommendation: Binary for fill-blank/articles. Partial for sentence-builder (word order permutations).

4. **Dialog scoring** — Score only pronunciation? Or also correctness of response?
   - Recommendation: BOTH. Pronunciation score (existing pipeline) + semantic match (Bedrock: "did they order food?").

5. **Content generation for grammar** — Hand-write or AI-generate?
   - Recommendation: AI-generate structure, hand-verify. Same pattern as speaking content.
