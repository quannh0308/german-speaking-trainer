import type { RecordingAnalysisResult } from '../../services/recording-flow';
import SegmentScore from './SegmentScore';
import WordFeedbackList from './WordFeedback';

export interface ScoreBreakdownProps {
  /** The full analysis result from the recording flow */
  analysisResult: RecordingAnalysisResult;
  /** Called when the learner wants to continue to the next segment */
  onContinue: () => void;
  /** Called when the learner wants to re-record the same segment */
  onReRecord: () => void;
}

/**
 * ScoreBreakdown combines the overall segment score and per-word feedback
 * into a single view rendered inside the VideoOverlay after analysis completes.
 *
 * Layout (top to bottom):
 * 1. SegmentScore — circular ring with percentage
 * 2. WordFeedbackList — color-coded word-by-word breakdown
 * 3. Action buttons — "Re-record" (secondary) and "Continue" (primary)
 *
 * Styled for dark overlay backgrounds.
 */
export default function ScoreBreakdown({
  analysisResult,
  onContinue,
  onReRecord,
}: ScoreBreakdownProps) {
  const { score, maxScore, wordScores, overallFeedback } = analysisResult;

  return (
    <div
      className="flex flex-col items-center gap-4 py-4 px-2"
      aria-label="Score breakdown"
      role="region"
    >
      {/* Overall segment score */}
      <SegmentScore score={score} maxScore={maxScore} />

      {/* Optional overall feedback from the analyzer */}
      {overallFeedback && (
        <p className="text-white/80 text-sm text-center max-w-md">
          {overallFeedback}
        </p>
      )}

      {/* Per-word pronunciation feedback */}
      <div className="w-full max-w-lg">
        <WordFeedbackList wordScores={wordScores} />
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-3 mt-2">
        <button
          type="button"
          onClick={onReRecord}
          className="rounded-lg border border-white/30 px-4 py-2 text-sm font-medium text-white/90 transition-colors hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-white/50"
          aria-label="Re-record this segment"
        >
          Re-record
        </button>
        <button
          type="button"
          onClick={onContinue}
          className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-400"
          aria-label="Continue to next segment"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
