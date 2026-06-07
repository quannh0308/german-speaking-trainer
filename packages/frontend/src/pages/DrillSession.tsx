import { useState, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useStreak } from '../hooks/useStreak';
import { useXP } from '../hooks/useXP';
import { useDrillProgress } from '../hooks/useDrillProgress';
import { saveActivityScore } from '../services/activity-scores';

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

type Phase = 'active' | 'feedback' | 'done';

export default function DrillSession() {
  const { drillId } = useParams<{ drillId: string }>();
  const navigate = useNavigate();
  const { recordActivity } = useStreak();
  const { addXP } = useXP();
  const { saveScore } = useDrillProgress();

  const drill = useMemo(() => {
    const entry = Object.values(grammarFiles).find((m: any) => ((m as any).default ?? m).id === drillId);
    const raw = entry ? ((entry as any).default ?? entry) : null; if (raw && raw.drills && !raw.questions) raw.questions = raw.drills; return raw;
  }, [drillId]);

  const [qIdx, setQIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('active');
  const [score, setScore] = useState(0);
  const [userAnswer, setUserAnswer] = useState('');
  const [sentenceWords, setSentenceWords] = useState<string[]>([]);
  const [isCorrect, setIsCorrect] = useState(false);

  const question = drill?.questions[qIdx] ?? null;
  const total = drill?.questions.length ?? 0;

  const checkAnswer = useCallback((answer: string) => {
    if (!question) return;
    let correct = false;
    if (question.type === 'sentence-builder') {
      const validAnswers = Array.isArray(question.answer) ? question.answer : [question.answer];
      const strip = (s: string) => s.toLowerCase().replace(/[?.!,;:'"]/g, '').replace(/\s+/g, ' ').trim();
      correct = validAnswers.some((a: string) => strip(a) === strip(answer));
    } else {
      const expected = Array.isArray(question.answer) ? question.answer[0] : question.answer;
      correct = expected.toLowerCase() === answer.toLowerCase();
    }
    setIsCorrect(correct);
    if (correct) setScore(s => s + 1);
    setPhase('feedback');
  }, [question]);

  const next = useCallback(() => {
    if (qIdx + 1 >= total) {
      saveScore({ drillId: drillId!, correct: score, total, completedAt: new Date().toISOString() });
      saveActivityScore('grammar', score, total, { topic: drill?.topic, drillCount: total });
      setPhase('done');
      recordActivity("grammar");
      addXP(8, "grammar");
    } else {
      setQIdx(i => i + 1);
      setPhase('active');
      setUserAnswer('');
      setSentenceWords([]);
    }
  }, [qIdx, total, score, drillId, saveScore, isCorrect]);

  if (!drill) {
    return (
      <div className="text-center py-16">
        <p className="text-xl text-gray-500 dark:text-gray-400">Drill not found</p>
        <button onClick={() => navigate('/grammar')} className="mt-4 text-indigo-600 hover:underline">
          Back to Grammar
        </button>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="max-w-md mx-auto text-center py-12">
        <h2 className="text-2xl font-bold mb-2 dark:text-white">Drill Complete!</h2>
        <p className="text-lg mb-1 dark:text-gray-300">{drill.title}</p>
        <p className="text-4xl font-bold my-6 dark:text-white">{score}/{total}</p>
        <p className="text-gray-500 dark:text-gray-400 mb-6">
          {score === total ? '🎉 Perfect!' : score >= total * 0.7 ? '👍 Good job!' : '📚 Keep practicing!'}
        </p>
        <div className="flex gap-3 justify-center">
          <button onClick={() => { setQIdx(0); setScore(0); setPhase('active'); setUserAnswer(''); setSentenceWords([]); }}
            className="px-4 py-2 bg-indigo-600 text-white rounded-md">Retry</button>
          <button onClick={() => navigate('/grammar')}
            className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-md">Back</button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto py-8">
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => navigate('/grammar')} className="text-sm text-gray-500 hover:underline">← Back</button>
        <span className="text-sm text-gray-500 dark:text-gray-400">{qIdx + 1}/{total}</span>
      </div>
      <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full mb-6">
        <div className="h-full bg-indigo-600 rounded-full transition-all" style={{ width: `${((qIdx + 1) / total) * 100}%` }} />
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-6">
        <p className="text-xs uppercase tracking-wider text-gray-400 mb-2">{question!.type.replace('-', ' ')}</p>
        <p className="text-xl font-semibold mb-6 dark:text-white">{question!.prompt}</p>

        {phase === 'active' && question!.type === 'article-choice' && (
          <div className="flex gap-3 justify-center">
            {['der', 'die', 'das'].map(art => (
              <button key={art} onClick={() => checkAnswer(art)}
                className="px-6 py-3 rounded-lg bg-gray-100 dark:bg-gray-700 text-lg font-medium hover:bg-indigo-100 dark:hover:bg-indigo-900 dark:text-white transition-colors">
                {art}
              </button>
            ))}
          </div>
        )}

        {phase === 'active' && question!.type === 'fill-blank' && question!.options && (
          <div className="flex flex-wrap gap-2 justify-center">
            {question!.options.map((opt: string) => (
              <button key={opt} onClick={() => checkAnswer(opt)}
                className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-gray-700 font-medium hover:bg-indigo-100 dark:hover:bg-indigo-900 dark:text-white transition-colors">
                {opt}
              </button>
            ))}
          </div>
        )}

        {phase === 'active' && question!.type === 'conjugation' && (
          <div className="flex gap-2 justify-center">
            {question!.options ? (
              question!.options.map((opt: string) => (
                <button key={opt} onClick={() => checkAnswer(opt)}
                  className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-gray-700 font-medium hover:bg-indigo-100 dark:hover:bg-indigo-900 dark:text-white transition-colors">
                  {opt}
                </button>
              ))
            ) : (
              <form onSubmit={e => { e.preventDefault(); checkAnswer(userAnswer.trim()); }} className="flex gap-2">
                <input value={userAnswer} onChange={e => setUserAnswer(e.target.value)}
                  className="px-3 py-2 border rounded-md dark:bg-gray-700 dark:text-white dark:border-gray-600"
                  placeholder="Type answer..." autoFocus />
                <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded-md">Check</button>
              </form>
            )}
          </div>
        )}

        {phase === 'active' && question!.type === 'sentence-builder' && question!.options && (
          <div>
            <div className="min-h-[48px] border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-3 mb-4 flex flex-wrap gap-2">
              {sentenceWords.map((w: string, i: number) => (
                <button key={i} onClick={() => setSentenceWords(ws => ws.filter((_, j) => j !== i))}
                  className="px-3 py-1 bg-indigo-100 dark:bg-indigo-900 text-indigo-800 dark:text-indigo-200 rounded text-sm font-medium">
                  {w}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 justify-center mb-4">
              {question!.options.filter((w: string) => !/^[?.!,;:]$/.test(w) && !sentenceWords.includes(w) || sentenceWords.filter((x: string) => x === w).length < question!.options!.filter((x: string) => x === w).length)
                .map((w: string, i: number) => (
                  <button key={i} onClick={() => setSentenceWords(ws => [...ws, w])}
                    className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 rounded text-sm font-medium dark:text-white hover:bg-gray-200 dark:hover:bg-gray-600">
                    {w}
                  </button>
                ))}
            </div>
            <button onClick={() => checkAnswer(sentenceWords.join(' '))}
              disabled={sentenceWords.length === 0}
              className="w-full py-2 bg-indigo-600 text-white rounded-md disabled:opacity-50">
              Check Answer
            </button>
          </div>
        )}

        {phase === 'feedback' && (
          <div className="text-center">
            <p className={`text-lg font-bold mb-2 ${isCorrect ? 'text-green-600' : 'text-red-600'}`}>
              {isCorrect ? '✅ Correct!' : '❌ Incorrect'}
            </p>
            {!isCorrect && (
              <p className="text-gray-600 dark:text-gray-400 mb-2">
                Answer: <span className="font-medium dark:text-white">
                  {Array.isArray(question!.answer) ? question!.answer[0] : question!.answer}
                </span>
              </p>
            )}
            {question!.explanation && (
              <p className="text-sm text-gray-500 dark:text-gray-400 italic mb-4">{question!.explanation}</p>
            )}
            <button onClick={next}
              className="px-6 py-2 bg-indigo-600 text-white rounded-md">
              {qIdx + 1 >= total ? 'Finish' : 'Next'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
