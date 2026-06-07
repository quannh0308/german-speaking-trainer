import { useNavigate } from 'react-router-dom';

const STORAGE_KEY = 'writing_scores';

interface ScoreData { correct: number; total: number; lastDate: string }

function getScores(): Record<string, ScoreData> {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : {};
}

const TYPES = [
  { id: 'arrange', title: 'Sentence Arrangement', desc: 'Tap scrambled words into correct German word order (V2 rule)', icon: '🧩' },
  { id: 'gap-fill', title: 'Gap Fill', desc: 'Type the missing word to complete the sentence', icon: '✍️' },
  { id: 'translate', title: 'Free Translation', desc: 'Translate English sentences into German', icon: '🔄' },
] as const;

export default function WritingPage() {
  const navigate = useNavigate();
  const scores = getScores();

  return (
    <div>
      <h2 className="text-2xl font-bold mb-2 dark:text-white">Writing Exercises</h2>
      <p className="text-gray-600 dark:text-gray-400 mb-6">Practice building German sentences through different exercise types.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        {TYPES.map(t => {
          const s = scores[t.id];
          const pct = s ? Math.round((s.correct / s.total) * 100) : null;
          return (
            <button key={t.id} onClick={() => navigate(`/writing/${t.id}`)}
              className="bg-white dark:bg-gray-800 rounded-lg shadow p-5 text-left hover:ring-2 hover:ring-indigo-400 transition-all">
              <div className="text-3xl mb-2">{t.icon}</div>
              <h3 className="text-lg font-semibold dark:text-white mb-1">{t.title}</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">{t.desc}</p>
              {pct !== null ? (
                <div>
                  <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                    <span>Best: {pct}%</span>
                    <span>{s.correct}/{s.total}</span>
                  </div>
                  <div className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-full">
                    <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              ) : (
                <span className="text-xs text-gray-400">Not started</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
