# Score Persistence & Progress Display

> Show user's progress on content cards and resume sessions.

---

## Task 1: Backend - Get user progress per content item
- [ ] 1.1 Add GET /scores endpoint: query all sessions for current user, aggregate best score per content item
- [ ] 1.2 Response: `{ items: [{ contentId, totalScore, maxScore, segmentsCompleted, totalSegments }] }`
- [ ] 1.3 Git commit

## Task 2: Frontend - Show progress on content cards
- [ ] 2.1 On ContentBrowser load, fetch /scores to get user's progress
- [ ] 2.2 Pass progress data to ContentCard component
- [ ] 2.3 Display: "45/120 pts" if practiced, "New" badge if not
- [ ] 2.4 Show segments completed: "3/5 segments"
- [ ] 2.5 Git commit

## Task 3: Frontend - Resume session in player
- [ ] 3.1 On player load, fetch user's best scores for this content
- [ ] 3.2 Pre-populate segmentScores array with saved scores
- [ ] 3.3 Show completed segments as green checkmarks
- [ ] 3.4 Allow re-doing completed segments (keeps best score)
- [ ] 3.5 Git commit
