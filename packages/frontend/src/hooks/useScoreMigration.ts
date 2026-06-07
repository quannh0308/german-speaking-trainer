import migrationData from '../../data/scores-migration.json';

const MIGRATED_KEY = 'scores-migrated-v2';
const MOCK_SCORES_KEY = 'mock-scores';
const STORED_SCORES_KEY = 'german-trainer-scores';

/**
 * One-time migration: populates localStorage with historical scores
 * exported from DynamoDB when the app switched to local mode.
 */
export function migrateScores(): void {
  if (localStorage.getItem(MIGRATED_KEY)) return;

  // Only migrate if no existing local scores
  const existing = localStorage.getItem(MOCK_SCORES_KEY);
  if (!existing || existing === '{}') {
    const rounded = JSON.parse(JSON.stringify(migrationData.mockScores)); if (rounded.cumulative) rounded.cumulative.totalScore = Math.round(rounded.cumulative.totalScore); if (rounded.recentScores) rounded.recentScores = rounded.recentScores.map((s: any) => ({...s, totalScore: Math.round(s.totalScore)})); localStorage.setItem(MOCK_SCORES_KEY, JSON.stringify(rounded));
  }

  const existingStored = localStorage.getItem(STORED_SCORES_KEY);
  if (!existingStored || existingStored === '{"sessions":[]}') {
    localStorage.setItem(STORED_SCORES_KEY, JSON.stringify({ sessions: migrationData.storedSessions }));
  }

  localStorage.setItem(MIGRATED_KEY, 'true');
}
