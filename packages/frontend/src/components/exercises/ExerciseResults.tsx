import type { Exercise, ExerciseResult } from '../../services/exercises-api';

export interface ExerciseResultsProps {
  results: ExerciseResult[];
  exercises: Exercise[];
  answers: Record<string, string>;
  onBackToContent: () => void;
}

/**
 * ExerciseResults — summary screen displayed after exercise submission.
 * Shows correct/incorrect counts, percentage score, and a list of
 * mistakes with the user's answer alongside the correct answer.
 */
export default function ExerciseResults({
  results,
  exercises,
  answers,
  onBackToContent,
}: ExerciseResultsProps) {
  const total = results.length;
  const correctCount = results.filter((r) => r.correct).length;
  const incorrectCount = total - correctCount;
  const percentage = total > 0 ? Math.round((correctCount / total) * 100) : 0;

  // Collect mistakes with exercise context
  const mistakes = results
    .filter((r) => !r.correct)
    .map((r) => {
      const exercise = exercises.find((ex) => ex.id === r.exerciseId);
      return {
        exerciseId: r.exerciseId,
        question: exercise?.question ?? 'Unknown question',
        type: exercise?.type ?? 'vocabulary',
        userAnswer: answers[r.exerciseId] ?? '—',
        correctAnswer: r.correctAnswer,
      };
    });

  return (
    <div className="p-6 max-w-2xl mx-auto">
      {/* Header */}
      <h1 className="text-xl font-bold text-white mb-6">Exercise Results</h1>

      {/* Score summary card */}
      <div className="rounded-lg bg-gray-800 border border-gray-700 p-6 mb-6">
        {/* Percentage display */}
        <div className="flex flex-col items-center mb-6">
          <div
            className={`text-5xl font-bold ${
              percentage >= 80
                ? 'text-green-400'
                : percentage >= 50
                  ? 'text-yellow-400'
                  : 'text-red-400'
            }`}
          >
            {percentage}%
          </div>
          <p className="text-gray-400 text-sm mt-1">Score</p>
        </div>

        {/* Correct / Incorrect counts */}
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col items-center rounded-lg bg-green-600/10 border border-green-700/50 p-4">
            <span className="text-2xl font-bold text-green-400">{correctCount}</span>
            <span className="text-xs text-green-300 mt-1">Correct</span>
          </div>
          <div className="flex flex-col items-center rounded-lg bg-red-600/10 border border-red-700/50 p-4">
            <span className="text-2xl font-bold text-red-400">{incorrectCount}</span>
            <span className="text-xs text-red-300 mt-1">Incorrect</span>
          </div>
        </div>
      </div>

      {/* Mistakes list */}
      {mistakes.length > 0 && (
        <div className="rounded-lg bg-gray-800 border border-gray-700 p-6 mb-6">
          <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wide mb-4">
            Review Mistakes
          </h2>
          <ul className="space-y-4">
            {mistakes.map((mistake) => (
              <li
                key={mistake.exerciseId}
                className="rounded-lg bg-gray-900 border border-gray-700 p-4"
              >
                {/* Exercise type badge */}
                <span className="text-xs font-medium text-indigo-400 bg-indigo-400/10 px-2 py-0.5 rounded">
                  {formatExerciseType(mistake.type)}
                </span>

                {/* Question */}
                <p className="text-white text-sm font-medium mt-2">{mistake.question}</p>

                {/* User answer vs correct answer */}
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                  <div className="flex items-start gap-2">
                    <span className="text-red-400 shrink-0">✗</span>
                    <div>
                      <span className="text-gray-500 text-xs block">Your answer</span>
                      <span className="text-red-300">{mistake.userAnswer}</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-green-400 shrink-0">✓</span>
                    <div>
                      <span className="text-gray-500 text-xs block">Correct answer</span>
                      <span className="text-green-300">{mistake.correctAnswer}</span>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* All correct message */}
      {mistakes.length === 0 && total > 0 && (
        <div className="rounded-lg bg-green-600/10 border border-green-700/50 p-6 mb-6 text-center">
          <p className="text-green-300 font-medium">
            🎉 Perfect score! All answers correct.
          </p>
        </div>
      )}

      {/* Back to Content button */}
      <button
        type="button"
        onClick={onBackToContent}
        className="w-full rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors"
      >
        Back to Content
      </button>
    </div>
  );
}

/** Format exercise type for display */
function formatExerciseType(type: string): string {
  switch (type) {
    case 'vocabulary':
      return 'Vocabulary';
    case 'fill-blank':
      return 'Fill in the Blank';
    case 'listening':
      return 'Listening';
    default:
      return type;
  }
}
