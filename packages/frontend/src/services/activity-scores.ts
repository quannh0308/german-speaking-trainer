import { api } from './api';

export type ActivityType = 'speaking' | 'vocabulary' | 'grammar' | 'conversation' | 'exam' | 'writing';

export interface ActivityScore {
  type: ActivityType;
  score: number;
  maxScore: number;
  details?: Record<string, unknown>;
  completedAt: string;
}

const STORAGE_KEY = 'activity_scores';

function getStoredScores(): ActivityScore[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch { return []; }
}

export async function saveActivityScore(
  type: ActivityType,
  score: number,
  maxScore: number,
  details?: Record<string, unknown>
): Promise<void> {
  const entry: ActivityScore = {
    type,
    score,
    maxScore,
    details,
    completedAt: new Date().toISOString(),
  };

  // Save to localStorage
  const scores = getStoredScores();
  scores.push(entry);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));

  // Persist to DynamoDB via API (fire-and-forget)
  try {
    await api.put('/userstate/activity_scores', { scores });
  } catch { /* non-critical */ }
}

export function getActivityScores(type?: ActivityType): ActivityScore[] {
  const all = getStoredScores();
  return type ? all.filter(s => s.type === type) : all;
}

export interface ActivitySummary {
  type: ActivityType;
  totalAttempts: number;
  averageScore: number;
  bestScore: number;
  lastAttempt: string;
}

export async function getActivitySummaries(): Promise<Record<string, ActivitySummary>> {
  const scores = getStoredScores();
  const result: Record<string, ActivitySummary> = {};
  const types = [...new Set(scores.map(s => s.type))];
  for (const type of types) {
    const typeScores = scores.filter(s => s.type === type);
    result[type] = {
      type,
      totalAttempts: typeScores.length,
      averageScore: typeScores.reduce((a, s) => a + s.score, 0) / typeScores.length,
      bestScore: Math.max(...typeScores.map(s => s.score)),
      lastAttempt: typeScores[typeScores.length - 1]?.completedAt || '',
    };
  }
  return result;
}

export async function getActivityHistory(type: ActivityType, limit?: number): Promise<ActivityScore[]> {
  const scores = getStoredScores().filter(s => s.type === type);
  scores.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  return limit ? scores.slice(0, limit) : scores;
}
