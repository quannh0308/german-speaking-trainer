import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDrillProgress } from '../hooks/useDrillProgress';

interface DrillQuestion {
  type: 'article-choice' | 'fill-blank' | 'conjugation' | 'sentence-builder';
  prompt: string;
  options?: string[];
  answer: string | string[];
  explanation?: string;
}

interface DrillData {
  id: string;
  title: string;
  topic: string;
  level: string;
  questions: DrillQuestion[];
}

const grammarFiles = import.meta.glob<{ default: DrillData }>(
  '/data/grammar/*.json',
  { eager: true }
);

interface TopicGroup {
  topic: string;
  level: string;
  drills: DrillData[];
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
      <div className="text-center py-16 text-gray-500 dark:text-gray-400">
        <p className="text-xl mb-2">No grammar drills yet</p>
        <p>Grammar content will appear here once data/grammar/*.json files are created.</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6 dark:text-white">Grammar Drills</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {topics.map(group => (
          <div key={group.topic} className="bg-white dark:bg-gray-800 rounded-lg shadow p-5">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-semibold dark:text-white">{group.topic}</h3>
              <span className="text-xs px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300">
                {group.level}
              </span>
            </div>
            <div className="mb-3">
              <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                <span>{group.completedCount}/{group.drills.length} drills done</span>
                {group.bestPct !== null && <span>{Math.round(group.bestPct * 100)}% best</span>}
              </div>
              <div className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 rounded-full transition-all"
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
                        ? 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-indigo-100 dark:hover:bg-indigo-900'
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
