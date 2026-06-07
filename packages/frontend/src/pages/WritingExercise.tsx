import { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useXP } from '../hooks/useXP';
import { saveActivityScore } from '../services/activity-scores';

interface ArrangeEx { id: string; type: 'arrange'; words: string[]; answer: string[] }
interface GapEx { id: string; type: 'gap-fill'; sentence: string; answer: string; hint: string; full: string }
interface TransEx { id: string; type: 'translate'; english: string; answer: string; alternatives: string[] }
type Exercise = ArrangeEx | GapEx | TransEx;

const exerciseFiles = import.meta.glob<{ default: Exercise[] }>(
  '/data/writing/*.json',
  { eager: true }
);
const allExercises: Exercise[] = Object.values(exerciseFiles).flatMap((m: any) => {
  const data = m.default ?? m;
  return Array.isArray(data) ? data : [];
});

const STORAGE_KEY = 'writing_scores';

function saveScore(type: string, correct: number, total: number) {
  const raw = localStorage.getItem(STORAGE_KEY);
  const scores = raw ? JSON.parse(raw) : {};
  const prev = scores[type];
  if (!prev || correct / total >= prev.correct / prev.total) {
    scores[type] = { correct, total, lastDate: new Date().toISOString().split('T')[0] };
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));
}

function wordOverlap(input: string, targets: string[]): number {
  const normalize = (s: string) => s.toLowerCase().replace(/[?.!,]/g, '').trim().split(/\s+/);
  const inputWords = normalize(input);
  return Math.max(...targets.map(t => {
    const targetWords = normalize(t);
    const matches = inputWords.filter(w => targetWords.includes(w)).length;
    return matches / Math.max(targetWords.length, 1);
  }));
}

export default function WritingExercise() {
  const { type } = useParams<{ type: string }>();
  const navigate = useNavigate();
  const { addXP, XP_VALUES } = useXP();

  const exercises = useMemo(() => allExercises.filter(e => e.type === type), [type]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  // Arrange state
  const [selected, setSelected] = useState<string[]>([]);
  const [shuffled, setShuffled] = useState<string[]>([]);
  // Gap/Translate state
  const [input, setInput] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);

  const ex = exercises[idx];

  // Initialize shuffled words for arrange
  useMemo(() => {
    if (ex?.type === 'arrange') {
      setShuffled([...ex.words].sort(() => Math.random() - 0.5));
      setSelected([]);
    }
    setInput('');
    setShowHint(false);
    setSubmitted(false);
    setIsCorrect(false);
  }, [idx, ex?.id]);

  if (!exercises.length) return <div className="text-center py-16 text-gray-500 dark:text-gray-400">No exercises found for type "{type}"</div>;

  function checkArrange() {
    const built = selected.join(' ');
    const correct = (ex as ArrangeEx).answer.some(a => a.toLowerCase() === built.toLowerCase());
    setIsCorrect(correct);
    if (correct) setScore(s => s + 1);
    setSubmitted(true);
  }

  function checkGap() {
    const correct = input.trim().toLowerCase() === (ex as GapEx).answer.toLowerCase();
    setIsCorrect(correct);
    if (correct) setScore(s => s + 1);
    setSubmitted(true);
  }

  function checkTranslate() {
    const e = ex as TransEx;
    const overlap = wordOverlap(input, [e.answer, ...e.alternatives]);
    const correct = overlap >= 0.6;
    setIsCorrect(correct);
    if (correct) setScore(s => s + 1);
    setSubmitted(true);
  }

  function next() {
    if (idx + 1 >= exercises.length) {
      const finalScore = score;
      saveScore(type!, finalScore, exercises.length);
      saveActivityScore('writing', finalScore, exercises.length, { exerciseId: type, wordCount: exercises.length });
      addXP(XP_VALUES.grammar, 'grammar');
      setDone(true);
    } else {
      setIdx(i => i + 1);
    }
  }

  if (done) {
    const pct = Math.round((score / exercises.length) * 100);
    return (
      <div className="text-center py-16">
        <div className="text-5xl mb-4">{pct >= 80 ? '🎉' : pct >= 50 ? '👍' : '💪'}</div>
        <h2 className="text-2xl font-bold dark:text-white mb-2">Session Complete!</h2>
        <p className="text-lg text-gray-600 dark:text-gray-400 mb-4">{score}/{exercises.length} correct ({pct}%)</p>
        <p className="text-sm text-indigo-600 dark:text-indigo-400 mb-6">+{XP_VALUES.grammar} XP earned</p>
        <button onClick={() => navigate('/writing')} className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">Back to Writing</button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      {/* Progress bar */}
      <div className="mb-6">
        <div className="flex justify-between text-sm text-gray-500 dark:text-gray-400 mb-1">
          <span>{idx + 1}/{exercises.length}</span>
          <span>{score} correct</span>
        </div>
        <div className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-full">
          <div className="h-full bg-indigo-600 rounded-full transition-all" style={{ width: `${((idx + 1) / exercises.length) * 100}%` }} />
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
        {/* Arrange */}
        {ex.type === 'arrange' && (
          <>
            <h3 className="text-lg font-semibold dark:text-white mb-4">Arrange the words into a correct sentence:</h3>
            <div className="min-h-[48px] p-3 mb-4 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg flex flex-wrap gap-2">
              {selected.map((w, i) => (
                <button key={i} onClick={() => { if (!submitted) { setSelected(s => s.filter((_, j) => j !== i)); setShuffled(sh => [...sh, w]); }}}
                  className="px-3 py-1.5 bg-indigo-100 dark:bg-indigo-900 text-indigo-800 dark:text-indigo-200 rounded-md text-sm font-medium">{w}</button>
              ))}
              {!selected.length && <span className="text-gray-400 text-sm">Tap words below to build sentence...</span>}
            </div>
            <div className="flex flex-wrap gap-2 mb-4">
              {shuffled.map((w, i) => (
                <button key={i} onClick={() => { if (!submitted) { setShuffled(sh => sh.filter((_, j) => j !== i)); setSelected(s => [...s, w]); }}}
                  className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-md text-sm font-medium hover:bg-indigo-50 dark:hover:bg-indigo-900">{w}</button>
              ))}
            </div>
            {submitted && (
              <div className={`p-3 rounded-lg text-sm mb-3 ${isCorrect ? 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300' : 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300'}`}>
                {isCorrect ? '✓ Correct!' : `✗ Correct answer: ${(ex as ArrangeEx).answer[0]}`}
              </div>
            )}
            {!submitted ? (
              <button onClick={checkArrange} disabled={!selected.length} className="px-5 py-2 bg-indigo-600 text-white rounded-lg disabled:opacity-50">Check</button>
            ) : (
              <button onClick={next} className="px-5 py-2 bg-indigo-600 text-white rounded-lg">Next →</button>
            )}
          </>
        )}

        {/* Gap Fill */}
        {ex.type === 'gap-fill' && (
          <>
            <h3 className="text-lg font-semibold dark:text-white mb-4">Fill in the blank:</h3>
            <p className="text-xl mb-4 dark:text-gray-200 font-mono">{(ex as GapEx).sentence}</p>
            <div className="flex gap-2 mb-4">
              <input value={input} onChange={e => setInput(e.target.value)} disabled={submitted}
                onKeyDown={e => { if (e.key === 'Enter' && input.trim() && !submitted) checkGap(); }}
                className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white" placeholder="Type the missing word..." autoFocus />
              {!showHint && !submitted && (
                <button onClick={() => setShowHint(true)} className="px-3 py-2 text-sm text-indigo-600 dark:text-indigo-400 border border-indigo-300 dark:border-indigo-700 rounded-lg">Hint</button>
              )}
            </div>
            {showHint && !submitted && <p className="text-sm text-indigo-500 mb-3">Hint: starts with "{(ex as GapEx).hint}..."</p>}
            {submitted && (
              <div className={`p-3 rounded-lg text-sm mb-3 ${isCorrect ? 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300' : 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300'}`}>
                {isCorrect ? '✓ Correct!' : `✗ Answer: "${(ex as GapEx).answer}" — ${(ex as GapEx).full}`}
              </div>
            )}
            {!submitted ? (
              <button onClick={checkGap} disabled={!input.trim()} className="px-5 py-2 bg-indigo-600 text-white rounded-lg disabled:opacity-50">Check</button>
            ) : (
              <button onClick={next} className="px-5 py-2 bg-indigo-600 text-white rounded-lg">Next →</button>
            )}
          </>
        )}

        {/* Translate */}
        {ex.type === 'translate' && (
          <>
            <h3 className="text-lg font-semibold dark:text-white mb-2">Translate into German:</h3>
            <p className="text-xl mb-4 text-indigo-700 dark:text-indigo-300 font-medium">"{(ex as TransEx).english}"</p>
            <textarea value={input} onChange={e => setInput(e.target.value)} disabled={submitted} rows={2}
              className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white mb-4 resize-none" placeholder="Type German translation..." />
            {submitted && (
              <div className={`p-3 rounded-lg text-sm mb-3 ${isCorrect ? 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300' : 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300'}`}>
                {isCorrect ? '✓ Good translation!' : `Model answer: "${(ex as TransEx).answer}"`}
                {(ex as TransEx).alternatives.length > 0 && !isCorrect && (
                  <p className="mt-1 text-xs opacity-75">Also accepted: {(ex as TransEx).alternatives.join(', ')}</p>
                )}
              </div>
            )}
            {!submitted ? (
              <button onClick={checkTranslate} disabled={!input.trim()} className="px-5 py-2 bg-indigo-600 text-white rounded-lg disabled:opacity-50">Check</button>
            ) : (
              <button onClick={next} className="px-5 py-2 bg-indigo-600 text-white rounded-lg">Next →</button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
