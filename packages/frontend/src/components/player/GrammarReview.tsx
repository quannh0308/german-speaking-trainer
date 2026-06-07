import { useState, useEffect } from 'react';

interface GrammarData {
  sentenceAnalysis: Array<{ sentence: string; structure: string; explanation: string }>;
  verbConjugation: Array<{ verb: string; infinitive: string; conjugation: Record<string, string> }>;
  nounCases: Array<{ noun: string; article: string; nominativ: string; akkusativ: string; dativ: string }>;
  keyRule: { title: string; explanation: string; example: string };
  commonMistakes: Array<{ mistake: string; correction: string; tip: string }>;
}

interface Props {
  contentId: string;
  onContinue: () => void;
}

export default function GrammarReview({ contentId, onContinue }: Props) {
  const [data, setData] = useState<GrammarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        // Try cached grammar review from localStorage first
        const cacheKey = `grammar-review-${contentId}`;
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          setData(JSON.parse(cached));
          setLoading(false);
          return;
        }
        // Generate via API (Bedrock) - slow first time, cached after
        const { api } = await import('../../services/api');
        const result = await api.post<GrammarData>(`/lessons/${contentId}/grammar-review`);
        setData(result);
        localStorage.setItem(cacheKey, JSON.stringify(result));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load grammar review');
      } finally {
        setLoading(false);
      }
    })();
  }, [contentId]);

  if (loading) return (
    <div className="text-center py-8">
      <div className="animate-spin w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full mx-auto mb-3" />
      <p className="text-gray-500 dark:text-gray-400">Generating grammar review...</p>
    </div>
  );

  if (error || !data) return (
    <div className="text-center py-8">
      <p className="text-red-500 mb-4">{error || 'No data'}</p>
      <button onClick={onContinue} className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg">Skip to Practice →</button>
    </div>
  );

  return (
    <div className="max-w-2xl mx-auto p-4 flex flex-col gap-4">
      <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">📖 Grammar Review</h2>

      {/* Key Rule */}
      <div className="bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-700 rounded-xl p-4">
        <h3 className="font-semibold text-indigo-800 dark:text-indigo-200 mb-1">💡 {data.keyRule.title}</h3>
        <p className="text-sm text-indigo-700 dark:text-indigo-300">{data.keyRule.explanation}</p>
        <p className="text-sm text-indigo-600 dark:text-indigo-400 mt-2 italic">Example: {data.keyRule.example}</p>
      </div>

      {/* Sentence Analysis */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-4">
        <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-3">📝 Sentence Structure</h3>
        <div className="space-y-3">
          {data.sentenceAnalysis.map((s, i) => (
            <div key={i} className="border-l-4 border-indigo-400 pl-3">
              <p className="font-medium text-gray-800 dark:text-gray-200 text-sm">{s.sentence}</p>
              <p className="text-xs text-indigo-600 dark:text-indigo-400">{s.structure}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{s.explanation}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Verb Conjugation */}
      {data.verbConjugation.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-4">
          <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-3">🔤 Verb Conjugation</h3>
          {data.verbConjugation.map((v, i) => (
            <div key={i} className="mb-3">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{v.infinitive}</p>
              <div className="grid grid-cols-3 gap-1 text-xs">
                {Object.entries(v.conjugation).map(([subj, form]) => (
                  <div key={subj} className="bg-gray-50 dark:bg-gray-700 rounded px-2 py-1">
                    <span className="text-gray-500 dark:text-gray-400">{subj.replace('_', '/')}: </span>
                    <span className="font-medium text-gray-800 dark:text-gray-200">{form}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Common Mistakes */}
      {data.commonMistakes.length > 0 && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4">
          <h3 className="font-semibold text-red-800 dark:text-red-200 mb-2">⚠️ Watch Out</h3>
          {data.commonMistakes.map((m, i) => (
            <div key={i} className="mb-2 text-sm">
              <p className="text-red-700 dark:text-red-300">❌ {m.mistake}</p>
              <p className="text-green-700 dark:text-green-300">✅ {m.correction}</p>
              <p className="text-gray-600 dark:text-gray-400 text-xs">{m.tip}</p>
            </div>
          ))}
        </div>
      )}

      <button onClick={onContinue} className="mt-2 px-6 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 self-center">
        Continue to Practice Drills →
      </button>
    </div>
  );
}
