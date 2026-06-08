import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useVocabularyBank } from '../hooks/useVocabularyBank';
import { useSpacedRepetition } from '../hooks/useSpacedRepetition';
import { useTTS } from '../hooks/useTTS';
import { saveActivityScore } from '../services/activity-scores';

type Tab = 'all' | 'new' | 'learning' | 'mastered';
type Mode = 'list' | 'practice';

const MASTERY_LABELS = ['New', 'Seen', 'Familiar', 'Mastered'] as const;
const MASTERY_DOTS = ['○○○', '●○○', '●●○', '●●●'];

export default function VocabularyPage() {
  const { vocabulary, loading, updateWord } = useVocabularyBank();
  const { speak } = useTTS();
  const { getDueWords } = useSpacedRepetition();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('all');
  const [mode, setMode] = useState<Mode>('list');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [flashcardIdx, setFlashcardIdx] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<{opt: string; correct: boolean} | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const scoreSavedRef = useRef(false);

  const dueCount = getDueWords().length;

  const topics = useMemo(() => {
    const set = new Set(vocabulary.map(w => w.topic).filter(Boolean));
    return ['all', ...Array.from(set).sort()] as string[];
  }, [vocabulary]);

  const levels = useMemo(() => {
    const set = new Set(vocabulary.map(w => w.level).filter(Boolean));
    return ['all', ...Array.from(set).sort()] as string[];
  }, [vocabulary]);

  const filtered = useMemo(() => {
    let list = vocabulary;
    if (tab === 'new') list = list.filter(w => w.mastery === 0);
    else if (tab === 'learning') list = list.filter(w => w.mastery === 1 || w.mastery === 2);
    else if (tab === 'mastered') list = list.filter(w => w.mastery === 3);
    if (topicFilter !== 'all') list = list.filter(w => w.topic === topicFilter);
    if (levelFilter !== 'all') list = list.filter(w => w.level === levelFilter);
    return [...list].sort((a, b) => a.mastery - b.mastery || a.german.localeCompare(b.german));
  }, [vocabulary, tab, topicFilter, levelFilter]);

  const practiceWords = useMemo(() =>
    vocabulary.filter(w => w.mastery < 3 && w.english && w.english.toLowerCase() !== w.german.toLowerCase().replace(/\.$/, '')
      && (topicFilter === 'all' || w.topic === topicFilter)
      && (levelFilter === 'all' || w.level === levelFilter)
    ).sort(() => Math.random() - 0.5).slice(0, 10),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, topicFilter, levelFilter]
  );

  const handlePracticeAnswer = useCallback((correct: boolean) => {
    const word = practiceWords[flashcardIdx];
    if (!word) return;
    if (correct) setCorrectCount(c => c + 1);
    const newMastery = correct
      ? Math.min(3, word.mastery + 1) as 0|1|2|3
      : Math.max(0, word.mastery - 1) as 0|1|2|3;
    updateWord(word.german, {
      mastery: newMastery,
      timesReviewed: word.timesReviewed + 1,
      lastReviewed: new Date().toISOString(),
    });
    setRevealed(false);
    setFlashcardIdx(i => i + 1);
  }, [practiceWords, flashcardIdx, updateWord]);

  // Loading/empty states handled in main JSX below (cannot early-return before hooks)

  const practiceOptions = useMemo(() => {
    const c = practiceWords[flashcardIdx];
    if (!c) return [];
    const others = practiceWords.filter(w => w.german !== c.german && w.english);
    const wrong = [...others].sort(() => Math.random() - 0.5).slice(0, 3).map(w => w.english || w.german);
    const correct = c.english || c.german;
    return [correct, ...wrong].sort(() => Math.random() - 0.5);
  }, [flashcardIdx, practiceWords]);

  const listenOptions = useMemo(() => {
    const c = practiceWords[flashcardIdx];
    if (!c) return [];
    const others = practiceWords.filter(w => w.german !== c.german);
    const wrong = [...others].sort(() => Math.random() - 0.5).slice(0, 3).map(w => w.german);
    return [c.german, ...wrong].sort(() => Math.random() - 0.5);
  }, [flashcardIdx, practiceWords]);

  // Auto-play audio for listen-and-pick game type
  const lastSpokenIdx = useRef(-1);
  useEffect(() => {
    if (mode === 'practice') {
      const gameType = flashcardIdx % 3;
      const current = practiceWords[flashcardIdx];
      if (gameType === 2 && current && lastSpokenIdx.current !== flashcardIdx) {
        lastSpokenIdx.current = flashcardIdx;
        speak(current.german);
      }
    }
  }, [flashcardIdx, mode, practiceWords, speak]);
  if (mode === 'practice') {
    const current = practiceWords[flashcardIdx];
    if (!current) {
      if (!scoreSavedRef.current) {
        scoreSavedRef.current = true;
        saveActivityScore('vocabulary', correctCount, practiceWords.length, { wordsReviewed: practiceWords.length, mode: 'rotating' });
      }
      return (
        <div className="text-center py-16">
          <p className="text-xl mb-4 dark:text-white">Practice complete! 🎉</p>
          <button onClick={() => { if (selectedAnswer) return; setMode('list'); setFlashcardIdx(0); setCorrectCount(0); scoreSavedRef.current = false; }}
            className="px-4 py-2 bg-indigo-600 text-white rounded-md">
            Back to List
          </button>
        </div>
      );
    }

    // Rotate game types based on index
    const gameType = flashcardIdx % 3; // 0=multiple-choice, 1=type-answer, 2=listen-pick

    return (
      <div className="max-w-md mx-auto py-8 text-center">
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
          {flashcardIdx + 1} / {practiceWords.length}
        </p>

        {/* Game Type 0: Multiple Choice - "What does X mean?" */}
        {gameType === 0 && (
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-6 mb-4">
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">What does this word mean?</p>
            <p className="text-3xl font-bold mb-6 dark:text-white">{current.german}</p>
            <button onClick={() => speak(current.german)} className="text-indigo-600 text-sm mb-6 hover:underline block mx-auto">🔊 Listen</button>
            <div className="grid grid-cols-1 gap-3">
              {practiceOptions.map((opt, i) => (
                <button key={i} onClick={() => {
                  if (selectedAnswer) return;
                  const correct = opt === (current.english || current.german);
                  setSelectedAnswer({ opt, correct });
                  
                }} className={`w-full px-4 py-3 rounded-lg border text-left dark:text-white transition ${selectedAnswer?.opt === opt ? (selectedAnswer.correct ? 'bg-green-100 border-green-500 dark:bg-green-900/40' : 'bg-red-100 border-red-500 dark:bg-red-900/40') : selectedAnswer && opt === (current.english || current.german) ? 'bg-green-100 border-green-500 dark:bg-green-900/40' : 'border-gray-200 dark:border-gray-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/30'}`}>
                  {opt}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Game Type 1: Type the translation */}
        {gameType === 1 && (
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-6 mb-4">
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">Type the English translation:</p>
            <p className="text-3xl font-bold mb-6 dark:text-white">{current.german}</p>
            <button onClick={() => speak(current.german)} className="text-indigo-600 text-sm mb-4 hover:underline block mx-auto">🔊 Listen</button>
            {!revealed ? (
              <form onSubmit={e => {
                e.preventDefault();
                const input = (document.getElementById("vocab-answer") as HTMLInputElement)?.value || "";
                const correct = input.trim().toLowerCase() === (current.english || "").trim().toLowerCase();
                setSelectedAnswer({ opt: input, correct });
                setRevealed(true);
              }} className="flex gap-2">
                <input type="text" id="vocab-answer" autoFocus className="flex-1 px-3 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white" placeholder="Type translation..." />
                <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded-lg">Check</button>
              </form>
            ) : (
              <div>
                <p className="text-sm text-gray-500 mb-1">Your answer: <span className="font-medium dark:text-white">{selectedAnswer?.opt || ""}</span></p>
                <p className="text-sm text-gray-500 mb-1">Correct answer: <span className="font-bold text-green-700 dark:text-green-400">{current.english || "(unknown)"}</span></p>
              </div>
            )}
          </div>
        )}

        {/* Game Type 2: Listen and pick the word */}
        {gameType === 2 && (
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-6 mb-4">
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">Listen and pick the correct word:</p>
            <button onClick={() => speak(current.german)} className="text-4xl mb-6 block mx-auto hover:scale-110 transition">🔊</button>
            <div className="grid grid-cols-2 gap-3">
              {listenOptions.map((word, i) => (
                <button key={i} onClick={() => {
                  if (selectedAnswer) return;
                  const correct = word === current.german;
                  setSelectedAnswer({ opt: word, correct });
                  
                }} className={`px-4 py-3 rounded-lg border dark:text-white font-medium transition ${selectedAnswer?.opt === word ? (selectedAnswer.correct ? 'bg-green-100 border-green-500' : 'bg-red-100 border-red-500') : selectedAnswer && word === current.german ? 'bg-green-100 border-green-500' : 'border-gray-200 dark:border-gray-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/30'}`}>
                  {word}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Answer feedback banner */}
        {selectedAnswer && (
          <>
            <div className={`rounded-lg p-3 mb-2 text-center font-medium ${selectedAnswer.correct ? "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300" : "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300"}`}>
              {selectedAnswer.correct ? "✅ Correct!" : `❌ Wrong — answer: ${current.english || current.german}`}
            </div>
            {current.context && (
              <div className="rounded-lg p-3 mb-2 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-700">
                <p className="text-sm font-medium text-blue-800 dark:text-blue-200 mb-1">📖 Example:</p>
                <p className="text-base text-blue-900 dark:text-blue-100 italic">{current.context}</p>
                {current.contextTranslation && <p className="text-sm text-blue-600 dark:text-blue-300 mt-1">{current.contextTranslation}</p>}
              </div>
            )}
          </>
        )}
        <div className="flex gap-4 justify-center mt-4">
          {selectedAnswer ? (
            <button onClick={() => { handlePracticeAnswer(selectedAnswer.correct); setSelectedAnswer(null); setRevealed(false); }}
              className="px-6 py-2 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700">Next →</button>
          ) : (
            <>
              <button onClick={() => { setSelectedAnswer(null); setRevealed(false); setFlashcardIdx(i => i + 1); }}
                className="text-sm text-indigo-500 hover:underline">Skip</button>
              <button onClick={() => { setMode('list'); setFlashcardIdx(0); }}
                className="text-sm text-gray-500 hover:underline">Cancel</button>
            </>
          )}
        </div>
      </div>
    );
  }

  if (loading && vocabulary.length === 0) return <div className="text-center py-16 text-gray-500 dark:text-gray-400"><p className="text-xl mb-2">Loading vocabulary...</p></div>;
  if (vocabulary.length === 0) return <div className="text-center py-16 text-gray-500 dark:text-gray-400"><p className="text-xl mb-2">No vocabulary yet</p><p>Complete speaking sessions to accumulate words here.</p></div>;

  return (
    <div>
      {dueCount > 0 && (
        <button onClick={() => navigate('/review')}
          className="w-full mb-4 px-4 py-3 bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-700 rounded-lg text-indigo-700 dark:text-indigo-300 font-medium text-sm hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition">
          📝 {dueCount} word{dueCount !== 1 ? 's' : ''} due for review → Start Review
        </button>
      )}

      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold dark:text-white">Vocabulary ({vocabulary.length})</h2>
        <button onClick={() => { if (selectedAnswer) return; setMode('practice'); setFlashcardIdx(0); setRevealed(false); }}
          className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700"
          disabled={vocabulary.filter(w => w.mastery < 3).length === 0}>
          Practice
        </button>
      </div>

      <div className="flex gap-1 mb-4">
        {(['all', 'new', 'learning', 'mastered'] as Tab[]).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded-md text-sm font-medium capitalize ${
              tab === t ? 'bg-indigo-600 text-white' : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
            }`}>
            {t}
          </button>
        ))}
      </div>

      <div className="flex gap-3 mb-4 flex-wrap">
        <select value={topicFilter} onChange={e => setTopicFilter(e.target.value)}
          className="px-3 py-1.5 rounded-md border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white text-sm">
          {topics.map(t => <option key={t} value={t}>{t === 'all' ? '📂 All Topics' : t}</option>)}
        </select>
        <select value={levelFilter} onChange={e => setLevelFilter(e.target.value)}
          className="px-3 py-1.5 rounded-md border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white text-sm">
          {levels.map(l => <option key={l} value={l}>{l === 'all' ? '📊 All Levels' : l}</option>)}
        </select>
        <span className="text-sm text-gray-500 dark:text-gray-400 self-center">{filtered.length} words</span>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 dark:bg-gray-700">
            <tr>
              <th className="px-4 py-2 text-left dark:text-gray-200">German</th>
              <th className="px-4 py-2 text-left dark:text-gray-200">English</th>
              <th className="px-4 py-2 text-left dark:text-gray-200">Mastery</th>
              <th className="px-4 py-2 text-right dark:text-gray-200">Reviewed</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((w, i) => (
              <tr key={i} onClick={() => speak(w.german)}
                className="border-t border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750 cursor-pointer">
                <td className="px-4 py-2 font-medium dark:text-white">{w.german}</td>
                <td className="px-4 py-2 text-gray-600 dark:text-gray-400">{w.english || '?'}</td>
                <td className="px-4 py-2">
                  <span className="text-xs" title={MASTERY_LABELS[w.mastery]}>{MASTERY_DOTS[w.mastery]}</span>
                </td>
                <td className="px-4 py-2 text-right text-gray-500">{w.timesReviewed}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="text-center py-6 text-gray-400">No words in this category.</p>
        )}
      </div>
    </div>
  );
}
