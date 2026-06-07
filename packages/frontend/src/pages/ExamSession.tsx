import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useExamProgress, type ExamAttempt } from '../hooks/useExamProgress';
import { useTTS } from '../hooks/useTTS';
import { useRecorder } from '../hooks/useRecorder';
import { saveActivityScore } from '../services/activity-scores';
const examModules = import.meta.glob('/data/exams/*.json', { eager: true }) as Record<string, any>;
const allExams = Object.values(examModules).map((m: any) => m.default ?? m);

interface ExamQuestion {
  id: string;
  type: string;
  audioText?: string;
  question?: string;
  text?: string;
  options?: string[];
  correctAnswer?: number;
  instruction?: string;
  fields?: { label: string; key: string; placeholder: string }[];
  keywords?: string[];
  minSentences?: number;
  expectedTopics?: string[];
  exampleAnswer?: string;
  points: number;
}

interface ExamSection {
  id: string;
  name: string;
  nameEn: string;
  questions: ExamQuestion[];
}

interface ExamData {
  id: string;
  level: string;
  title: string;
  timeLimit: number;
  sections: ExamSection[];
}


type Answers = Record<string, number | string | Record<string, string>>;

function ExamSession() {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();
  const { saveAttempt } = useExamProgress();
  const { speak: speak } = useTTS();
  const { state: recState, audioBlob: audioBlob, startRecording: startRecording, stopRecording: stopRecording } = useRecorder();

  const examData = (allExams.find((e: any) => e.id === examId) ?? allExams[0]) as ExamData;
  const [activeSection, setActiveSection] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [timeLeft, setTimeLeft] = useState(examData.timeLimit * 60);
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<ExamAttempt | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (submitted) return;
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) { handleSubmit(); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [submitted]);

  const handleSubmit = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setSubmitted(true);

    let totalScore = 0;
    let totalMax = 0;
    const sectionScores = examData.sections.map(section => {
      let sectionScore = 0;
      const sectionMax = section.questions.reduce((s, q) => s + q.points, 0);
      section.questions.forEach(q => {
        if (q.type === 'listening' || q.type === 'reading') {
          if (answers[q.id] === q.correctAnswer) sectionScore += q.points;
        } else if (q.type === 'writing-form') {
          const formAnswers = (answers[q.id] as Record<string, string>) || {};
          const filled = Object.values(formAnswers).filter(v => v.trim().length > 0).length;
          sectionScore += Math.round((filled / (q.fields?.length || 1)) * q.points);
        } else if (q.type === 'writing-message') {
          const text = (answers[q.id] as string) || '';
          const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0).length;
          const keywordHits = (q.keywords || []).filter(k => text.toLowerCase().includes(k.toLowerCase())).length;
          const sentenceScore = Math.min(sentences / (q.minSentences || 3), 1);
          const keywordScore = Math.min(keywordHits / 3, 1);
          sectionScore += Math.round(((sentenceScore + keywordScore) / 2) * q.points);
        } else if (q.type === 'speaking') {
          if (answers[q.id]) sectionScore += Math.round(q.points * 0.7);
        }
      });
      totalScore += sectionScore;
      totalMax += sectionMax;
      return { id: section.id, score: sectionScore, maxScore: sectionMax };
    });

    const attempt: ExamAttempt = {
      examId: examData.id,
      score: totalScore,
      maxScore: totalMax,
      sections: sectionScores,
      completedAt: new Date().toISOString(),
      passed: (totalScore / totalMax) >= 0.6,
    };
    saveAttempt(attempt);
    saveActivityScore('exam', totalScore, totalMax, { examId: examData.id, level: examData.level, passed: attempt.passed, sections: sectionScores });
    setResult(attempt);
  }, [answers, saveAttempt]);

  const setAnswer = (qId: string, value: number | string | Record<string, string>) => {
    setAnswers(prev => ({ ...prev, [qId]: value }));
  };

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;

  if (result) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className={`text-center p-8 rounded-lg ${result!.passed ? 'bg-green-50 dark:bg-green-900/30' : 'bg-red-50 dark:bg-red-900/30'}`}>
          <div className="text-4xl mb-2">{result!.passed ? '🎉' : '📚'}</div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{result!.passed ? 'Bestanden!' : 'Nicht bestanden'}</h2>
          <p className="text-lg mt-2 text-gray-700 dark:text-gray-300">{Math.round((result!.score / result!.maxScore) * 100)}% ({result!.score}/{result!.maxScore} points)</p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">60% needed to pass</p>
        </div>

        <div className="space-y-3">
          {result!.sections.map(s => {
            const sec = examData.sections.find(x => x.id === s.id)!;
            const secPct = Math.round((s.score / s.maxScore) * 100);
            return (
              <div key={s.id} className="bg-white dark:bg-gray-800 rounded-lg p-4 flex items-center justify-between">
                <span className="font-medium text-gray-900 dark:text-white">{sec.name} ({sec.nameEn})</span>
                <span className={`font-medium ${secPct >= 60 ? 'text-green-600' : 'text-red-600'}`}>
                  {s.score}/{s.maxScore} ({secPct}%)
                </span>
              </div>
            );
          })}
        </div>

        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mt-6">Review</h3>
        {examData.sections.filter(s => s.id === 'hoeren' || s.id === 'lesen').map(section => (
          <div key={section.id} className="space-y-2">
            <h4 className="font-medium text-gray-700 dark:text-gray-300">{section.name}</h4>
            {section.questions.map(q => {
              const userAns = answers[q.id] as number | undefined;
              const correct = userAns === q.correctAnswer;
              return (
                <div key={q.id} className={`p-3 rounded ${correct ? 'bg-green-50 dark:bg-green-900/20' : 'bg-red-50 dark:bg-red-900/20'}`}>
                  <p className="text-sm text-gray-800 dark:text-gray-200">{q.question}</p>
                  <p className="text-xs mt-1">
                    {correct ? '✅' : '❌'} Your answer: {q.options?.[userAns ?? -1] || 'Not answered'}
                    {!correct && <span className="ml-2 text-green-700 dark:text-green-400">Correct: {q.options?.[q.correctAnswer!]}</span>}
                  </p>
                </div>
              );
            })}
          </div>
        ))}

        <button onClick={() => navigate('/exams')} className="w-full py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700">
          Back to Exams
        </button>
      </div>
    );
  }

  const section = examData.sections[activeSection];

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Timer */}
      <div className={`flex items-center justify-between p-3 rounded-lg ${timeLeft < 300 ? 'bg-red-100 dark:bg-red-900/30' : 'bg-gray-100 dark:bg-gray-800'}`}>
        <span className="font-bold text-gray-900 dark:text-white">⏱ {formatTime(timeLeft)}</span>
        <span className="text-sm text-gray-600 dark:text-gray-400">{examData.title}</span>
      </div>

      {/* Section tabs */}
      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
        {examData.sections.map((s, i) => (
          <button
            key={s.id}
            onClick={() => setActiveSection(i)}
            className={`flex-1 px-3 py-2 rounded text-sm font-medium transition-colors ${
              i === activeSection ? 'bg-white dark:bg-gray-700 text-indigo-700 dark:text-indigo-300 shadow-sm' : 'text-gray-600 dark:text-gray-400'
            }`}
          >
            {s.name}
          </button>
        ))}
      </div>

      {/* Questions */}
      <div className="space-y-6">
        {section.questions.map((q, qi) => (
          <div key={q.id} className="bg-white dark:bg-gray-800 rounded-lg p-5 shadow-sm">
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">Frage {qi + 1} / {section.questions.length} — {q.points} Punkte</p>

            {q.type === 'listening' && (
              <>
                <button onClick={() => speak(q.audioText!)} className="mb-3 px-3 py-1.5 bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 rounded text-sm">
                  🔊 Audio abspielen
                </button>
                <p className="font-medium text-gray-900 dark:text-white mb-3">{q.question}</p>
                <div className="space-y-2">
                  {q.options!.map((opt, oi) => (
                    <label key={oi} className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer border ${
                      answers[q.id] === oi ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/30' : 'border-gray-200 dark:border-gray-700'
                    }`}>
                      <input type="radio" name={q.id} checked={answers[q.id] === oi} onChange={() => setAnswer(q.id, oi)} className="text-indigo-600" />
                      <span className="text-gray-800 dark:text-gray-200">{opt}</span>
                    </label>
                  ))}
                </div>
              </>
            )}

            {q.type === 'reading' && (
              <>
                <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded mb-3 text-sm text-gray-800 dark:text-gray-200 italic">{q.text}</div>
                <p className="font-medium text-gray-900 dark:text-white mb-3">{q.question}</p>
                <div className="space-y-2">
                  {q.options!.map((opt, oi) => (
                    <label key={oi} className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer border ${
                      answers[q.id] === oi ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/30' : 'border-gray-200 dark:border-gray-700'
                    }`}>
                      <input type="radio" name={q.id} checked={answers[q.id] === oi} onChange={() => setAnswer(q.id, oi)} className="text-indigo-600" />
                      <span className="text-gray-800 dark:text-gray-200">{opt}</span>
                    </label>
                  ))}
                </div>
              </>
            )}

            {q.type === 'writing-form' && (
              <>
                <p className="font-medium text-gray-900 dark:text-white mb-3">{q.instruction}</p>
                <div className="space-y-3">
                  {q.fields!.map(f => (
                    <div key={f.key}>
                      <label className="block text-sm text-gray-600 dark:text-gray-400 mb-1">{f.label}</label>
                      <input
                        type="text"
                        placeholder={f.placeholder}
                        value={((answers[q.id] as Record<string, string>) || {})[f.key] || ''}
                        onChange={e => {
                          const prev = (answers[q.id] as Record<string, string>) || {};
                          setAnswer(q.id, { ...prev, [f.key]: e.target.value });
                        }}
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                  ))}
                </div>
              </>
            )}

            {q.type === 'writing-message' && (
              <>
                <p className="font-medium text-gray-900 dark:text-white mb-3">{q.instruction}</p>
                <textarea
                  rows={5}
                  placeholder="Schreiben Sie hier..."
                  value={(answers[q.id] as string) || ''}
                  onChange={e => setAnswer(q.id, e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </>
            )}

            {q.type === 'speaking' && (
              <>
                <p className="font-medium text-gray-900 dark:text-white mb-2">{q.instruction}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">Beispiel: {q.exampleAnswer}</p>
                <div className="flex items-center gap-3">
                  {recState === 'recording' ? (
                    <button onClick={stopRecording} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm">⏹ Stop</button>
                  ) : (
                    <button onClick={startRecording} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm">🎤 Record</button>
                  )}
                  {audioBlob && answers[q.id] === 'recorded' && <span className="text-sm text-green-600">✅ Recorded</span>}
                </div>
                {audioBlob && recState === 'stopped' && !answers[q.id] && (
                  <button onClick={() => setAnswer(q.id, 'recorded')} className="mt-2 text-sm text-indigo-600 underline">
                    Save this recording
                  </button>
                )}
              </>
            )}
          </div>
        ))}
      </div>

      {/* Submit */}
      <button onClick={handleSubmit} className="w-full py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700">
        Prüfung abgeben
      </button>
    </div>
  );
}

export default ExamSession;
