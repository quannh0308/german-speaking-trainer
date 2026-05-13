import type { Exercise } from '../../services/exercises-api';

export interface FillBlankExerciseProps {
  exercise: Exercise;
  selectedAnswer: string | null;
  onAnswer: (answer: string) => void;
  showFeedback?: boolean;
  onConfirm?: () => void;
}

/**
 * FillBlankExercise — fill-in-the-blank component.
 * Displays a German sentence with a blank (___) highlighted and provides
 * a text input for the user to type the missing word.
 * Supports immediate feedback highlighting (green = correct, red = incorrect).
 */
export default function FillBlankExercise({
  exercise,
  selectedAnswer,
  onAnswer,
  showFeedback = false,
  onConfirm,
}: FillBlankExerciseProps) {
  const hasAnswered = selectedAnswer !== null && selectedAnswer !== '';
  const isCorrect =
    hasAnswered &&
    selectedAnswer.trim().toLowerCase() === exercise.correctAnswer.trim().toLowerCase();

  /**
   * Render the sentence with the blank highlighted.
   * The question contains "___" as the blank placeholder.
   */
  function renderSentence() {
    const parts = exercise.question.split('___');

    if (parts.length < 2) {
      // No blank found — render the question as-is
      return <p className="text-white text-lg mb-5">{exercise.question}</p>;
    }

    return (
      <p className="text-white text-lg mb-5 leading-relaxed">
        {parts[0]}
        <span
          className="inline-block mx-1 px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-500/50 text-indigo-300 font-mono min-w-[4rem] text-center"
          aria-label="blank"
        >
          {showFeedback && hasAnswered ? (
            <span className={isCorrect ? 'text-green-300' : 'text-red-300'}>
              {selectedAnswer}
            </span>
          ) : selectedAnswer ? (
            selectedAnswer
          ) : (
            '___'
          )}
        </span>
        {parts.slice(1).join('___')}
      </p>
    );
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

  return (
    <div className="rounded-lg bg-gray-800 border border-gray-700 p-6">
      {/* Exercise type badge */}
      <div className="flex items-center gap-2 mb-4">
        <span className="text-xs font-medium text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded">
          Fill in the Blank
        </span>
      </div>

      {/* Sentence with highlighted blank */}
      {renderSentence()}

      {/* Text input for the answer */}
      <input
        type="text"
        value={selectedAnswer ?? ''}
        onChange={(e) => onAnswer(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && selectedAnswer && !showFeedback && onConfirm) {
            onConfirm();
          }
        }}
        placeholder="Type the missing word…"
        disabled={showFeedback && hasAnswered}
        aria-label="Fill in the blank answer"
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
