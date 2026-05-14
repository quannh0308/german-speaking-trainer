import { useCallback, useEffect, useRef, useState } from 'react';
import type { ContentSegment } from '../../services/api-provider';
import Waveform from './Waveform';
import MicLevelIndicator from './MicLevelIndicator';

/** Recording lifecycle states */
export type RecordingState = 'ready' | 'recording' | 'stopped';

export interface RecordingOverlayProps {
  /** The current segment the learner should record */
  segment: ContentSegment;
  /** Current recording state */
  recordingState: RecordingState;
  /** Active MediaStream for waveform visualization */
  stream?: MediaStream | null;
  /** Callback to start recording */
  onStartRecording: () => void;
  /** Callback to stop recording */
  onStopRecording: () => void;
}

/** Duration of the pre-recording countdown in seconds */
const COUNTDOWN_SECONDS = 3;

/**
 * RecordingOverlay renders the recording prompt UI within the VideoOverlay
 * when a segment is paused for recording. It displays the German text as a
 * visual guide, recording controls, a timer, a waveform placeholder, and
 * a state indicator.
 *
 * When the user presses "Record", a brief countdown (3, 2, 1) is shown
 * before the actual recording begins, giving the user time to prepare.
 */
export default function RecordingOverlay({
  segment,
  recordingState,
  stream,
  onStartRecording,
  onStopRecording,
}: RecordingOverlayProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Handle the countdown before recording starts
  const handleRecordClick = useCallback(() => {
    setCountdown(COUNTDOWN_SECONDS);
  }, []);

  // Run the countdown interval and trigger recording when it reaches 0
  useEffect(() => {
    if (countdown === null) return;

    if (countdown <= 0) {
      // Countdown finished — start recording
      setCountdown(null);
      onStartRecording();
      return;
    }

    countdownRef.current = setInterval(() => {
      setCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);

    return () => {
      if (countdownRef.current) {
        clearInterval(countdownRef.current);
        countdownRef.current = null;
      }
    };
  }, [countdown, onStartRecording]);

  // Reset countdown if recording state changes externally (e.g., re-record)
  useEffect(() => {
    if (recordingState === 'ready') {
      setCountdown(null);
    }
  }, [recordingState]);

  // Manage the recording elapsed timer
  useEffect(() => {
    if (recordingState === 'recording') {
      setElapsedSeconds(0);
      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (recordingState === 'ready') {
        setElapsedSeconds(0);
      }
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [recordingState]);

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const isCountingDown = countdown !== null && countdown > 0;

  const stateLabel: Record<RecordingState, string> = {
    ready: 'Ready to record',
    recording: 'Recording…',
    stopped: 'Recording complete',
  };

  const stateColor: Record<RecordingState, string> = {
    ready: 'text-blue-300',
    recording: 'text-red-400',
    stopped: 'text-green-400',
  };

  return (
    <div className="flex flex-col items-center gap-4 py-2" aria-label="Recording prompt">
      {/* Countdown overlay — large centered number */}
      {isCountingDown && (
        <div
          className="absolute inset-0 flex items-center justify-center z-10 bg-black/60"
          aria-label="Countdown before recording"
          aria-live="assertive"
        >
          <span className="text-white text-7xl font-bold animate-pulse">
            {countdown}
          </span>
        </div>
      )}

      {/* State indicator */}
      <div className={`text-xs font-semibold uppercase tracking-wide ${isCountingDown ? 'text-yellow-300' : stateColor[recordingState]}`}>
        {isCountingDown ? 'Get ready…' : stateLabel[recordingState]}
      </div>

      {/* German text guide */}
      <p
        className="text-center text-white text-xl font-medium leading-relaxed px-4"
        style={{ textShadow: '0 1px 4px rgba(0,0,0,0.7)' }}
        aria-label="Segment text to record"
      >
        {segment.germanText}
      </p>

      {/* Waveform visualization */}
      <div
        className="w-full max-w-md h-12 rounded bg-white/10 flex items-center justify-center"
        aria-label="Waveform visualization"
      >
        {recordingState === 'recording' ? (
          <Waveform stream={stream ?? null} />
        ) : (
          <span className="text-white/40 text-xs">Waveform</span>
        )}
      </div>

      {/* Mic level indicator */}
      {(recordingState === 'ready' || recordingState === 'recording') && (
        <div className="w-full max-w-md">
          <MicLevelIndicator stream={stream ?? null} showWarnings={recordingState === 'recording'} />
        </div>
      )}

      {/* Timer */}
      <div className="text-white text-sm font-mono tabular-nums" aria-label="Recording timer">
        {formatTime(elapsedSeconds)}
      </div>

      {/* Controls */}
      <div className="flex items-center gap-4">
        {recordingState === 'ready' && !isCountingDown && (
          <button
            type="button"
            onClick={handleRecordClick}
            className="flex items-center gap-2 px-5 py-2 rounded-full bg-red-500 hover:bg-red-600 text-white font-medium transition-colors"
            aria-label="Start recording"
          >
            <RecordIcon />
            Record
          </button>
        )}

        {recordingState === 'ready' && isCountingDown && (
          <button
            type="button"
            disabled
            className="flex items-center gap-2 px-5 py-2 rounded-full bg-red-500/50 text-white/60 font-medium cursor-not-allowed"
            aria-label="Recording starting soon"
          >
            <RecordIcon />
            Starting…
          </button>
        )}

        {recordingState === 'recording' && (
          <button
            type="button"
            onClick={onStopRecording}
            className="flex items-center gap-2 px-5 py-2 rounded-full bg-white/20 hover:bg-white/30 text-white font-medium transition-colors"
            aria-label="Stop recording"
          >
            <StopIcon />
            Stop
          </button>
        )}

        {recordingState === 'stopped' && (
          <span className="text-white/60 text-sm">Processing…</span>
        )}
      </div>
    </div>
  );
}

// --- Internal sub-components ---

/** Microphone/record icon */
function RecordIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-5 h-5"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="6" />
    </svg>
  );
}

/** Stop (square) icon */
function StopIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-5 h-5"
      aria-hidden="true"
    >
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}
