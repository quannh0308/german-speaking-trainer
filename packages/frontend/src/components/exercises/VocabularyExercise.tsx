import type { Exercise } from '../../services/api-provider';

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
        return `${base} border-success bg-success/20 text-success-soft`;
      }
      if (option === selectedAnswer && option !== exercise.correctAnswer) {
        return `${base} border-danger bg-danger/20 text-danger-soft`;
      }
      return `${base} border-border-strong bg-gray-900 text-fg-subtle`;
    }

    // Normal selection state (no feedback)
    if (selectedAnswer === option) {
      return `${base} border-accent bg-accent/20 text-accent-fg`;
    }

    return `${base} border-border-strong bg-gray-900 text-fg-subtle hover:border-border-strong hover:bg-gray-800`;
  }

  return (
    <div className="rounded-lg bg-gray-800 border border-border-strong p-6">
      {/* Exercise type badge */}
      <div className="flex items-center gap-2 mb-4">
        <span className="text-xs font-medium text-accent bg-accent/10 px-2 py-0.5 rounded">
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
              ? 'text-success'
              : 'text-danger'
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
