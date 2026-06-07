import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSpacedRepetition } from '../hooks/useSpacedRepetition';
import { useVocabularyBank } from '../hooks/useVocabularyBank';
import { useTTS } from '../hooks/useTTS';

export default function ReviewSession() {
  const navigate = useNavigate();
  const { rateSRS, getDueWords, ensureCard } = useSpacedRepetition();
  const { vocabulary } = useVocabularyBank();
  const { speak } = useTTS();

  const [dueWords] = useState<string[]>(() => getDueWords());
  const [currentIdx, setCurrentIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [xpEarned, setXpEarned] = useState(0);

  const vocabMap = useMemo(() => {
    const m = new Map<string, typeof vocabulary[0]>();
    vocabulary.forEach(w => m.set(w.german.toLowerCase(), w));
    return m;
  }, [vocabulary]);

  // Ensure all due words have SRS cards
  useEffect(() => {
    dueWords.forEach(w => ensureCard(w));
  }, [dueWords, ensureCard]);

  const current = dueWords[currentIdx];
  const currentVocab = current ? vocabMap.get(current.toLowerCase()) : undefined;

  const handleRate = (rating: number) => {
    if (!current) return;
    rateSRS(current, rating);
    setXpEarned(prev => prev + 1);
    setRevealed(false);
    setCurrentIdx(i => i + 1);
  };

  if (dueWords.length === 0) {
    return (
      <div className="text-center py-16">
        <p className="text-2xl mb-2 dark:text-white">🎉 No words due!</p>
        <p className="text-gray-500 dark:text-gray-400 mb-6">Check back later for reviews.</p>
        <button onClick={() => navigate('/vocabulary')}
          className="px-4 py-2 bg-indigo-600 text-white rounded-md">Back to Vocabulary</button>
      </div>
    );
  }

  if (currentIdx >= dueWords.length) {
    return (
      <div className="text-center py-16">
        <p className="text-2xl mb-2 dark:text-white">✅ Session Complete!</p>
        <p className="text-lg text-gray-600 dark:text-gray-400 mb-2">
          Reviewed {dueWords.length} words
        </p>
        <p className="text-indigo-600 font-bold mb-6">⭐ +{xpEarned} XP earned</p>
        <button onClick={() => navigate('/vocabulary')}
          className="px-4 py-2 bg-indigo-600 text-white rounded-md">Done</button>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto py-8">
      {/* Progress bar */}
      <div className="mb-6">
        <div className="flex justify-between text-sm text-gray-500 dark:text-gray-400 mb-1">
          <span>{currentIdx + 1} / {dueWords.length}</span>
          <span>⭐ {xpEarned} XP</span>
        </div>
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
          <div className="bg-indigo-600 h-2 rounded-full transition-all"
            style={{ width: `${(currentIdx / dueWords.length) * 100}%` }} />
        </div>
      </div>

      {/* Flashcard */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-8 text-center mb-6 min-h-[250px] flex flex-col justify-center">
        <p className="text-3xl font-bold dark:text-white mb-4">{current}</p>
        <button onClick={() => speak(current)}
          className="text-indigo-600 hover:underline text-sm mb-4">🔊 Listen</button>

        {revealed && currentVocab && (
          <div className="mt-4 space-y-2">
            <p className="text-xl text-green-700 dark:text-green-400">{currentVocab.english || '—'}</p>
            {currentVocab.contentId && (
              <p className="text-xs text-gray-400">from content: {currentVocab.contentId}</p>
            )}
          </div>
        )}

        {!revealed && (
          <button onClick={() => setRevealed(true)}
            className="mt-4 px-6 py-2 bg-gray-200 dark:bg-gray-700 rounded-md text-sm dark:text-white">
            Show Answer
          </button>
        )}
      </div>

      {/* Rating buttons */}
      {revealed && (
        <div className="grid grid-cols-4 gap-2">
          <button onClick={() => handleRate(1)}
            className="py-3 bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300 rounded-lg text-sm font-medium">
            Again<br /><span className="text-xs">1min</span>
          </button>
          <button onClick={() => handleRate(2)}
            className="py-3 bg-orange-100 dark:bg-orange-900 text-orange-700 dark:text-orange-300 rounded-lg text-sm font-medium">
            Hard<br /><span className="text-xs">10min</span>
          </button>
          <button onClick={() => handleRate(3)}
            className="py-3 bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 rounded-lg text-sm font-medium">
            Good<br /><span className="text-xs">1day</span>
          </button>
          <button onClick={() => handleRate(4)}
            className="py-3 bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded-lg text-sm font-medium">
            Easy<br /><span className="text-xs">4days</span>
          </button>
        </div>
      )}
    </div>
  );
}
