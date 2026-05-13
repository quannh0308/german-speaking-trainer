import type { WordFeedback } from '../../services/recording-flow';

export interface WordFeedbackListProps {
  /** Per-word pronunciation scores from the speech analyzer */
  wordScores: WordFeedback[];
}

/**
 * Returns Tailwind classes for a word based on its pronunciation score.
 * - 1.0 = correct (green)
 * - 0.5 = partial (yellow)
 * - 0.0 = incorrect (red)
 */
function getWordColor(score: number): { text: string; bg: string } {
  if (score >= 1.0) {
    return { text: 'text-green-300', bg: 'bg-green-400/20' };
  }
  if (score >= 0.5) {
    return { text: 'text-yellow-300', bg: 'bg-yellow-400/20' };
  }
  return { text: 'text-red-300', bg: 'bg-red-400/20' };
}

/**
 * WordFeedbackList renders the per-word pronunciation breakdown as an inline
 * sentence with each word color-coded by score. Words with feedback show a
 * tooltip on hover.
 *
 * Designed for dark overlay backgrounds.
 */
export default function WordFeedbackList({ wordScores }: WordFeedbackListProps) {
  if (wordScores.length === 0) {
    return null;
  }

  return (
    <div
      className="flex flex-wrap items-baseline gap-1.5 px-2 py-2"
      aria-label="Word-by-word pronunciation feedback"
      role="list"
    >
      {wordScores.map((word, index) => {
        const colors = getWordColor(word.score);
        const label = word.score >= 1.0
          ? 'correct'
          : word.score >= 0.5
            ? 'partial'
            : 'incorrect';

        return (
          <span
            key={`${word.expected}-${index}`}
            role="listitem"
            className={`relative inline-block rounded px-1.5 py-0.5 text-sm font-medium ${colors.text} ${colors.bg} group cursor-default`}
            aria-label={`${word.expected}: ${label}`}
          >
            {word.expected}

            {/* Tooltip for words with feedback */}
            {word.feedback && (
              <span
                className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-xs text-white/90 opacity-0 transition-opacity group-hover:opacity-100"
                role="tooltip"
              >
                {word.feedback}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}
