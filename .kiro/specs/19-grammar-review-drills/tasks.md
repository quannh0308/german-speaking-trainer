# Spec 19: Grammar Review + Practice Drills

## Overview
After completing all phrases in a lesson, the user gets:
1. **Grammar Review** — AI-generated breakdown of key patterns from the lesson's sentences
2. **Practice Drills** — exercises (multiple choice, fill-blank, word order, match pairs) targeting grammar from the lesson

## Data Model

### Terminology (UI-facing)
- **Topic** → category (travel, food, sports...)
- **Lesson** → one content item with multiple phrases
- **Phrase** → one segment (sentence to listen + speak)
- **Grammar Review** → AI analysis shown after all phrases
- **Practice Drills** → exercises after grammar review

### New DynamoDB Table: GermanTrainer-Storage-Drills
- PK: `LESSON#{contentId}` / SK: `GRAMMAR` — cached grammar review JSON
- PK: `LESSON#{contentId}` / SK: `DRILLS` — cached generated exercises JSON
- PK: `DRILL_SCORE#{userId}#{contentId}` / SK: `{timestamp}` — drill attempt scores

### Score Types
- **Speaking Score** — existing Scores table (per-phrase pronunciation)
- **Drill Score** — new, in Drills table (per-exercise attempt results)

## Session Flow
```
Phrase 1 (listen→speak→score) → Phrase 2 → ... → Phrase N
  → Grammar Review (AI analysis of all phrases)
    → Practice Drills (exercises targeting weak spots)
      → Lesson Complete 🎉
```

## Tasks

### Task 1: Infrastructure — New DynamoDB Table
- [ ] Add `DrillsTable` to CDK StorageStack (PAY_PER_REQUEST, pk/sk string keys)
- [ ] Add table name to API Lambda environment variables
- [ ] Update `sync-data-local.py` and `restore-data.py` to include new table
- [ ] Deploy CDK

### Task 2: Backend — Grammar Review Handler
- [ ] Create `grammar-review.ts` Lambda handler
- [ ] POST `/lessons/{contentId}/grammar-review`
- [ ] Check DynamoDB cache first (PK=LESSON#{id}, SK=GRAMMAR)
- [ ] If miss: call Bedrock Claude with structured prompt requesting:
  - Sentence structure analysis (S-V-O, V2 rule, subordinate clauses)
  - Verb conjugation table (ich/du/er/wir/ihr/sie) for verbs in the lesson
  - Noun cases + article changes (der/den/dem)
  - Key grammar rule for this lesson
  - Common beginner mistakes
- [ ] Cache result in DynamoDB
- [ ] Return structured JSON response
- [ ] Add API Gateway route

### Task 3: Backend — Practice Drills Generation Handler
- [ ] Create `drills-generate.ts` Lambda handler
- [ ] POST `/lessons/{contentId}/drills`
- [ ] Check DynamoDB cache first (PK=LESSON#{id}, SK=DRILLS)
- [ ] If miss: call Bedrock Claude to generate 6-8 exercises:
  - 2x Multiple choice (pick correct conjugation/article/word)
  - 2x Fill in blank (type missing word)
  - 2x Word order (arrange words into correct sentence)
  - 1-2x Match pairs (connect subject↔verb form)
- [ ] Each exercise has: type, question, options/blanks, correctAnswer, hint
- [ ] Cache in DynamoDB
- [ ] Return JSON array of exercises

### Task 4: Backend — Drill Score Submission
- [ ] Create `drills-submit.ts` Lambda handler
- [ ] POST `/lessons/{contentId}/drills/submit`
- [ ] Body: `{ answers: [{ exerciseIndex, answer, attempts }] }`
- [ ] Scoring: attempt 1 = 100%, attempt 2 = 66%, attempt 3 = 33%, revealed (3 fails) = 0%
- [ ] Store in Drills table (PK=DRILL_SCORE#{userId}#{contentId}, SK=timestamp)
- [ ] Return total drill score + per-exercise breakdown

### Task 5: Frontend — Lesson Flow Refactor
- [ ] After last phrase score → transition to 'grammar-review' phase (not 'complete')
- [ ] New phases in SpeakingPlayer: 'grammar-review' → 'drills' → 'complete'
- [ ] Update session complete screen to show both speaking + drill scores
- [ ] Rename UI labels: "Segment" → "Phrase", page title shows "Lesson"

### Task 6: Frontend — GrammarReview Component
- [ ] Create `components/player/GrammarReview.tsx`
- [ ] Fetch grammar review from API on mount
- [ ] Display sections:
  - Sentence structure diagram (color-coded Subject/Verb/Object)
  - Verb conjugation table (expandable)
  - Case/article table
  - "Key Rule" highlight card
  - "Watch Out" common mistakes
- [ ] "Continue to Practice" button → transitions to drills phase
- [ ] Loading state while Bedrock generates (first time ~3s)

### Task 7: Frontend — PracticeDrills Component
- [ ] Create `components/player/PracticeDrills.tsx`
- [ ] Fetch exercises from API on mount
- [ ] Render exercise types:
  - MultipleChoice: 4 buttons, highlight correct/wrong on tap
  - FillBlank: text input with hint button
  - WordOrder: tappable word chips to arrange
  - MatchPairs: two columns, tap to connect
- [ ] Track attempts per exercise (max 3)
- [ ] After 3 wrong → reveal correct answer, score = 0, show explanation
- [ ] Scoring display: 100%/66%/33%/0% based on attempt number
- [ ] "Finish Lesson" button after all exercises → complete phase
- [ ] Submit scores to backend

### Task 8: Integration + Dark Mode + Deploy
- [ ] Ensure all new components support dark mode
- [ ] Wire up complete lesson screen with combined scores (Speaking + Drills)
- [ ] Update progress on browse page to reflect drill completion
- [ ] Build + deploy frontend to CloudFront
- [ ] Deploy backend (CDK)
- [ ] Sync data locally
- [ ] Commit + tell user to push
