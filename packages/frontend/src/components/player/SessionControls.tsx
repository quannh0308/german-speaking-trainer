export interface SessionControlsProps {
  /** Called when the learner wants to replay the current segment audio/video */
  onReplay: () => void;
  /** Whether the replay button is disabled (e.g., during recording or processing) */
  replayDisabled?: boolean;
  /** Called when the learner wants to re-record the same segment */
  onReRecord: () => void;
  /** Called when the learner wants to advance to the next segment */
  onNextSegment: () => void;
  /** Whether the current segment is the last one (disables Next Segment) */
  isLastSegment?: boolean;
  /** Current segment number (1-based) */
  currentSegment: number;
  /** Total number of segments in the session */
  totalSegments: number;
  /** Current playback speed */
  playbackSpeed?: number;
  /** Callback when speed changes */
  onSpeedChange?: (speed: number) => void;
}

/**
 * SessionControls provides a control bar with session-level actions:
 * - Replay current segment
 * - Re-record the same segment (replaces previous score)
 * - Advance to next segment
 * - Session progress indicator with progress bar
 *
 * Positioned below the video overlay and visible when the segment is
 * paused or scored.
 */
export default function SessionControls({
  onReplay,
  replayDisabled = false,
  onReRecord,
  onNextSegment,
  isLastSegment = false,
  currentSegment,
  totalSegments,
  playbackSpeed = 1,
  onSpeedChange,
}: SessionControlsProps) {
  const progressPercent =
    totalSegments > 0 ? (currentSegment / totalSegments) * 100 : 0;

  const speeds = [0.5, 0.75, 1, 1.25, 1.5];

  return (
    <div
      className="flex flex-col gap-2 py-3 px-4"
      role="toolbar"
      aria-label="Session controls"
    >
      {/* Progress indicator */}
      <div className="flex flex-col items-center gap-1">
        <span
          className="text-white/70 text-xs font-medium"
          aria-label={`Segment ${currentSegment} of ${totalSegments}`}
        >
          Segment {currentSegment} of {totalSegments}
        </span>
        <div
          className="w-full max-w-xs h-1.5 bg-white/10 rounded-full overflow-hidden"
          role="progressbar"
          aria-valuenow={currentSegment}
          aria-valuemin={1}
          aria-valuemax={totalSegments}
          aria-label="Session progress"
        >
          <div
            className="h-full bg-blue-500 rounded-full transition-all duration-300 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Control buttons */}
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={onReplay}
          disabled={replayDisabled}
          className="rounded-lg border border-white/30 px-4 py-2 text-sm font-medium text-white/90 transition-colors hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-white/50 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          aria-label="Replay current segment"
        >
          Replay Segment
        </button>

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
          onClick={onNextSegment}
          disabled={isLastSegment}
          className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-400 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-blue-600"
          aria-label="Next segment"
        >
          Next Segment
        </button>
      </div>

      {/* Playback speed selector */}
      {onSpeedChange && (
        <div className="flex items-center justify-center gap-2" aria-label="Playback speed">
          <span className="text-white/60 text-xs">Speed:</span>
          {speeds.map(s => (
            <button
              key={s}
              type="button"
              onClick={() => onSpeedChange(s)}
              className={`px-2 py-0.5 text-xs rounded ${s === playbackSpeed ? 'bg-blue-500 text-white font-bold' : 'text-white/60 hover:text-white'}`}
              aria-label={`${s}x speed`}
              aria-pressed={s === playbackSpeed}
            >
              {s}x
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
