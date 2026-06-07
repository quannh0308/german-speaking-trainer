import { useEffect, useState } from 'react';
import {
  getScoresSummary,
  getWeeklyScores,
} from '../services/api-provider';
import type {
  ScoresSummary,
  WeeklyScoreEntry,
} from '../services/api-provider';
import CumulativeScore from '../components/scores/CumulativeScore';
import WeeklyChart from '../components/scores/WeeklyChart';
import ContentScoreList from '../components/scores/ContentScoreList';

function ScoresDashboard() {
  const [summary, setSummary] = useState<ScoresSummary | null>(null);
  const [weeklyData, setWeeklyData] = useState<WeeklyScoreEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchScores() {
      setLoading(true);
      setError(null);

      try {
        const [summaryResult, weeklyResult] = await Promise.all([
          getScoresSummary(),
          getWeeklyScores(),
        ]);

        if (!cancelled) {
          setSummary(summaryResult);
          setWeeklyData(weeklyResult.weeks);
        }
      } catch {
        // Fall back to localStorage scores (rounded)
        if (!cancelled) {
          const stored = localStorage.getItem('mock-scores');
          if (stored) {
            const localSummary = JSON.parse(stored) as ScoresSummary;
            localSummary.cumulative.totalScore = Math.round(localSummary.cumulative.totalScore);
            localSummary.cumulative.totalMaxScore = Math.round(localSummary.cumulative.totalMaxScore);
            localSummary.recentScores = localSummary.recentScores.map(s => ({ ...s, totalScore: Math.round(s.totalScore) }));
            setSummary(localSummary);
            // Compute weekly from recentScores
            const weeks: Record<string, { weeklyScore: number; sessionsCompleted: number }> = {};
            for (const s of localSummary.recentScores || []) {
              const d = new Date(s.completedAt);
              const oneJan = new Date(d.getFullYear(), 0, 1);
              const wk = Math.ceil(((d.getTime() - oneJan.getTime()) / 86400000 + oneJan.getDay() + 1) / 7);
              const key = `${d.getFullYear()}-W${String(wk).padStart(2, '0')}`;
              if (!weeks[key]) weeks[key] = { weeklyScore: 0, sessionsCompleted: 0 };
              weeks[key].weeklyScore += Math.round(s.totalScore);
              weeks[key].sessionsCompleted++;
            }
            setWeeklyData(Object.entries(weeks).map(([yearWeek, v]) => ({ yearWeek, ...v })).sort((a, b) => a.yearWeek.localeCompare(b.yearWeek)));
          } else {
            setSummary({
              cumulative: { totalScore: 0, totalMaxScore: 0, contentItemsCompleted: 0 },
              weekly: { yearWeek: new Date().toISOString().slice(0, 4) + '-W' + String(Math.ceil((Date.now() - new Date(new Date().getFullYear(), 0, 1).getTime()) / 604800000)).padStart(2, '0'), weeklyScore: 0, sessionsCompleted: 0 },
              recentScores: [],
            });
            setWeeklyData([]);
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchScores();

    return () => {
      cancelled = true;
    };
  }, []);

  // Loading state
  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
        <span className="ml-3 text-gray-600">Loading scores...</span>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">
        <p className="font-medium">Error loading scores</p>
        <p className="mt-1">{error}</p>
      </div>
    );
  }

  // No data yet
  if (!summary) {
    return (
      <div className="text-center py-16 text-gray-500">
        <p className="text-lg font-medium">No score data available</p>
        <p className="mt-1 text-sm">
          Complete a speaking session to start tracking your progress.
        </p>
      </div>
    );
  }

  const percentage =
    summary.cumulative.totalMaxScore > 0
      ? Math.round(
          (summary.cumulative.totalScore / summary.cumulative.totalMaxScore) *
            100
        )
      : 0;

  // Calculate streak: consecutive weeks with non-zero scores from most recent
  const streakCount = calculateStreak(weeklyData);

  return (
    <div>
      <h2 className="text-2xl font-bold text-gray-900">Scores Dashboard</h2>
      <p className="mt-2 text-gray-600">
        Track your pronunciation scores, view weekly progress, and see detailed
        breakdowns per content item.
      </p>

      {/* Top row: Cumulative score + This Week summary */}
      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
        <CumulativeScore data={summary.cumulative} />

        {/* This Week summary card */}
        <div className="rounded-lg bg-white p-6 shadow">
          <h3 className="text-lg font-semibold text-gray-900">This Week</h3>
          <div className="mt-4 grid grid-cols-3 gap-4">
            <div>
              <p className="text-sm text-gray-500">Score</p>
              <p className="text-2xl font-bold text-indigo-600">
                {summary.weekly.weeklyScore}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Sessions</p>
              <p className="text-2xl font-bold text-gray-900">
                {summary.weekly.sessionsCompleted}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Streak</p>
              <p className="text-2xl font-bold text-orange-500">
                {streakCount} {streakCount === 1 ? 'week' : 'weeks'}
              </p>
            </div>
          </div>
          <div className="mt-4">
            <p className="text-sm text-gray-500">Overall Progress</p>
            <div className="mt-1 h-2 w-full rounded-full bg-gray-200">
              <div
                className="h-2 rounded-full bg-indigo-600 transition-all"
                style={{ width: `${Math.min(percentage, 100)}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-gray-500">{percentage}% complete</p>
          </div>
        </div>
      </div>

      {/* Weekly chart */}
      <div className="mt-6">
        <WeeklyChart data={weeklyData} />
      </div>

      {/* Content score list */}
      <div className="mt-6">
        <ContentScoreList scores={summary.recentScores} />
      </div>
    </div>
  );
}

/**
 * Calculate streak: count consecutive weeks with non-zero scores,
 * starting from the most recent week and going backwards.
 * Weekly data is sorted by yearWeek (e.g., "2024-W01", "2024-W02").
 */
function calculateStreak(weeklyData: WeeklyScoreEntry[]): number {
  if (weeklyData.length === 0) return 0;

  // Sort descending by yearWeek so most recent is first
  const sorted = [...weeklyData].sort((a, b) =>
    b.yearWeek.localeCompare(a.yearWeek)
  );

  let streak = 0;
  for (const entry of sorted) {
    if (entry.weeklyScore > 0) {
      streak++;
    } else {
      break;
    }
  }

  return streak;
}

export default ScoresDashboard;
