import type { ContentScores, ScoresSummary, WeeklyScoresResponse } from '@german-trainer/shared';
import { api } from './api';

// --- API Methods ---

/**
 * Get cumulative, weekly, and per-item score summary.
 */
export async function getScoresSummary(): Promise<ScoresSummary> {
  return api.get<ScoresSummary>('/scores');
}

/**
 * Get detailed scores for a specific content item, including all sessions.
 */
export async function getContentScores(contentId: string): Promise<ContentScores> {
  return api.get<ContentScores>(`/scores?contentId=${encodeURIComponent(contentId)}`);
}

/**
 * Get weekly score history for chart display.
 */
export async function getWeeklyScores(): Promise<WeeklyScoresResponse> {
  return api.get<WeeklyScoresResponse>('/scores?type=weekly');
}
