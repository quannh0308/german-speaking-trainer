import migrationData from '../../data/scores-migration.json';

const MIGRATED_KEY = 'scores-migrated';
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
    localStorage.setItem(MOCK_SCORES_KEY, JSON.stringify(migrationData.mockScores));
  }

  const existingStored = localStorage.getItem(STORED_SCORES_KEY);
  if (!existingStored || existingStored === '{"sessions":[]}') {
    localStorage.setItem(STORED_SCORES_KEY, JSON.stringify({ sessions: migrationData.storedSessions }));
  }

  localStorage.setItem(MIGRATED_KEY, 'true');
}
