import { useState, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useStreak } from '../hooks/useStreak';
import { useXP } from '../hooks/useXP';
import { useDrillProgress } from '../hooks/useDrillProgress';
import type { GrammarDrill } from '@german-trainer/shared';
import { saveActivityScore } from '../services/activity-scores';

const grammarFiles = import.meta.glob<{ default: GrammarDrill }>(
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
        <p className="text-xl text-fg-subtle ">Drill not found</p>
        <button onClick={() => navigate('/grammar')} className="mt-4 text-accent hover:underline">
          Back to Grammar
        </button>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="max-w-md mx-auto text-center py-12">
        <h2 className="text-2xl font-bold mb-2 ">Drill Complete!</h2>
        <p className="text-lg mb-1 ">{drill.title}</p>
        <p className="text-4xl font-bold my-6 ">{score}/{total}</p>
        <p className="text-fg-subtle  mb-6">
          {score === total ? '🎉 Perfect!' : score >= total * 0.7 ? '👍 Good job!' : '📚 Keep practicing!'}
        </p>
        <div className="flex gap-3 justify-center">
          <button onClick={() => { setQIdx(0); setScore(0); setPhase('active'); setUserAnswer(''); setSentenceWords([]); }}
            className="px-4 py-2 bg-accent text-accent-fg rounded-md">Retry</button>
          <button onClick={() => navigate('/grammar')}
            className="px-4 py-2 bg-surface-3  text-fg-muted  rounded-md">Back</button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto py-8">
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => navigate('/grammar')} className="text-sm text-fg-subtle hover:underline">← Back</button>
        <span className="text-sm text-fg-subtle ">{qIdx + 1}/{total}</span>
      </div>
      <div className="w-full h-1.5 bg-surface-3  rounded-full mb-6">
        <div className="h-full bg-accent rounded-full transition-all" style={{ width: `${((qIdx + 1) / total) * 100}%` }} />
      </div>

      <div className="bg-surface  rounded-xl shadow p-6">
        <p className="text-xs uppercase tracking-wider text-fg-subtle mb-2">{question!.type.replace('-', ' ')}</p>
        <p className="text-xl font-semibold mb-6 ">{question!.prompt}</p>

        {phase === 'active' && question!.type === 'article-choice' && (
          <div className="flex gap-3 justify-center">
            {['der', 'die', 'das'].map(art => (
              <button key={art} onClick={() => checkAnswer(art)}
                className="px-6 py-3 rounded-lg bg-surface-2  text-lg font-medium hover:bg-accent-soft   transition-colors">
                {art}
              </button>
            ))}
          </div>
        )}

        {phase === 'active' && question!.type === 'fill-blank' && question!.options && (
          <div className="flex flex-wrap gap-2 justify-center">
            {question!.options.map((opt: string) => (
              <button key={opt} onClick={() => checkAnswer(opt)}
                className="px-4 py-2 rounded-lg bg-surface-2  font-medium hover:bg-accent-soft   transition-colors">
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
                  className="px-4 py-2 rounded-lg bg-surface-2  font-medium hover:bg-accent-soft   transition-colors">
                  {opt}
                </button>
              ))
            ) : (
              <form onSubmit={e => { e.preventDefault(); checkAnswer(userAnswer.trim()); }} className="flex gap-2">
                <input value={userAnswer} onChange={e => setUserAnswer(e.target.value)}
                  className="px-3 py-2 border rounded-md   "
                  placeholder="Type answer..." autoFocus />
                <button type="submit" className="px-4 py-2 bg-accent text-accent-fg rounded-md">Check</button>
              </form>
            )}
          </div>
        )}

        {phase === 'active' && question!.type === 'sentence-builder' && question!.options && (
          <div>
            <div className="min-h-[48px] border-2 border-dashed border-border-strong  rounded-lg p-3 mb-4 flex flex-wrap gap-2">
              {sentenceWords.map((w: string, i: number) => (
                <button key={i} onClick={() => setSentenceWords(ws => ws.filter((_, j) => j !== i))}
                  className="px-3 py-1 bg-accent-soft  text-accent-strong  rounded text-sm font-medium">
                  {w}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 justify-center mb-4">
              {question!.options.filter((w: string) => !/^[?.!,;:]$/.test(w) && !sentenceWords.includes(w) || sentenceWords.filter((x: string) => x === w).length < question!.options!.filter((x: string) => x === w).length)
                .map((w: string, i: number) => (
                  <button key={i} onClick={() => setSentenceWords(ws => [...ws, w])}
                    className="px-3 py-1.5 bg-surface-2  rounded text-sm font-medium  hover:bg-surface-3 ">
                    {w}
                  </button>
                ))}
            </div>
            <button onClick={() => checkAnswer(sentenceWords.join(' '))}
              disabled={sentenceWords.length === 0}
              className="w-full py-2 bg-accent text-accent-fg rounded-md disabled:opacity-50">
              Check Answer
            </button>
          </div>
        )}

        {phase === 'feedback' && (
          <div className="text-center">
            <p className={`text-lg font-bold mb-2 ${isCorrect ? 'text-success' : 'text-danger'}`}>
              {isCorrect ? '✅ Correct!' : '❌ Incorrect'}
            </p>
            {!isCorrect && (
              <p className="text-fg-muted  mb-2">
                Answer: <span className="font-medium ">
                  {Array.isArray(question!.answer) ? question!.answer[0] : question!.answer}
                </span>
              </p>
            )}
            {question!.explanation && (
              <p className="text-sm text-fg-subtle  italic mb-4">{question!.explanation}</p>
            )}
            <button onClick={next}
              className="px-6 py-2 bg-accent text-accent-fg rounded-md">
              {qIdx + 1 >= total ? 'Finish' : 'Next'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
