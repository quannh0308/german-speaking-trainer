import type { RecordingFlowStep } from '../../services/recording-flow';

export interface RecordingErrorProps {
  /** Human-readable error message */
  error: string;
  /** Which step in the recording flow failed */
  step: RecordingFlowStep;
  /** Called when the user clicks "Try Again" */
  onRetry: () => void;
  /** Called when the user clicks "Cancel" to dismiss the error */
  onDismiss: () => void;
}

/** Maps internal step identifiers to user-friendly labels. */
function stepLabel(step: RecordingFlowStep): string {
  switch (step) {
    case 'getting-upload-url':
      return 'Connection';
    case 'uploading':
      return 'Upload';
    case 'analyzing':
      return 'Analysis';
    default:
      return 'Recording';
  }
}

/**
 * RecordingError displays a user-friendly error message within the recording overlay
 * when the upload or analysis flow fails. It offers a retry button and a cancel option.
 * Styled for dark overlay backgrounds with warm error colors.
 */
export default function RecordingError({ error, step, onRetry, onDismiss }: RecordingErrorProps) {
  return (
    <div
      className="flex flex-col items-center gap-4 w-full max-w-xs text-center"
      role="alert"
      aria-live="assertive"
    >
      {/* Error icon */}
      <div className="flex items-center justify-center w-10 h-10 rounded-full bg-red-500/20">
        <svg
          className="w-5 h-5 text-red-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      </div>

      {/* Step badge */}
      <span className="text-xs font-medium uppercase tracking-wide text-orange-300/80">
        {stepLabel(step)} failed
      </span>

      {/* Error message */}
      <p className="text-white/90 text-sm leading-relaxed">{error}</p>

      {/* Action buttons */}
      <div className="flex items-center gap-3 mt-1">
        <button
          type="button"
          onClick={onRetry}
          className="px-4 py-2 rounded-md bg-blue-500 hover:bg-blue-400 text-white text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2 focus:ring-offset-black"
        >
          Try Again
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="px-4 py-2 rounded-md bg-white/10 hover:bg-white/20 text-white/70 hover:text-white text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-white/40 focus:ring-offset-2 focus:ring-offset-black"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
