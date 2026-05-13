import type { Exercise } from '../../services/exercises-api';

export interface VocabularyExerciseProps {
  exercise: Exercise;
  selectedAnswer: string | null;
  onAnswer: (answer: string) => void;
  showFeedback?: boolean;
}

/**
 * VocabularyExercise — multiple choice component.
 * Displays a German word/phrase as the question and presents
 * English translation options as clickable buttons.
 * Supports immediate feedback highlighting (green = correct, red = incorrect).
 */
export default function VocabularyExercise({
  exercise,
  selectedAnswer,
  onAnswer,
  showFeedback = false,
}: VocabularyExerciseProps) {
  const options = exercise.options ?? [];

  function getOptionClasses(option: string): string {
    const base =
      'w-full text-left rounded-lg border px-4 py-3 text-sm transition-colors';

    // When feedback is shown and user has answered
    if (showFeedback && selectedAnswer) {
      if (option === exercise.correctAnswer) {
        return `${base} border-green-500 bg-green-600/20 text-green-200`;
      }
      if (option === selectedAnswer && option !== exercise.correctAnswer) {
        return `${base} border-red-500 bg-red-600/20 text-red-200`;
      }
      return `${base} border-gray-700 bg-gray-900 text-gray-500`;
    }

    // Normal selection state (no feedback)
    if (selectedAnswer === option) {
      return `${base} border-indigo-500 bg-indigo-600/20 text-white`;
    }

    return `${base} border-gray-600 bg-gray-900 text-gray-300 hover:border-gray-500 hover:bg-gray-800`;
  }

  return (
    <div className="rounded-lg bg-gray-800 border border-gray-700 p-6">
      {/* Exercise type badge */}
      <div className="flex items-center gap-2 mb-4">
        <span className="text-xs font-medium text-indigo-400 bg-indigo-400/10 px-2 py-0.5 rounded">
          Vocabulary
        </span>
      </div>

      {/* Question — German word/phrase displayed prominently */}
      <p className="text-white text-lg font-semibold mb-5">{exercise.question}</p>

      {/* Multiple choice options */}
      <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Answer options">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => onAnswer(option)}
            disabled={showFeedback && selectedAnswer !== null}
            aria-pressed={selectedAnswer === option}
            className={getOptionClasses(option)}
          >
            {option}
          </button>
        ))}
      </div>

      {/* Feedback message */}
      {showFeedback && selectedAnswer && (
        <p
          className={`mt-4 text-sm font-medium ${
            selectedAnswer === exercise.correctAnswer
              ? 'text-green-400'
              : 'text-red-400'
          }`}
        >
          {selectedAnswer === exercise.correctAnswer
            ? '✓ Correct!'
            : `✗ Incorrect — the answer is "${exercise.correctAnswer}"`}
        </p>
      )}
    </div>
  );
}
