import { useState, useEffect } from 'react';
import type { GrammarAnalysis } from '@german-trainer/shared';

interface Props {
  contentId: string;
  onContinue: () => void;
}

export default function GrammarReview({ contentId, onContinue }: Props) {
  const [data, setData] = useState<GrammarAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { api } = await import('../../services/api');
        // POST generates (with DDB cache on server side)
        const result = await api.post<GrammarAnalysis>(`/lessons/${contentId}/grammar-review`);
        setData(result);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load grammar review');
      } finally {
        setLoading(false);
      }
    })();
  }, [contentId]);

  if (loading) return (
    <div className="text-center py-8">
      <div className="animate-spin w-8 h-8 border-4 border-accent border-t-transparent rounded-full mx-auto mb-3" />
      <p className="text-fg-subtle ">Loading grammar review...</p>
    </div>
  );

  if (error || !data) return (
    <div className="text-center py-8">
      <p className="text-danger mb-4">{error || 'No data'}</p>
      <button onClick={onContinue} className="px-5 py-2.5 bg-accent text-accent-fg rounded-lg">Skip to Practice →</button>
    </div>
  );

  return (
    <div className="max-w-2xl mx-auto p-4 flex flex-col gap-4">
      <h2 className="text-xl font-bold text-fg ">📖 Grammar Review</h2>

      {/* Key Rule */}
      <div className="bg-accent-soft  border border-accent  rounded-xl p-4">
        <h3 className="font-semibold text-accent-strong  mb-1">💡 {data.keyRule.title}</h3>
        <p className="text-sm text-accent-strong ">{data.keyRule.explanation}</p>
        <p className="text-sm text-accent  mt-2 italic">Example: {data.keyRule.example}</p>
      </div>

      {/* Sentence Analysis */}
      <div className="bg-surface  rounded-xl shadow p-4">
        <h3 className="font-semibold text-fg  mb-3">📝 Sentence Structure</h3>
        <div className="space-y-3">
          {data.sentenceAnalysis.map((s, i) => (
            <div key={i} className="border-l-4 border-accent pl-3">
              <p className="font-medium text-fg  text-sm">{s.sentence}</p>
              <p className="text-xs text-accent ">{s.structure}</p>
              <p className="text-xs text-fg-subtle ">{s.explanation}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Verb Conjugation */}
      {data.verbConjugation.length > 0 && (
        <div className="bg-surface  rounded-xl shadow p-4">
          <h3 className="font-semibold text-fg  mb-3">🔤 Verb Conjugation</h3>
          {data.verbConjugation.map((v, i) => (
            <div key={i} className="mb-3">
              <p className="text-sm font-medium text-fg-muted  mb-1">{v.infinitive}</p>
              <div className="grid grid-cols-3 gap-1 text-xs">
                {Object.entries(v.conjugation).map(([subj, form]) => (
                  <div key={subj} className="bg-surface-2  rounded px-2 py-1">
                    <span className="text-fg-subtle ">{subj.replace('_', '/')}: </span>
                    <span className="font-medium text-fg ">{form}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Common Mistakes */}
      {data.commonMistakes.length > 0 && (
        <div className="bg-danger-soft  border border-danger  rounded-xl p-4">
          <h3 className="font-semibold text-danger-strong  mb-2">⚠️ Watch Out</h3>
          {data.commonMistakes.map((m, i) => (
            <div key={i} className="mb-2 text-sm">
              <p className="text-danger-strong ">❌ {m.mistake}</p>
              <p className="text-success-strong ">✅ {m.correction}</p>
              <p className="text-fg-muted  text-xs">{m.tip}</p>
            </div>
          ))}
        </div>
      )}

      <button onClick={onContinue} className="mt-2 px-6 py-3 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-strong self-center">
        Continue to Practice Drills →
      </button>
    </div>
  );
}
