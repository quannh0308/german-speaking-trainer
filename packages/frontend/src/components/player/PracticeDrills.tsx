import { useState, useEffect } from 'react';

interface Exercise {
  type: 'multiple_choice' | 'fill_blank' | 'word_order' | 'match_pairs';
  question: string;
  options?: string[] | Array<{ left: string; right: string }>;
  correctAnswer: string;
  hint: string;
  explanation: string;
}

interface Props {
  contentId: string;
  onComplete: (totalScore: number, maxScore: number) => void;
}

export default function PracticeDrills({ contentId, onComplete }: Props) {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [current, setCurrent] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [selected, setSelected] = useState<string>('');
  const [revealed, setRevealed] = useState(false);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [scores, setScores] = useState<number[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [wordOrderPicks, setWordOrderPicks] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const { api } = await import('../../services/api');
        const result = await api.post<{ exercises: Exercise[] }>(`/lessons/${contentId}/drills`);
        setExercises(result.exercises || []);
      } catch { setExercises([]); }
      finally { setLoading(false); }
    })();
  }, [contentId]);

  const ex = exercises[current];

  const submitAnswer = (answer: string) => {
    const correct = answer.trim().toLowerCase() === ex.correctAnswer.trim().toLowerCase();
    if (correct) {
      const score = attempts === 0 ? 100 : attempts === 1 ? 66 : 33;
      setScores(s => [...s, score]);
      setFeedback('correct');
      setSelected(answer);
    } else {
      const newAttempts = attempts + 1;
      setAttempts(newAttempts);
      setFeedback('wrong');
      if (newAttempts >= 3) {
        setRevealed(true);
        setScores(s => [...s, 0]);
      }
    }
  };

  const next = () => {
    if (current >= exercises.length - 1) {
      // Submit scores
      const totalScore = scores.reduce((a, b) => a + b, 0);
      const maxScore = exercises.length * 100;
      (async () => {
        try {
          const { api } = await import('../../services/api');
          await api.post(`/lessons/${contentId}/drills/submit`, {
            answers: scores.map((s, i) => ({ exerciseIndex: i, answer: '', attempts: s === 100 ? 1 : s === 66 ? 2 : s === 33 ? 3 : 4 })),
          });
        } catch { /* best effort */ }
      })();
      onComplete(totalScore, maxScore);
    } else {
      setCurrent(c => c + 1);
      setAttempts(0);
      setSelected('');
      setRevealed(false);
      setFeedback(null);
      setInputValue('');
      setWordOrderPicks([]);
    }
  };

  if (loading) return (
    <div className="text-center py-8">
      <div className="animate-spin w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full mx-auto mb-3" />
      <p className="text-gray-500 dark:text-gray-400">Generating practice drills...</p>
    </div>
  );

  if (!exercises.length) return (
    <div className="text-center py-8">
      <p className="text-gray-500 mb-4">No exercises available</p>
      <button onClick={() => onComplete(0, 0)} className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg">Finish Lesson</button>
    </div>
  );

  if (!ex) return null;

  const isDone = feedback === 'correct' || revealed;

  return (
    <div className="max-w-2xl mx-auto p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">🏋️ Practice Drills</h2>
        <span className="text-sm text-gray-500">{current + 1} / {exercises.length}</span>
      </div>

      {/* Progress */}
      <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
        <div className="h-full bg-indigo-600 rounded-full transition-all" style={{ width: `${((current + (isDone ? 1 : 0)) / exercises.length) * 100}%` }} />
      </div>

      {/* Exercise Card */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 min-h-[200px]">
        <p className="text-xs uppercase tracking-wide text-indigo-600 dark:text-indigo-400 font-semibold mb-2">
          {ex.type === 'multiple_choice' ? '🔘 Multiple Choice' : ex.type === 'fill_blank' ? '✏️ Fill in the Blank' : ex.type === 'word_order' ? '🔀 Word Order' : '🔗 Match Pairs'}
        </p>
        <p className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">{ex.question}</p>

        {/* Multiple Choice */}
        {ex.type === 'multiple_choice' && Array.isArray(ex.options) && (
          <div className="grid grid-cols-1 gap-2">
            {(ex.options as string[]).map((opt, i) => {
              const isCorrect = opt.toLowerCase() === ex.correctAnswer.toLowerCase();
              const isSelected = selected.toLowerCase() === opt.toLowerCase();
              let cls = 'border border-gray-300 dark:border-gray-600 text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700';
              if (isDone && isCorrect) cls = 'border-2 border-green-500 bg-green-50 dark:bg-green-900/30 text-green-800 dark:text-green-200';
              else if (feedback === 'wrong' && isSelected) cls = 'border-2 border-red-400 bg-red-50 dark:bg-red-900/30 text-red-800 dark:text-red-200';
              return (
                <button key={i} disabled={isDone} onClick={() => { setSelected(opt); submitAnswer(opt); }}
                  className={`px-4 py-3 rounded-lg text-left text-sm font-medium transition-colors ${cls} disabled:cursor-default`}>
                  {opt}
                </button>
              );
            })}
          </div>
        )}

        {/* Fill in Blank */}
        {ex.type === 'fill_blank' && (
          <div className="flex gap-2">
            <input
              type="text"
              value={inputValue}
              onChange={e => setInputValue(e.target.value)}
              disabled={isDone}
              onKeyDown={e => { if (e.key === 'Enter' && inputValue.trim()) submitAnswer(inputValue); }}
              placeholder="Type your answer..."
              className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 disabled:opacity-60"
            />
            {!isDone && <button onClick={() => submitAnswer(inputValue)} disabled={!inputValue.trim()} className="px-4 py-2 bg-indigo-600 text-white rounded-lg disabled:opacity-50">Check</button>}
          </div>
        )}

        {/* Word Order */}
        {ex.type === 'word_order' && Array.isArray(ex.options) && (
          <div>
            <div className="min-h-[40px] border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-2 mb-3 flex flex-wrap gap-1">
              {wordOrderPicks.map((w, i) => (
                <button key={i} onClick={() => { if (!isDone) setWordOrderPicks(p => p.filter((_, j) => j !== i)); }}
                  className="px-2 py-1 bg-indigo-100 dark:bg-indigo-800 text-indigo-800 dark:text-indigo-200 rounded text-sm">{w}</button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1 mb-3">
              {(ex.options as string[]).filter(w => !wordOrderPicks.includes(w) || wordOrderPicks.filter(p => p === w).length < (ex.options as string[]).filter(o => o === w).length).map((w, i) => (
                <button key={i} onClick={() => { if (!isDone) setWordOrderPicks(p => [...p, w]); }}
                  className="px-2 py-1 bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200 rounded text-sm hover:bg-gray-200 dark:hover:bg-gray-600">{w}</button>
              ))}
            </div>
            {!isDone && <button onClick={() => submitAnswer(wordOrderPicks.join(' '))} disabled={!wordOrderPicks.length} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm disabled:opacity-50">Check Order</button>}
          </div>
        )}

        {/* Match Pairs - simplified as multiple choice for now */}
        {ex.type === 'match_pairs' && (
          <div className="text-sm text-gray-600 dark:text-gray-400">
            <p className="mb-2">Match the correct pairs:</p>
            {Array.isArray(ex.options) && (ex.options as Array<{left: string; right: string}>).map((pair, i) => (
              <div key={i} className="flex items-center gap-2 mb-1">
                <span className="px-2 py-1 bg-blue-50 dark:bg-blue-900/30 rounded text-blue-800 dark:text-blue-200">{pair.left}</span>
                <span className="text-gray-400">→</span>
                <span className="px-2 py-1 bg-green-50 dark:bg-green-900/30 rounded text-green-800 dark:text-green-200">{pair.right}</span>
              </div>
            ))}
            {!isDone && <button onClick={() => submitAnswer('matched')} className="mt-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm">I've reviewed the pairs ✓</button>}
          </div>
        )}

        {/* Feedback */}
        {feedback === 'correct' && (
          <div className="mt-4 p-3 bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-700 rounded-lg">
            <p className="text-green-800 dark:text-green-200 font-medium">✅ Correct! {attempts === 0 ? '(100%)' : attempts === 1 ? '(66%)' : '(33%)'}</p>
            {ex.explanation && <p className="text-green-700 dark:text-green-300 text-sm mt-1">{ex.explanation}</p>}
          </div>
        )}
        {feedback === 'wrong' && !revealed && (
          <div className="mt-4 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-700 rounded-lg">
            <p className="text-yellow-800 dark:text-yellow-200 font-medium">❌ Try again ({3 - attempts} attempts left)</p>
            {attempts >= 2 && ex.hint && <p className="text-yellow-700 dark:text-yellow-300 text-sm mt-1">💡 Hint: {ex.hint}</p>}
          </div>
        )}
        {revealed && (
          <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 rounded-lg">
            <p className="text-red-800 dark:text-red-200 font-medium">Answer: <span className="font-bold">{ex.correctAnswer}</span></p>
            {ex.explanation && <p className="text-red-700 dark:text-red-300 text-sm mt-1">{ex.explanation}</p>}
          </div>
        )}
      </div>

      {/* Next button */}
      {isDone && (
        <button onClick={next} className="px-6 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 self-center">
          {current >= exercises.length - 1 ? '🏆 Finish Lesson' : 'Next Exercise →'}
        </button>
      )}
    </div>
  );
}
