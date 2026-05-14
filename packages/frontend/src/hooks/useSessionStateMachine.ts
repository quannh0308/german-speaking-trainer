import { useState, useCallback, useMemo } from 'react';

export type SessionState =
  | 'LOADING'
  | 'PLAYING'
  | 'PAUSED_FOR_RECORDING'
  | 'RECORDING'
  | 'ANALYZING'
  | 'SHOWING_SCORE'
  | 'COMPLETE';

export interface SessionStateMachineOptions {
  totalSegments: number;
}

export interface UseSessionStateMachineReturn {
  state: SessionState;
  currentSegmentIndex: number;
  /** Transition: content loaded → start playing first segment */
  startSession: () => void;
  /** Transition: segment playback ended → pause for recording */
  segmentEnded: () => void;
  /** Transition: user starts recording */
  startRecording: () => void;
  /** Transition: recording submitted → analyzing */
  submitRecording: () => void;
  /** Transition: analysis complete → show score */
  showScore: () => void;
  /** Transition: advance to next segment (or COMPLETE if last) */
  nextSegment: () => void;
  /** Re-record current segment (from SHOWING_SCORE → PAUSED_FOR_RECORDING) */
  reRecord: () => void;
  /** Replay current segment (from SHOWING_SCORE or PAUSED_FOR_RECORDING → PLAYING) */
  replaySegment: () => void;
  /** Skip current segment → advance */
  skipSegment: () => void;
  /** Go back to previous segment */
  previousSegment: () => void;
}

export function useSessionStateMachine({
  totalSegments,
}: SessionStateMachineOptions): UseSessionStateMachineReturn {
  const [state, setState] = useState<SessionState>('LOADING');
  const [currentSegmentIndex, setCurrentSegmentIndex] = useState(0);

  const startSession = useCallback(() => {
    setState('PLAYING');
  }, []);

  const segmentEnded = useCallback(() => {
    setState('PAUSED_FOR_RECORDING');
  }, []);

  const startRecording = useCallback(() => {
    setState('RECORDING');
  }, []);

  const submitRecording = useCallback(() => {
    setState('ANALYZING');
  }, []);

  const showScore = useCallback(() => {
    setState('SHOWING_SCORE');
  }, []);

  const nextSegment = useCallback(() => {
    if (currentSegmentIndex >= totalSegments - 1) {
      setState('COMPLETE');
    } else {
      setCurrentSegmentIndex((i) => i + 1);
      setState('PLAYING');
    }
  }, [currentSegmentIndex, totalSegments]);

  const reRecord = useCallback(() => {
    setState('PAUSED_FOR_RECORDING');
  }, []);

  const replaySegment = useCallback(() => {
    setState('PLAYING');
  }, []);

  const skipSegment = useCallback(() => {
    if (currentSegmentIndex >= totalSegments - 1) {
      setState('COMPLETE');
    } else {
      setCurrentSegmentIndex((i) => i + 1);
      setState('PLAYING');
    }
  }, [currentSegmentIndex, totalSegments]);

  const previousSegment = useCallback(() => {
    if (currentSegmentIndex > 0) {
      setCurrentSegmentIndex((i) => i - 1);
      setState('PLAYING');
    }
  }, [currentSegmentIndex]);

  return useMemo(
    () => ({
      state,
      currentSegmentIndex,
      startSession,
      segmentEnded,
      startRecording,
      submitRecording,
      showScore,
      nextSegment,
      reRecord,
      replaySegment,
      skipSegment,
      previousSegment,
    }),
    [
      state, currentSegmentIndex, startSession, segmentEnded, startRecording,
      submitRecording, showScore, nextSegment, reRecord, replaySegment,
      skipSegment, previousSegment,
    ]
  );
}
