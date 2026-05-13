import { useTTS } from '../../hooks/useTTS';
import type { Exercise } from '../../services/exercises-api';

export interface ListeningExerciseProps {
  exercise: Exercise;
  selectedAnswer: string | null;
  onAnswer: (answer: string) => void;
  showFeedback?: boolean;
  onConfirm?: () => void;
}

/**
 * ListeningExercise — listening comprehension component.
 * Plays TTS audio of a German word/phrase and the user types what they heard.
 * Uses the useTTS hook to speak the correctAnswer (the German text).
 * Supports immediate feedback highlighting (green = correct, red = incorrect).
 */
export default function ListeningExercise({
  exercise,
  selectedAnswer,
  onAnswer,
  showFeedback = false,
  onConfirm,
}: ListeningExerciseProps) {
  const { speak, replay, loading, playing, error } = useTTS();

  const hasAnswered = selectedAnswer !== null && selectedAnswer !== '';
  const isCorrect =
    hasAnswered &&
    selectedAnswer.trim().toLowerCase() === exercise.correctAnswer.trim().toLowerCase();

  function handlePlayAudio() {
    // Speak the correct answer (the German text the user should hear)
    speak(exercise.correctAnswer);
  }

  function handleReplay() {
    replay();
  }

  function getInputClasses(): string {
    const base =
      'w-full rounded-lg border px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-1 transition-colors';

    if (showFeedback && hasAnswered) {
      if (isCorrect) {
        return `${base} border-green-500 bg-green-600/10 focus:border-green-500 focus:ring-green-500`;
      }
      return `${base} border-red-500 bg-red-600/10 focus:border-red-500 focus:ring-red-500`;
    }

    return `${base} border-gray-600 bg-gray-900 focus:border-indigo-500 focus:ring-indigo-500`;
  }

  function getPlayButtonClasses(): string {
    const base =
      'flex items-center gap-2 rounded-lg px-4 py-2 text-sm transition-colors';

    if (playing) {
      return `${base} bg-indigo-600 text-white`;
    }
    if (loading) {
      return `${base} bg-gray-700 text-gray-400 cursor-wait`;
    }
    return `${base} bg-gray-700 text-gray-300 hover:bg-gray-600`;
  }

  return (
    <div className="rounded-lg bg-gray-800 border border-gray-700 p-6">
      {/* Exercise type badge */}
      <div className="flex items-center gap-2 mb-4">
        <span className="text-xs font-medium text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded">
          Listening
        </span>
      </div>

      {/* Question / instruction text */}
      <p className="text-white text-lg mb-4">{exercise.question}</p>

      {/* Play Audio button */}
      <div className="flex items-center gap-2 mb-5">
        <button
          type="button"
          onClick={handlePlayAudio}
          disabled={loading}
          aria-label="Play audio"
          className={getPlayButtonClasses()}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
          <span>{loading ? 'Loading…' : playing ? 'Playing…' : 'Play Audio'}</span>
        </button>

        {/* Replay button — only shown after first play */}
        {!loading && !playing && (
          <button
            type="button"
            onClick={handleReplay}
            aria-label="Replay audio"
            className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-gray-400 hover:text-gray-200 hover:bg-gray-700 transition-colors"
          >
            <ReplayIcon />
            <span>Replay</span>
          </button>
        )}
      </div>

      {/* TTS error message */}
      {error && (
        <p className="text-red-400 text-xs mb-3">{error}</p>
      )}

      {/* Text input for the user's answer */}
      <input
        type="text"
        value={selectedAnswer ?? ''}
        onChange={(e) => onAnswer(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && selectedAnswer && !showFeedback && onConfirm) {
            onConfirm();
          }
        }}
        placeholder="Type what you heard…"
        disabled={showFeedback && hasAnswered}
        aria-label="Type what you heard"
        className={getInputClasses()}
      />

      {/* Check button for confirming answer */}
      {!showFeedback && selectedAnswer && onConfirm && (
        <button
          type="button"
          onClick={onConfirm}
          className="mt-3 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors"
        >
          Check
        </button>
      )}

      {/* Feedback message */}
      {showFeedback && hasAnswered && (
        <p
          className={`mt-4 text-sm font-medium ${
            isCorrect ? 'text-green-400' : 'text-red-400'
          }`}
        >
          {isCorrect
            ? '✓ Correct!'
            : `✗ Incorrect — the answer is "${exercise.correctAnswer}"`}
        </p>
      )}
    </div>
  );
}

// --- Icons ---

function PlayIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      className="w-4 h-4"
      aria-hidden="true"
    >
      <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      className="w-4 h-4"
      aria-hidden="true"
    >
      <path d="M5.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75A.75.75 0 007.25 3h-1.5zM12.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75a.75.75 0 00-.75-.75h-1.5z" />
    </svg>
  );
}

function ReplayIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      className="w-3.5 h-3.5"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M15.312 11.424a5.5 5.5 0 01-9.201 2.466l-.312-.311h2.433a.75.75 0 000-1.5H4.598a.75.75 0 00-.75.75v3.634a.75.75 0 001.5 0v-2.033l.312.311a7 7 0 0011.712-3.138.75.75 0 00-1.449-.39zm-1.873-7.263a7 7 0 00-11.712 3.138.75.75 0 001.449.39 5.5 5.5 0 019.201-2.466l.312.311H10.256a.75.75 0 000 1.5h3.634a.75.75 0 00.75-.75V2.65a.75.75 0 00-1.5 0v2.033l-.312-.311a6.97 6.97 0 00-.389-.211z"
        clipRule="evenodd"
      />
    </svg>
  );
}
