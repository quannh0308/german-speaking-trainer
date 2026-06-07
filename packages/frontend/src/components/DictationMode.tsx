import { useState, useCallback } from 'react';
import { computeCharDiff } from '../hooks/useCharDiff';
import type { DiffChar } from '../hooks/useCharDiff';
import { useTTS } from '../hooks/useTTS';

interface DictationModeProps {
  germanText: string;
  audioUrl?: string;
  onScore?: (pct: number) => void;
}

export default function DictationMode({ germanText, audioUrl, onScore }: DictationModeProps) {
  const [userInput, setUserInput] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [diff, setDiff] = useState<DiffChar[]>([]);
  const [score, setScore] = useState<number | null>(null);
  const { speak } = useTTS();

  const handleSubmit = useCallback(() => {
    const result = computeCharDiff(germanText, userInput);
    setDiff(result);
    const correct = result.filter(d => d.status === 'correct').length;
    const total = germanText.length;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    setScore(pct);
    setSubmitted(true);
    onScore?.(pct);
  }, [germanText, userInput, onScore]);

  const handleTryAgain = useCallback(() => {
    setUserInput('');
    setSubmitted(false);
    setDiff([]);
    setScore(null);
  }, []);

  const playAudio = useCallback((rate: number) => {
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      (audio as any).playbackRate = rate;
      audio.play().catch(() => {});
    } else if ('speechSynthesis' in window) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(germanText);
      u.lang = 'de-DE';
      u.rate = rate;
      speechSynthesis.speak(u);
    } else {
      speak(germanText);
    }
  }, [audioUrl, germanText, speak]);

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Replay buttons */}
      <div className="flex gap-2 justify-center">
        <button
          onClick={() => playAudio(1)}
          className="px-4 py-2 bg-indigo-100 text-indigo-700 rounded-lg text-sm hover:bg-indigo-200"
        >
          🔊 Replay
        </button>
        <button
          onClick={() => playAudio(0.6)}
          className="px-4 py-2 bg-purple-100 text-purple-700 rounded-lg text-sm hover:bg-purple-200"
        >
          🐢 Replay Slow
        </button>
      </div>

      {!submitted ? (
        <>
          <textarea
            value={userInput}
            onChange={e => setUserInput(e.target.value)}
            placeholder="Type what you hear..."
            className="w-full h-24 p-3 border border-gray-300 rounded-lg resize-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-lg"
            autoFocus
          />
          <button
            onClick={handleSubmit}
            disabled={!userInput.trim()}
            className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Submit
          </button>
        </>
      ) : (
        <>
          {/* Score */}
          <div className="text-center">
            <span className="text-3xl font-bold text-indigo-600">{score}%</span>
            <span className="text-gray-500 ml-2">character accuracy</span>
          </div>

          {/* Diff display */}
          <div className="bg-gray-50 rounded-lg p-4 font-mono text-lg leading-relaxed flex flex-wrap">
            {diff.map((d, i) => (
              <span
                key={i}
                className={
                  d.status === 'correct' ? 'text-green-700 bg-green-100' :
                  d.status === 'extra' ? 'text-orange-700 bg-orange-100 line-through' :
                  d.status === 'missing' ? 'text-red-700 bg-red-100 border-b-2 border-red-400' :
                  'text-red-700 bg-red-100'
                }
                title={
                  d.status === 'missing' ? `Missing: "${d.char}"` :
                  d.status === 'extra' ? `Extra: "${d.char}"` :
                  undefined
                }
              >
                {d.char === ' ' ? '\u00A0' : d.char}
              </span>
            ))}
          </div>

          {/* Legend */}
          <div className="flex gap-4 text-xs text-gray-500 justify-center">
            <span><span className="text-green-700 bg-green-100 px-1">abc</span> correct</span>
            <span><span className="text-red-700 bg-red-100 border-b-2 border-red-400 px-1">abc</span> missing</span>
            <span><span className="text-orange-700 bg-orange-100 line-through px-1">abc</span> extra</span>
          </div>

          {/* Expected text reveal */}
          <div className="bg-blue-50 rounded-lg p-3 text-center">
            <span className="text-xs uppercase text-blue-400 block mb-1">Correct text</span>
            <span className="text-blue-900 font-medium">{germanText}</span>
          </div>

          {/* Actions */}
          <div className="flex gap-3 justify-center">
            <button
              onClick={handleTryAgain}
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm hover:bg-gray-200"
            >
              🔄 Try Again
            </button>
          </div>
        </>
      )}
    </div>
  );
}
