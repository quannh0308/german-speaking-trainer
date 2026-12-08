import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import type { GrammarDrill } from '@german-trainer/shared';
import { useDrillProgress } from '../hooks/useDrillProgress';

const grammarFiles = import.meta.glob<{ default: GrammarDrill }>(
  '/data/grammar/*.json',
  { eager: true }
);

interface TopicGroup {
  topic: string;
  level: string;
  drills: GrammarDrill[];
  bestPct: number | null;
  completedCount: number;
}

export default function GrammarPage() {
  const navigate = useNavigate();
  const { getAllBestScores } = useDrillProgress();
  const bestScores = getAllBestScores();

  const drills = useMemo(() =>
    Object.values(grammarFiles).map(m => (m as any).default ?? m),
    []
  );

  const topics = useMemo(() => {
    const map = new Map<string, TopicGroup>();
    for (const drill of drills) {
      const key = drill.topic;
      if (!map.has(key)) {
        map.set(key, { topic: drill.topic, level: drill.level, drills: [], bestPct: null, completedCount: 0 });
      }
      const group = map.get(key)!;
      group.drills.push(drill);
      const best = bestScores[drill.id];
      if (best) {
        group.completedCount++;
        const pct = best.correct / best.total;
        if (group.bestPct === null || pct > group.bestPct) group.bestPct = pct;
      }
    }
    return Array.from(map.values());
  }, [drills, bestScores]);

  if (drills.length === 0) {
    return (
      <div className="text-center py-16 text-fg-subtle ">
        <p className="text-xl mb-2">No grammar drills yet</p>
        <p>Grammar content will appear here once data/grammar/*.json files are created.</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6 ">Grammar Drills</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {topics.map(group => (
          <div key={group.topic} className="bg-surface  rounded-lg shadow p-5">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-semibold ">{group.topic}</h3>
              <span className="text-xs px-2 py-0.5 rounded bg-accent-soft  text-accent-strong ">
                {group.level}
              </span>
            </div>
            <div className="mb-3">
              <div className="flex justify-between text-xs text-fg-subtle  mb-1">
                <span>{group.completedCount}/{group.drills.length} drills done</span>
                {group.bestPct !== null && <span>{Math.round(group.bestPct * 100)}% best</span>}
              </div>
              <div className="w-full h-2 bg-surface-3  rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent rounded-full transition-all"
                  style={{ width: `${(group.completedCount / group.drills.length) * 100}%` }}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {group.drills.map(drill => {
                const best = bestScores[drill.id];
                return (
                  <button
                    key={drill.id}
                    onClick={() => navigate(`/grammar/${drill.id}`)}
                    className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                      best
                        ? 'bg-success-soft  text-success-strong '
                        : 'bg-surface-2  text-fg-muted  hover:bg-accent-soft '
                    }`}
                  >
                    {drill.title}
                    {best && <span className="ml-1 text-xs">({Math.round(best.correct / best.total * 100)}%)</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
