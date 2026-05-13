import type { RecordingFlowStep } from '../../services/recording-flow';

export interface UploadProgressProps {
  /** Current step in the recording flow */
  step: RecordingFlowStep;
  /** Upload progress percentage (0–100), relevant during 'uploading' step */
  uploadPercent: number;
}

/**
 * UploadProgress displays upload/analysis progress within the recording overlay.
 * During the 'uploading' step it shows a horizontal progress bar with percentage.
 * During the 'analyzing' step it shows a spinner with "Analyzing..." text.
 * Styled for dark overlay backgrounds with white/light text.
 */
export default function UploadProgress({ step, uploadPercent }: UploadProgressProps) {
  if (step === 'uploading') {
    return (
      <div
        className="flex flex-col items-center gap-2 w-full max-w-xs"
        role="progressbar"
        aria-valuenow={uploadPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Upload progress"
      >
        <span className="text-white/80 text-sm font-medium">Uploading…</span>
        <div className="w-full h-2 rounded-full bg-white/20 overflow-hidden">
          <div
            className="h-full rounded-full bg-blue-400 transition-all duration-200 ease-out"
            style={{ width: `${Math.min(Math.max(uploadPercent, 0), 100)}%` }}
          />
        </div>
        <span className="text-white/60 text-xs tabular-nums">{Math.round(uploadPercent)}%</span>
      </div>
    );
  }

  if (step === 'analyzing' || step === 'getting-upload-url') {
    return (
      <div className="flex flex-col items-center gap-2" aria-label="Analyzing recording">
        <div
          className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin"
          aria-hidden="true"
        />
        <span className="text-white/80 text-sm font-medium">
          {step === 'analyzing' ? 'Analyzing…' : 'Preparing…'}
        </span>
      </div>
    );
  }

  // For 'complete' or 'error' steps, render nothing — those are handled elsewhere
  return null;
}
