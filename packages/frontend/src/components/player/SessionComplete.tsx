export interface SessionCompleteProps {
  /** Total score achieved across all segments */
  totalScore: number;
  /** Maximum possible score across all segments */
  totalMaxScore: number;
  /** Called when the learner wants to generate follow-up exercises */
  onGenerateExercises: () => void;
  /** Called when the learner wants to finish and return to the content library */
  onFinish: () => void;
}

/**
 * Returns the color classes based on the percentage score.
 */
function getScoreColor(percentage: number): {
  text: string;
  ring: string;
  bg: string;
} {
  if (percentage > 80) {
    return { text: 'text-green-400', ring: 'stroke-green-400', bg: 'bg-green-400/10' };
  }
  if (percentage >= 50) {
    return { text: 'text-yellow-400', ring: 'stroke-yellow-400', bg: 'bg-yellow-400/10' };
  }
  return { text: 'text-red-400', ring: 'stroke-red-400', bg: 'bg-red-400/10' };
}

/**
 * Returns a summary message based on the overall session score.
 */
function getSummaryMessage(percentage: number): string {
  if (percentage > 90) return 'Outstanding session!';
  if (percentage > 80) return 'Great session!';
  if (percentage > 70) return 'Good work!';
  if (percentage >= 50) return 'Solid effort!';
  if (percentage >= 30) return 'Keep at it!';
  return 'Practice makes perfect!';
}

/** Radius and dimensions for the circular progress ring */
const RING_RADIUS = 50;
const RING_STROKE_WIDTH = 8;
const RING_SIZE = (RING_RADIUS + RING_STROKE_WIDTH) * 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * SessionComplete is displayed when all segments in a speaking session have
 * been recorded and scored. It shows the total session score and provides
 * options to generate follow-up exercises or finish the session.
 *
 * Styled for the dark overlay background.
 */
export default function SessionComplete({
  totalScore,
  totalMaxScore,
  onGenerateExercises,
  onFinish,
}: SessionCompleteProps) {
  const percentage =
    totalMaxScore > 0 ? Math.round((totalScore / totalMaxScore) * 100) : 0;
  const colors = getScoreColor(percentage);
  const message = getSummaryMessage(percentage);

  const progress = Math.min(Math.max(percentage, 0), 100);
  const dashOffset = RING_CIRCUMFERENCE - (progress / 100) * RING_CIRCUMFERENCE;

  return (
    <div
      className="flex flex-col items-center gap-5 py-6 px-4"
      aria-label="Session complete"
      role="region"
    >
      {/* Header */}
      <h2 className="text-white text-xl font-bold">Session Complete</h2>

      {/* Circular score ring */}
      <div className={`relative rounded-full ${colors.bg} p-3`}>
        <svg
          width={RING_SIZE}
          height={RING_SIZE}
          className="transform -rotate-90"
          aria-hidden="true"
        >
          {/* Background ring */}
          <circle
            cx={RING_RADIUS + RING_STROKE_WIDTH}
            cy={RING_RADIUS + RING_STROKE_WIDTH}
            r={RING_RADIUS}
            fill="none"
            stroke="currentColor"
            strokeWidth={RING_STROKE_WIDTH}
            className="text-white/10"
          />
          {/* Progress ring */}
          <circle
            cx={RING_RADIUS + RING_STROKE_WIDTH}
            cy={RING_RADIUS + RING_STROKE_WIDTH}
            r={RING_RADIUS}
            fill="none"
            strokeWidth={RING_STROKE_WIDTH}
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
            className={`${colors.ring} transition-all duration-700 ease-out`}
          />
        </svg>

        {/* Percentage centered inside the ring */}
        <div className="absolute inset-0 flex items-center justify-center">
          <span className={`text-3xl font-bold ${colors.text}`}>
            {percentage}%
          </span>
        </div>
      </div>

      {/* Summary message */}
      <span className={`text-base font-medium ${colors.text}`}>
        {message}
      </span>

      {/* Score details */}
      <p className="text-white/60 text-sm">
        {totalScore} / {totalMaxScore} points
      </p>

      {/* Action buttons */}
      <div className="flex flex-col items-center gap-3 mt-2 w-full max-w-xs">
        <button
          type="button"
          onClick={onGenerateExercises}
          className="w-full rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-400"
          aria-label="Generate follow-up exercises"
        >
          Generate Exercises
        </button>

        <button
          type="button"
          onClick={onFinish}
          className="w-full rounded-lg border border-white/30 px-5 py-2.5 text-sm font-medium text-white/90 transition-colors hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-white/50"
          aria-label="Finish session"
        >
          Finish
        </button>
      </div>
    </div>
  );
}
