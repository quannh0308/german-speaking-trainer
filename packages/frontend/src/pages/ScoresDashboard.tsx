import { useEffect, useState } from 'react';
import {
  getScoresSummary,
  getWeeklyScores,
} from '../services/api-provider';
import type {
  ScoresSummary,
  WeeklyScoreEntry,
} from '../services/api-provider';
import { getActivitySummaries, getActivityHistory } from '../services/activity-scores';
import type { ActivitySummary, ActivityScore, ActivityType } from '../services/activity-scores';
import CumulativeScore from '../components/scores/CumulativeScore';
import WeeklyChart from '../components/scores/WeeklyChart';
import ContentScoreList from '../components/scores/ContentScoreList';

const ACTIVITY_META: Record<string, { icon: string; label: string }> = {
  speaking: { icon: '🗣️', label: 'Speaking' },
  vocabulary: { icon: '📚', label: 'Vocabulary' },
  grammar: { icon: '📝', label: 'Grammar' },
  conversation: { icon: '💬', label: 'Conversations' },
  exam: { icon: '🎓', label: 'Exams' },
  writing: { icon: '✍️', label: 'Writing' },
};

const WEIGHTS: Record<string, number> = {
  speaking: 0.3,
  vocabulary: 0.2,
  grammar: 0.2,
  conversation: 0.15,
  exam: 0.1,
  writing: 0.05,
};

function relativeTime(iso: string): string {
  if (!iso) return 'Never';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return `${Math.floor(days / 7)}w ago`;
}

function scoreColor(score: number): string {
  if (score > 80) return 'text-green-600 dark:text-green-400';
  if (score > 50) return 'text-yellow-600 dark:text-yellow-400';
  return 'text-red-600 dark:text-red-400';
}

// Labels for the silent Conversation Practice modes (details.mode on each score).
const CONVERSATION_MODE_META: Record<string, { icon: string; label: string }> = {
  pick: { icon: '✅', label: 'Pick the Reply' },
  build: { icon: '🧩', label: 'Build the Sentence' },
  simulate: { icon: '🎭', label: 'Conversation Sim' },
  freechat: { icon: '🗣️', label: 'Free Chat' },
  speak: { icon: '🎤', label: 'Spoken' },
};

/** Aggregate conversation history into a per-mode breakdown (count + average). */
function conversationModeBreakdown(history: ActivityScore[]): Array<{ mode: string; count: number; avg: number }> {
  const byMode: Record<string, { sum: number; count: number }> = {};
  for (const h of history) {
    const mode = (h.details?.mode as string) || 'speak';
    const pct = h.maxScore > 0 ? Math.round((h.score / h.maxScore) * 100) : 0;
    if (!byMode[mode]) byMode[mode] = { sum: 0, count: 0 };
    byMode[mode].sum += pct;
    byMode[mode].count += 1;
  }
  return Object.entries(byMode)
    .map(([mode, { sum, count }]) => ({ mode, count, avg: Math.round(sum / count) }))
    .sort((a, b) => b.count - a.count);
}

function ScoresDashboard() {
  const [summary, setSummary] = useState<ScoresSummary | null>(null);
  const [weeklyData, setWeeklyData] = useState<WeeklyScoreEntry[]>([]);
  const [activityData, setActivityData] = useState<Record<string, ActivitySummary>>({});
  const [loading, setLoading] = useState(true);
  const [expandedType, setExpandedType] = useState<string | null>(null);
  const [historyData, setHistoryData] = useState<ActivityScore[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [speakingOpen, setSpeakingOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function fetchAll() {
      setLoading(true);
      try {
        const [summaryResult, weeklyResult, activities] = await Promise.allSettled([
          getScoresSummary(),
          getWeeklyScores(),
          getActivitySummaries(),
        ]);

        if (cancelled) return;

        if (summaryResult.status === 'fulfilled') {
          setSummary(summaryResult.value);
        } else {
          const stored = localStorage.getItem('mock-scores');
          if (stored) {
            const localSummary = JSON.parse(stored) as ScoresSummary;
            localSummary.cumulative.totalScore = Math.round(localSummary.cumulative.totalScore);
            localSummary.cumulative.totalMaxScore = Math.round(localSummary.cumulative.totalMaxScore);
            setSummary(localSummary);
          }
        }

        if (weeklyResult.status === 'fulfilled') {
          setWeeklyData(weeklyResult.value.weeks);
        }

        if (activities.status === 'fulfilled') {
          setActivityData(activities.value);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchAll();
    return () => { cancelled = true; };
  }, []);

  async function toggleHistory(type: string) {
    if (expandedType === type) {
      setExpandedType(null);
      return;
    }
    setExpandedType(type);
    setHistoryLoading(true);
    try {
      const history = await getActivityHistory(type as ActivityType, 10);
      setHistoryData(history);
    } catch {
      setHistoryData([]);
    } finally {
      setHistoryLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
        <span className="ml-3 text-gray-600 dark:text-gray-300">Loading scores...</span>
      </div>
    );
  }

  // Compute overall weighted score
  const speakingAvg = summary && summary.cumulative.totalMaxScore > 0
    ? Math.round((summary.cumulative.totalScore / summary.cumulative.totalMaxScore) * 100)
    : 0;

  const categoryScores: Record<string, number> = { speaking: speakingAvg };
  for (const [type, s] of Object.entries(activityData)) {
    categoryScores[type] = s.averageScore;
  }

  let weightedSum = 0;
  let weightTotal = 0;
  for (const [type, weight] of Object.entries(WEIGHTS)) {
    const score = categoryScores[type];
    if (score !== undefined && score > 0) {
      weightedSum += score * weight;
      weightTotal += weight;
    }
  }
  const overallScore = weightTotal > 0 ? Math.round(weightedSum / weightTotal) : 0;

  // SVG ring for overall
  const radius = 54;
  const strokeWidth = 10;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (overallScore / 100) * circumference;

  // Build card data for all 6 types
  const cardTypes = ['speaking', 'vocabulary', 'grammar', 'conversation', 'exam', 'writing'];

  return (
    <div>
      <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Scores Dashboard</h2>
      <p className="mt-2 text-gray-600 dark:text-gray-400">
        Track your progress across all learning activities.
      </p>

      {/* Overall Score */}
      <div className="mt-8 rounded-lg bg-white dark:bg-gray-800 p-6 shadow">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Overall Score</h3>
        <div className="mt-4 flex items-center gap-6">
          <div className="relative flex-shrink-0">
            <svg width="128" height="128" viewBox="0 0 128 128" className="transform -rotate-90" aria-hidden="true">
              <circle cx="64" cy="64" r={radius} fill="none" stroke="currentColor" strokeWidth={strokeWidth} className="text-gray-200 dark:text-gray-700" />
              <circle cx="64" cy="64" r={radius} fill="none" stroke="#4f46e5" strokeWidth={strokeWidth} strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={strokeDashoffset} className="transition-all duration-500" />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">{overallScore}%</span>
            </div>
          </div>
          <div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Weighted average across all activities</p>
            <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">
              Speaking 30% · Vocabulary 20% · Grammar 20% · Conversations 15% · Exams 10% · Writing 5%
            </p>
          </div>
        </div>
      </div>

      {/* Category Cards Grid */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        {cardTypes.map(type => {
          const meta = ACTIVITY_META[type];
          const actSummary = type === 'speaking'
            ? { type: 'speaking' as const, totalSessions: summary?.cumulative.contentItemsCompleted ?? 0, averageScore: speakingAvg, bestScore: speakingAvg, lastActivityAt: '' }
            : activityData[type];
          const hasData = actSummary && actSummary.totalSessions > 0;
          const avg = hasData ? actSummary.averageScore : 0;
          const isExpanded = expandedType === type;

          return (
            <div key={type} className="rounded-lg bg-white dark:bg-gray-800 shadow overflow-hidden">
              <button
                onClick={() => type !== 'speaking' && toggleHistory(type)}
                className="w-full p-4 text-left hover:bg-gray-50 dark:hover:bg-gray-750 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{meta.icon}</span>
                    <div>
                      <p className="font-semibold text-gray-900 dark:text-gray-100">{meta.label}</p>
                      {hasData ? (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {actSummary.totalSessions} sessions · Best: {actSummary.bestScore}%
                          {actSummary.lastActivityAt && ` · ${relativeTime(actSummary.lastActivityAt)}`}
                        </p>
                      ) : (
                        <p className="text-xs text-gray-400 dark:text-gray-500">-- No data yet</p>
                      )}
                    </div>
                  </div>
                  <span className={`text-2xl font-bold ${hasData ? scoreColor(avg) : 'text-gray-300 dark:text-gray-600'}`}>
                    {hasData ? `${avg}%` : '--'}
                  </span>
                </div>
              </button>

              {/* Expanded history */}
              {isExpanded && type !== 'speaking' && (
                <div className="border-t border-gray-100 dark:border-gray-700 px-4 py-3 bg-gray-50 dark:bg-gray-850">
                  {historyLoading ? (
                    <p className="text-sm text-gray-500">Loading history...</p>
                  ) : historyData.length === 0 ? (
                    <p className="text-sm text-gray-400">No recent activity</p>
                  ) : (
                    <div className="space-y-3">
                      {/* Per-mode breakdown for conversations (Pick / Build / Sim / Free Chat) */}
                      {type === 'conversation' && (
                        <div className="space-y-1.5">
                          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">By mode</p>
                          {conversationModeBreakdown(historyData).map(({ mode, count, avg }) => {
                            const m = CONVERSATION_MODE_META[mode] ?? { icon: '💬', label: mode };
                            return (
                              <div key={mode} className="flex items-center justify-between text-sm">
                                <span className="text-gray-600 dark:text-gray-300">
                                  {m.icon} {m.label}
                                  <span className="text-gray-400 dark:text-gray-500"> · {count}×</span>
                                </span>
                                <span className={scoreColor(avg)}>{avg}%</span>
                              </div>
                            );
                          })}
                          <div className="border-t border-gray-200 dark:border-gray-700 my-1" />
                        </div>
                      )}
                      <div className="space-y-1">
                        {historyData.map((h, i) => (
                          <div key={i} className="flex justify-between text-sm">
                            <span className="text-gray-600 dark:text-gray-300">
                              {new Date(h.completedAt).toLocaleDateString()}
                              {type === 'conversation' && Boolean(h.details?.mode) && (
                                <span className="text-gray-400 dark:text-gray-500">
                                  {' '}· {CONVERSATION_MODE_META[String(h.details?.mode)]?.icon ?? ''}
                                </span>
                              )}
                            </span>
                            <span className={scoreColor(Math.round((h.score / h.maxScore) * 100))}>
                              {Math.round((h.score / h.maxScore) * 100)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Speaking Details (collapsible) */}
      <div className="mt-6">
        <button
          onClick={() => setSpeakingOpen(!speakingOpen)}
          className="flex items-center gap-2 text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-800"
        >
          <span className={`transition-transform ${speakingOpen ? 'rotate-90' : ''}`}>▶</span>
          Speaking Details
        </button>

        {speakingOpen && summary && (
          <div className="mt-4 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <CumulativeScore data={summary.cumulative} />
              <div className="rounded-lg bg-white dark:bg-gray-800 p-6 shadow">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">This Week</h3>
                <div className="mt-4 grid grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Score</p>
                    <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">{summary.weekly.weeklyScore}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Sessions</p>
                    <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{summary.weekly.sessionsCompleted}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Streak</p>
                    <p className="text-2xl font-bold text-orange-500">{calculateStreak(weeklyData)} weeks</p>
                  </div>
                </div>
              </div>
            </div>
            <WeeklyChart data={weeklyData} />
            <ContentScoreList scores={summary.recentScores} />
          </div>
        )}
      </div>
    </div>
  );
}

function calculateStreak(weeklyData: WeeklyScoreEntry[]): number {
  if (weeklyData.length === 0) return 0;
  const sorted = [...weeklyData].sort((a, b) => b.yearWeek.localeCompare(a.yearWeek));
  let streak = 0;
  for (const entry of sorted) {
    if (entry.weeklyScore > 0) streak++;
    else break;
  }
  return streak;
}

export default ScoresDashboard;
