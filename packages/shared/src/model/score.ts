export const ACTIVITY_TYPES = ['speaking', 'vocabulary', 'grammar', 'conversation', 'exam', 'writing'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export interface SegmentScore {
  segmentIndex: number;
  score: number;
  maxScore: number;
  feedback?: string;
}

export interface SessionScore {
  segmentScores: SegmentScore[];
  totalScore: number;
  maxScore: number;
  completedAt: string;
}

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
  title?: string;
}

export interface ContentProgress {
  totalScore: number;
  maxScore: number;
  segmentsCompleted: number;
}

export interface ScoresSummary {
  cumulative: CumulativeScore;
  weekly: WeeklyScore;
  recentScores: RecentScore[];
  progress?: Record<string, ContentProgress>;
}

export interface ContentSession extends SessionScore {
  sessionId: string;
}

export interface ContentScores {
  contentId: string;
  sessions: ContentSession[];
}

export interface WeeklyScoresResponse {
  weeks: WeeklyScore[];
}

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
