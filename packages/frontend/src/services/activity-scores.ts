import { api } from './api';

export type ActivityType = 'speaking' | 'vocabulary' | 'grammar' | 'conversation' | 'exam' | 'writing';

export interface ActivityScore {
  type: ActivityType;
  score: number;
  maxScore: number;
  details?: Record<string, unknown>;
  completedAt: string;
}

export interface ActivitySummary {
  type: ActivityType;
  totalSessions: number;
  averageScore: number;
  bestScore: number;
  lastActivityAt: string;
}

const STORAGE_KEY = 'activity_scores';

function getStoredScores(): ActivityScore[] {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
  catch { return []; }
}

/**
 * Save an activity score. Dual-writes: localStorage (instant) + DynamoDB via POST /scores/activity.
 * Normalizes score to 0-100 percentage before saving.
 */
export function saveActivityScore(
  type: ActivityType,
  score: number,
  maxScore: number,
  details?: Record<string, unknown>
): void {
  const pct = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  const entry: ActivityScore = { type, score: pct, maxScore: 100, details, completedAt: new Date().toISOString() };

  // localStorage write (instant)
  const scores = getStoredScores();
  scores.push(entry);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(scores.slice(-200))); // keep last 200

  // DynamoDB write (fire-and-forget)
  api.post('/scores/activity', { type, score: pct, maxScore: 100, details }).catch(() => {});
}

/**
 * Get summaries for all activity types. Tries API first, falls back to localStorage.
 */
export async function getActivitySummaries(): Promise<Record<string, ActivitySummary>> {
  try {
    const data = await api.get<{ summaries: Array<ActivitySummary & { pk: string; sk: string }> }>('/scores/activity?type=all');
    const result: Record<string, ActivitySummary> = {};
    for (const s of data.summaries || []) {
      result[s.type] = { type: s.type, totalSessions: s.totalSessions, averageScore: s.averageScore, bestScore: s.bestScore, lastActivityAt: s.lastActivityAt };
    }
    return result;
  } catch {
    return computeLocalSummaries();
  }
}

/**
 * Get recent history for a specific activity type.
 */
export async function getActivityHistory(type: ActivityType, limit = 20): Promise<ActivityScore[]> {
  try {
    const data = await api.get<{ recent: ActivityScore[] }>(`/scores/activity?type=${type}&limit=${limit}`);
    return data.recent || [];
  } catch {
    return getStoredScores().filter(s => s.type === type).reverse().slice(0, limit);
  }
}

function computeLocalSummaries(): Record<string, ActivitySummary> {
  const scores = getStoredScores();
  const result: Record<string, ActivitySummary> = {};
  const types: ActivityType[] = ['speaking', 'vocabulary', 'grammar', 'conversation', 'exam', 'writing'];
  for (const t of types) {
    const ts = scores.filter(s => s.type === t);
    if (ts.length > 0) {
      result[t] = {
        type: t,
        totalSessions: ts.length,
        averageScore: Math.round(ts.reduce((a, s) => a + s.score, 0) / ts.length),
        bestScore: Math.max(...ts.map(s => s.score)),
        lastActivityAt: ts[ts.length - 1].completedAt,
      };
    }
  }
  return result;
}
