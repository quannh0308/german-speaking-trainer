const SCORES_KEY = 'german-trainer-scores';

export interface StoredSession {
  sessionId: string;
  contentId: string;
  totalScore: number;
  maxScore: number;
  completedAt: string;
}

interface StoredData {
  sessions: StoredSession[];
}

function load(): StoredData {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    return raw ? (JSON.parse(raw) as StoredData) : { sessions: [] };
  } catch {
    return { sessions: [] };
  }
}

function save(data: StoredData): void {
  localStorage.setItem(SCORES_KEY, JSON.stringify(data));
}

/** Save a completed session score */
export function saveSessionScore(session: StoredSession): void {
  const data = load();
  data.sessions.push(session);
  save(data);
}

/** Get all stored session scores */
export function getScoreHistory(): StoredSession[] {
  return load().sessions;
}

/** Calculate cumulative score summary */
export function getCumulativeScore(): { totalScore: number; totalMaxScore: number; contentItemsCompleted: number } {
  const sessions = load().sessions;
  const contentIds = new Set(sessions.map((s) => s.contentId));
  return {
    totalScore: sessions.reduce((sum, s) => sum + s.totalScore, 0),
    totalMaxScore: sessions.reduce((sum, s) => sum + s.maxScore, 0),
    contentItemsCompleted: contentIds.size,
  };
}

/** Calculate weekly score (sessions completed this ISO week) */
export function getWeeklyScore(): { weeklyScore: number; sessionsCompleted: number } {
  const sessions = load().sessions;
  const now = new Date();
  const weekStart = getWeekStart(now);

  const thisWeek = sessions.filter((s) => new Date(s.completedAt) >= weekStart);
  return {
    weeklyScore: thisWeek.reduce((sum, s) => sum + s.totalScore, 0),
    sessionsCompleted: thisWeek.length,
  };
}

/** Clear all stored scores */
export function clearScores(): void {
  localStorage.removeItem(SCORES_KEY);
}

function getWeekStart(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}
