import { api } from './api';

// --- Interfaces ---

export interface CumulativeScore {
  totalScore: number;
  totalMaxScore: number;
  contentItemsCompleted: number;
}

export interface WeeklyScore {
  yearWeek: string;
  weeklyScore: number;
  sessionsCompleted: number;
}

export interface RecentScore {
  contentId: string;
  sessionId: string;
  totalScore: number;
  maxScore: number;
  completedAt: string;
}

export interface ScoresSummary {
  cumulative: CumulativeScore;
  weekly: WeeklyScore;
  recentScores: RecentScore[];
}

export interface SegmentScore {
  segmentIndex: number;
  score: number;
  maxScore: number;
}

export interface ContentSession {
  sessionId: string;
  totalScore: number;
  maxScore: number;
  segmentScores: SegmentScore[];
  completedAt: string;
}

export interface ContentScores {
  contentId: string;
  sessions: ContentSession[];
}

// --- API Methods ---

/**
 * Get cumulative, weekly, and per-item score summary.
 */
export async function getScoresSummary(): Promise<ScoresSummary> {
  return api.get<ScoresSummary>('/scores/summary');
}

/**
 * Get detailed scores for a specific content item, including all sessions.
 */
export async function getContentScores(contentId: string): Promise<ContentScores> {
  return api.get<ContentScores>(`/scores/content/${encodeURIComponent(contentId)}`);
}
