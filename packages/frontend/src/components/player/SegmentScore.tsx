export interface SegmentScoreProps {
  /** Achieved score for this segment */
  score: number;
  /** Maximum possible score for this segment */
  maxScore: number;
}

/**
 * Returns the color class based on the percentage score.
 * - Green (>80%): excellent pronunciation
 * - Yellow (50–80%): acceptable, room for improvement
 * - Red (<50%): needs significant practice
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
 * Returns a motivational message based on the score percentage.
 */
function getMotivationalMessage(percentage: number): string {
  if (percentage > 90) return 'Excellent!';
  if (percentage > 80) return 'Great job!';
  if (percentage > 70) return 'Good effort!';
  if (percentage >= 50) return 'Keep practicing!';
  if (percentage >= 30) return 'Try again!';
  return "Don't give up!";
}

/** Radius and dimensions for the circular progress ring */
const RING_RADIUS = 40;
const RING_STROKE_WIDTH = 6;
const RING_SIZE = (RING_RADIUS + RING_STROKE_WIDTH) * 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * SegmentScore displays the overall pronunciation score for a recorded segment.
 * It shows a circular progress ring with the percentage in the center,
 * color-coded by performance level, with a label and motivational message.
 *
 * Styled for dark overlay backgrounds (white/light text on transparent bg).
 */
export default function SegmentScore({ score, maxScore }: SegmentScoreProps) {
  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  const colors = getScoreColor(percentage);
  const message = getMotivationalMessage(percentage);

  // Calculate the stroke-dashoffset for the progress ring
  const progress = Math.min(Math.max(percentage, 0), 100);
  const dashOffset = RING_CIRCUMFERENCE - (progress / 100) * RING_CIRCUMFERENCE;

  return (
    <div
      className="flex flex-col items-center gap-3 py-2"
      aria-label={`Pronunciation score: ${percentage} percent`}
      role="status"
    >
      {/* Label */}
      <span className="text-white/70 text-xs font-semibold uppercase tracking-wide">
        Pronunciation Score
      </span>

      {/* Circular progress ring with percentage */}
      <div className={`relative rounded-full ${colors.bg} p-2`}>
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

        {/* Percentage number centered inside the ring */}
        <div className="absolute inset-0 flex items-center justify-center">
          <span className={`text-2xl font-bold ${colors.text}`}>
            {percentage}%
          </span>
        </div>
      </div>

      {/* Motivational message */}
      <span className={`text-sm font-medium ${colors.text}`}>
        {message}
      </span>
    </div>
  );
}
