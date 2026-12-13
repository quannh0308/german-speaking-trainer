import { useState, useEffect } from 'react';
import { isDrillAnswerCorrect } from '@german-trainer/shared';
import type { DrillExercise } from '@german-trainer/shared';

interface Props {
  contentId: string;
  onComplete: (totalScore: number, maxScore: number) => void;
}

export default function PracticeDrills({ contentId, onComplete }: Props) {
  const [exercises, setExercises] = useState<DrillExercise[]>([]);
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
        const result = await api.post<{ exercises: DrillExercise[] }>(`/lessons/${contentId}/drills`);
        setExercises(result.exercises || []);
      } catch { setExercises([]); }
      finally { setLoading(false); }
    })();
  }, [contentId]);

  const ex = exercises[current];

  const submitAnswer = (answer: string) => {
    const correct = isDrillAnswerCorrect(answer, ex.correctAnswer);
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
      <div className="animate-spin w-8 h-8 border-4 border-accent border-t-transparent rounded-full mx-auto mb-3" />
      <p className="text-fg-subtle ">Loading practice drills...</p>
    </div>
  );

  if (!exercises.length) return (
    <div className="text-center py-8">
      <p className="text-fg-subtle mb-4">No exercises available</p>
      <button onClick={() => onComplete(0, 0)} className="px-5 py-2.5 bg-accent text-accent-fg rounded-lg">Finish Lesson</button>
    </div>
  );

  if (!ex) return null;

  const isDone = feedback === 'correct' || revealed;

  return (
    <div className="max-w-2xl mx-auto p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-fg ">🏋️ Practice Drills</h2>
        <span className="text-sm text-fg-subtle">{current + 1} / {exercises.length}</span>
      </div>

      {/* Progress */}
      <div className="h-2 bg-surface-3  rounded-full overflow-hidden">
        <div className="h-full bg-accent rounded-full transition-all" style={{ width: `${((current + (isDone ? 1 : 0)) / exercises.length) * 100}%` }} />
      </div>

      {/* Exercise Card */}
      <div className="bg-surface  rounded-xl shadow-lg p-6 min-h-[200px]">
        <p className="text-xs uppercase tracking-wide text-accent  font-semibold mb-2">
          {ex.type === 'multiple_choice' ? '🔘 Multiple Choice' : ex.type === 'fill_blank' ? '✏️ Fill in the Blank' : ex.type === 'word_order' ? '🔀 Word Order' : '🔗 Match Pairs'}
        </p>
        <p className="text-lg font-medium text-fg  mb-4">{ex.question}</p>

        {/* Multiple Choice */}
        {ex.type === 'multiple_choice' && Array.isArray(ex.options) && (
          <div className="grid grid-cols-1 gap-2">
            {(ex.options as string[]).map((opt, i) => {
              const isCorrect = isDrillAnswerCorrect(opt, ex.correctAnswer);
              const isSelected = selected.toLowerCase() === opt.toLowerCase();
              let cls = 'border border-border-strong  text-fg  hover:bg-surface-2 ';
              if (isDone && isCorrect) cls = 'border-2 border-success bg-success-soft  text-success-strong ';
              else if (feedback === 'wrong' && isSelected) cls = 'border-2 border-danger bg-danger-soft  text-danger-strong ';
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
              className="flex-1 px-4 py-2 border border-border-strong  rounded-lg bg-surface  text-fg  disabled:opacity-60"
            />
            {!isDone && <button onClick={() => submitAnswer(inputValue)} disabled={!inputValue.trim()} className="px-4 py-2 bg-accent text-accent-fg rounded-lg disabled:opacity-50">Check</button>}
          </div>
        )}

        {/* Word Order */}
        {ex.type === 'word_order' && Array.isArray(ex.options) && (
          <div>
            <div className="min-h-[40px] border-2 border-dashed border-border-strong  rounded-lg p-2 mb-3 flex flex-wrap gap-1">
              {wordOrderPicks.map((w, i) => (
                <button key={i} onClick={() => { if (!isDone) setWordOrderPicks(p => p.filter((_, j) => j !== i)); }}
                  className="px-2 py-1 bg-accent-soft  text-accent-strong  rounded text-sm">{w}</button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1 mb-3">
              {(ex.options as string[]).filter(w => !wordOrderPicks.includes(w) || wordOrderPicks.filter(p => p === w).length < (ex.options as string[]).filter(o => o === w).length).map((w, i) => (
                <button key={i} onClick={() => { if (!isDone) setWordOrderPicks(p => [...p, w]); }}
                  className="px-2 py-1 bg-surface-2  text-fg  rounded text-sm hover:bg-surface-3 ">{w}</button>
              ))}
            </div>
            {!isDone && <button onClick={() => submitAnswer(wordOrderPicks.join(' '))} disabled={!wordOrderPicks.length} className="px-4 py-2 bg-accent text-accent-fg rounded-lg text-sm disabled:opacity-50">Check Order</button>}
          </div>
        )}

        {/* Match Pairs - simplified as multiple choice for now */}
        {ex.type === 'match_pairs' && (
          <div className="text-sm text-fg-muted ">
            <p className="mb-2">Match the correct pairs:</p>
            {Array.isArray(ex.options) && (ex.options as Array<{left: string; right: string}>).map((pair, i) => (
              <div key={i} className="flex items-center gap-2 mb-1">
                <span className="px-2 py-1 bg-info-soft  rounded text-info-strong ">{pair.left}</span>
                <span className="text-fg-subtle">→</span>
                <span className="px-2 py-1 bg-success-soft  rounded text-success-strong ">{pair.right}</span>
              </div>
            ))}
            {!isDone && <button onClick={() => submitAnswer('matched')} className="mt-2 px-4 py-2 bg-accent text-accent-fg rounded-lg text-sm">I've reviewed the pairs ✓</button>}
          </div>
        )}

        {/* Feedback */}
        {feedback === 'correct' && (
          <div className="mt-4 p-3 bg-success-soft  border border-success  rounded-lg">
            <p className="text-success-strong  font-medium">✅ Correct! {attempts === 0 ? '(100%)' : attempts === 1 ? '(66%)' : '(33%)'}</p>
            {ex.explanation && <p className="text-success-strong  text-sm mt-1">{ex.explanation}</p>}
          </div>
        )}
        {feedback === 'wrong' && !revealed && (
          <div className="mt-4 p-3 bg-warning-soft  border border-warning  rounded-lg">
            <p className="text-warning-strong  font-medium">❌ Try again ({3 - attempts} attempts left)</p>
            {attempts >= 2 && ex.hint && <p className="text-warning-strong  text-sm mt-1">💡 Hint: {ex.hint}</p>}
          </div>
        )}
        {revealed && (
          <div className="mt-4 p-3 bg-danger-soft  border border-danger  rounded-lg">
            <p className="text-danger-strong  font-medium">Answer: <span className="font-bold">{ex.correctAnswer}</span></p>
            {ex.explanation && <p className="text-danger-strong  text-sm mt-1">{ex.explanation}</p>}
          </div>
        )}
      </div>

      {/* Next button */}
      {isDone && (
        <button onClick={next} className="px-6 py-3 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-strong self-center">
          {current >= exercises.length - 1 ? '🏆 Finish Lesson' : 'Next Exercise →'}
        </button>
      )}
    </div>
  );
}
