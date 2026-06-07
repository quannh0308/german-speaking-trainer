# GermanLearningApp — Product Roadmap

_Last updated: 2026-06-07_

## User Profile

- Starting from **ZERO German**
- Self-learner (no classes, no teacher)
- Motivated by **gamification** (scores, streaks, visible progress)
- Priority: **speaking first** → pronunciation → vocabulary accumulation → grammar naturally
- Platform: iOS Chrome (WebKit), personal AWS burner accounts (weekly cycling)

---

## Architecture Constraint: Portable Data

All content and user progress must be **git-committable and sync-able** between AWS accounts.

```
data/
├── content/          # 202 content items (JSON + audio refs)
├── grammar/          # Grammar lessons & drills (NEW)
├── dialogs/          # Conversation scenarios (NEW)
├── curriculum/       # A1→B2 progression map (NEW)
└── sync.json         # Manifest for bidirectional sync
```

**Sync mechanism:**
- `npm run sync:push` → local JSON → DynamoDB (current account)
- `npm run sync:pull` → DynamoDB → local JSON
- Audio in S3 bucket (re-generated via Polly on new accounts, costs pennies)
- User progress: localStorage (device) + DynamoDB (cloud backup)
- On account recycle: `ada credentials update` → `npm run sync:push` → done

**Data model principle:** Content is static (git). Progress is per-user (DynamoDB + localStorage). Audio is derived (regeneratable from text via Polly).

---

## Current Flows

### Flow 1: Speaking Practice (CORE — exists today)
```
Home → Browse Content (202 items, sorted unspoken-first)
  → Pick item → SpeakingPlayer
    → See German text + English translation
    → Listen to native audio (Polly: Daniel/Vicki/Hannah)
    → Record yourself speaking → get pronunciation score
    → Word-by-word translation on tap (with IPA)
    → Complete all segments → see total score
    → Words automatically added to vocabulary bank
```

### Flow 2: Vocabulary Review (exists, untested)
```
Home → Vocabulary tab
  → See all accumulated words from spoken content
  → Filter: All | New | Learning | Mastered
  → Flashcard mode: German → tap → English + IPA
  → Self-rate: Again | Hard | Good | Easy
```

---

## Proposed New Flows

### Flow 3: Spaced Repetition (SRS) — P0

**What it does:** Transforms passive word collection into long-term memory using SM-2 algorithm.

**Frontend experience:**
```
Home → "Review Due" badge (e.g., "23 words due")
  → Daily Review session
    → Card shows German word
    → User thinks/speaks the answer
    → Tap to reveal English + IPA + example sentence
    → Rate: Again (1min) | Hard (10min) | Good (1day) | Easy (4days)
    → Progress bar: "15/23 reviewed"
  → Session complete → streak counter increments
```

**Data model:**
```json
// data/srs/ not needed — SRS state is USER data (not content)
// Stored in: localStorage + DynamoDB user table
{
  "pk": "USER#papa",
  "sk": "SRS#word_Frühstück",
  "word": "Frühstück",
  "english": "Breakfast",
  "interval": 4,        // days until next review
  "ease": 2.5,          // SM-2 ease factor
  "nextReview": "2026-06-11T00:00:00Z",
  "repetitions": 3,
  "lastReview": "2026-06-07T10:00:00Z"
}
```

**Why P0:** Without SRS, vocabulary review is random — you review words you already know and forget the hard ones. SRS is the single mechanic that makes vocabulary stick.

---

### Flow 4: Grammar Drills — P0

**What it does:** Bite-sized grammar exercises integrated into the speaking-first approach.

**Frontend experience:**
```
Home → Grammar tab (or inline after speaking sessions)
  → Topics: Articles (der/die/das) | Verb Conjugation | Cases | Word Order
  → Pick topic → Drill mode:

    Type A — Fill the blank (spoken):
      "Ich ___ Frühstück." [esse/isst/essen]
      → User taps or speaks answer
      → Correct! "esse" = I eat (1st person singular)

    Type B — Article drill:
      "___ Hund" [der/die/das]
      → "der Hund" (masculine → animals default to intuition patterns)

    Type C — Sentence builder:
      Words: [heute / ich / gehe / ins Kino]
      → Drag to order: "Heute gehe ich ins Kino"
      → Rule shown: V2 — verb always 2nd position

    Type D — Conjugation table:
      "gehen" (to go) — fill the grid:
      ich ___  | du ___  | er/sie ___
      wir ___ | ihr ___ | sie ___
```

**Data model:**
```json
// data/grammar/verbs-present-a1.json
{
  "id": "grammar-verbs-present-a1",
  "level": "A1",
  "topic": "verb-conjugation",
  "title": "Present Tense — Regular Verbs",
  "englishTitle": "Present Tense — Regular Verbs",
  "drills": [
    {
      "type": "fill-blank",
      "prompt": "Ich ___ Wasser.",
      "options": ["trinke", "trinkst", "trinkt"],
      "answer": "trinke",
      "explanation": "trinken → ich trinke (1st person, drop -en, add -e)",
      "audio": "content/grammar-verbs-present-a1/drill-0.mp3"
    }
  ]
}
```

---

### Flow 5: Dictation Mode — P1

**What it does:** Listen → type what you heard. Trains spelling + listening simultaneously.

**Frontend experience:**
```
Home → Dictation (or within SpeakingPlayer as alternate mode)
  → Audio plays a segment (normal speed)
  → Text input appears (blank)
  → User types what they heard in German
  → Submit → diff highlighted:
    ✅ "Im Dezember öffnen"
    ❌ "Weihnachtsmärkte" (you wrote "Weinachtsmarkte" — missing ä, h)
  → Option: replay slower / replay normal
  → Score based on character accuracy
```

**Data model:** No new content needed — reuses existing segments. Just a new `exerciseType: 'dictation'` in the scores table.

---

### Flow 6: Guided Progression (A1→B2) — P1

**What it does:** Instead of flat content browsing, show a learning PATH with gates.

**Frontend experience:**
```
Home → "My Journey" tab
  → Visual path (vertical scroll, like Duolingo tree):

    🟢 Unit 1: Greetings (A1) — COMPLETED ✅
      └─ Lesson 1: Hallo & Tschüss (speaking)
      └─ Lesson 2: Sich vorstellen (speaking)
      └─ Lesson 3: Grammar — sein/haben
      └─ 🏆 Unit Test

    🟡 Unit 2: At the Café (A1) — IN PROGRESS
      └─ Lesson 1: Im Café bestellen (speaking) ✅
      └─ Lesson 2: Zahlen 1-20 (vocabulary)
      └─ Lesson 3: Grammar — Articles der/die/das
      └─ 🔒 Unit Test (complete lessons first)

    ⚪ Unit 3: Daily Routine (A1) — LOCKED
      ...
```

**Data model:**
```json
// data/curriculum/a1-path.json
{
  "level": "A1",
  "units": [
    {
      "id": "unit-greetings",
      "title": "Greetings",
      "englishTitle": "Greetings",
      "lessons": [
        { "type": "speaking", "contentId": "easy-greetings-abc123" },
        { "type": "speaking", "contentId": "easy-introduce-def456" },
        { "type": "grammar", "grammarId": "grammar-sein-haben-a1" },
        { "type": "test", "requiredScore": 70 }
      ]
    }
  ]
}
```

---

### Flow 7: Conversation / Dialog Practice — P2

**What it does:** Role-play scenarios where user responds to prompts (not just repeating).

**Frontend experience:**
```
Home → Conversations tab
  → Scenario: "At the Bakery"
    → NPC (audio): "Guten Morgen! Was darf es sein?"
    → Prompt: "Order a bread roll and a coffee"
    → Suggested response: "Ein Brötchen und einen Kaffee, bitte."
    → User speaks → pronunciation scored
    → NPC responds: "Kommt sofort! Das macht drei Euro fünfzig."
    → Prompt: "Say thank you and goodbye"
    → ...
```

**Data model:**
```json
// data/dialogs/bakery-a1.json
{
  "id": "dialog-bakery-a1",
  "level": "A1",
  "scenario": "At the Bakery",
  "characters": ["shopkeeper"],
  "turns": [
    { "speaker": "npc", "german": "Guten Morgen! Was darf es sein?", "english": "Good morning! What can I get you?" },
    { "speaker": "user", "prompt": "Order a bread roll and coffee", "expected": "Ein Brötchen und einen Kaffee, bitte.", "alternatives": ["Ich hätte gerne ein Brötchen und einen Kaffee."] },
    { "speaker": "npc", "german": "Kommt sofort! Das macht drei Euro fünfzig.", "english": "Coming right up! That's three fifty." },
    { "speaker": "user", "prompt": "Say thank you and goodbye", "expected": "Danke schön! Auf Wiedersehen!", "alternatives": ["Vielen Dank! Tschüss!"] }
  ]
}
```

---

### Flow 8: Daily Streak & Gamification — P2

**Frontend experience:**
```
Home screen (always visible):
  🔥 7-day streak | 🎯 Daily goal: 2/5 activities | ⭐ 1,240 XP

Daily goal = complete 5 activities (any mix of):
  - Speak 1 content item
  - Review 10 SRS words
  - Complete 1 grammar drill
  - Do 1 dictation
  - Practice 1 dialog

Rewards:
  - 7-day streak → unlock "Casual" badge
  - 30-day streak → unlock "Dedicated" badge
  - 100 words mastered → unlock "Wortschatz" badge
  - All A1 units complete → unlock "A1 Certified" badge
```

**Data model:**
```json
// User progress (DynamoDB + localStorage)
{
  "pk": "USER#papa",
  "sk": "STREAK",
  "currentStreak": 7,
  "longestStreak": 14,
  "todayActivities": 3,
  "dailyGoal": 5,
  "totalXP": 1240,
  "badges": ["casual-7day", "first-100-words"],
  "lastActiveDate": "2026-06-07"
}
```

---

## Data Architecture Summary

```
STATIC (git-committed, sync-able):
├── data/content/*.json      — 202 speaking items (German text + translations + word timings)
├── data/grammar/*.json      — Grammar drills by level (NEW)
├── data/dialogs/*.json      — Conversation scenarios (NEW)
├── data/curriculum/*.json   — Learning path definitions (NEW)
└── scripts/sync-*.js        — Push/pull between local ↔ DynamoDB

DERIVED (regeneratable, NOT in git):
├── S3: content/{id}/seg-{n}.mp3  — Polly audio (re-generate on new account)
└── S3: grammar/{id}/drill-{n}.mp3 — Grammar drill audio

USER STATE (per-device + cloud backup):
├── localStorage             — Immediate (offline-first)
├── DynamoDB: USER#{id}/SCORE#*    — Speaking scores
├── DynamoDB: USER#{id}/SRS#*      — Spaced repetition state (NEW)
├── DynamoDB: USER#{id}/STREAK     — Gamification state (NEW)
├── DynamoDB: USER#{id}/PROGRESS#* — Curriculum progress (NEW)
└── DynamoDB: USER#{id}/VOCAB#*    — Vocabulary bank
```

**Sync flow on account recycle:**
```bash
# Before old account expires:
npm run sync:pull          # DynamoDB → data/ JSONs (content only, not user state)
git add -A && git commit && git push

# After new burner account provisioned:
ada credentials update --account NEW --role IibsAdminAccess-DO-NOT-DELETE --once
cdk deploy                 # Creates tables + buckets
npm run sync:push          # data/ JSONs → DynamoDB
node scripts/generate-audio-v2.js  # Regenerate all Polly audio (~$0.50)
```

User progress syncs via **export/import JSON** (manual, since user data shouldn't be in git):
```bash
npm run progress:export    # DynamoDB user rows → progress-backup.json (gitignored)
npm run progress:import    # progress-backup.json → new DynamoDB
```

---

## Implementation Order

| Phase | Flows | Effort | Impact |
|-------|-------|--------|--------|
| **Phase 1** | SRS (#3) + Streak (#8) | 2-3 days | Makes existing vocab 10x stickier |
| **Phase 2** | Grammar drills (#4) + Dictation (#5) | 3-4 days | Fills the "can't form sentences" gap |
| **Phase 3** | Guided progression (#6) | 2 days | Tags existing content by CEFR, adds path UI |
| **Phase 4** | Dialogs (#7) | 3-4 days | Interactive conversation (highest engagement) |

---

## Open Questions

1. **Content generation for grammar/dialogs** — hand-write? AI-generate like speaking content?
2. **CEFR tagging** — manually tag existing 202 items? Or auto-assign by word frequency?
3. **Offline mode** — should the app work fully offline (ServiceWorker + cached audio)?
4. **Multi-user** — currently 4 users (papa/mama/nami/sumo). Need user switching or separate profiles?
