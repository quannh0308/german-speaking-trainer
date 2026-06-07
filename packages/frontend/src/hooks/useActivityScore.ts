import { useState, useEffect, useCallback } from 'react';
import type { ActivityType, ActivityScore, ActivitySummary } from '../services/activity-scores';
import { saveActivityScore, getActivitySummaries, getActivityHistory } from '../services/activity-scores';

interface UseActivityScoreReturn {
  saveScore: (score: number, maxScore: number, details?: Record<string, unknown>) => Promise<void>;
  summary: ActivitySummary | null;
  recentScores: ActivityScore[];
  loading: boolean;
  error: string | null;
}

export function useActivityScore(type: ActivityType): UseActivityScoreReturn {
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [recentScores, setRecentScores] = useState<ActivityScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [summaries, history] = await Promise.all([
          getActivitySummaries(),
          getActivityHistory(type),
        ]);
        if (cancelled) return;
        setSummary(summaries[type] ?? null);
        setRecentScores(history);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load scores');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [type]);

  const saveScore = useCallback(
    async (score: number, maxScore: number, details?: Record<string, unknown>) => {
      // Optimistic update
      const entry: ActivityScore = { type, score, maxScore, details, completedAt: new Date().toISOString() };
      setRecentScores(prev => [entry, ...prev].slice(0, 20));
      setSummary(prev => {
        const sessions = (prev?.totalSessions ?? 0) + 1;
        const pct = Math.round((score / maxScore) * 100);
        return {
          type,
          totalSessions: sessions,
          averageScore: prev ? Math.round((prev.averageScore * (sessions - 1) + pct) / sessions) : pct,
          bestScore: Math.max(prev?.bestScore ?? 0, pct),
          lastActivityAt: entry.completedAt,
        };
      });
      await saveActivityScore(type, score, maxScore, details);
    },
    [type]
  );

  return { saveScore, summary, recentScores, loading, error };
}
