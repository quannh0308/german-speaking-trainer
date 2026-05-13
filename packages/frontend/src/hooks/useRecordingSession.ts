import { useState, useCallback, useMemo } from 'react';
import type { UseMediaPlayerReturn } from './useMediaPlayer';
import type { UseRecorderReturn } from './useRecorder';

/**
 * Session phases representing the lifecycle of a single segment practice:
 * - playing: The segment audio/video is currently playing
 * - awaiting-recording: Segment finished playing, waiting for user to start recording
 * - countdown: Pre-recording countdown is active (3, 2, 1)
 * - recording: User is actively recording their pronunciation
 * - processing: Recording submitted, waiting for analysis results
 * - scored: Analysis complete, score is displayed
 */
export type SessionPhase =
  | 'playing'
  | 'awaiting-recording'
  | 'countdown'
  | 'recording'
  | 'processing'
  | 'scored';

export interface UseRecordingSessionOptions {
  /** Media player controls from useMediaPlayer */
  player: UseMediaPlayerReturn;
  /** Recorder controls from useRecorder */
  recorder: UseRecorderReturn;
}

export interface UseRecordingSessionReturn {
  /** Current phase of the recording session */
  phase: SessionPhase;
  /** Transition to countdown phase (user pressed record) */
  startCountdown: () => void;
  /** Transition to recording phase (countdown finished, begins capture) */
  beginRecording: () => void;
  /** Stop recording and transition to processing phase */
  finishRecording: () => void;
  /** Mark scoring complete and transition to scored phase */
  markScored: () => void;
  /** Replay the current segment (re-plays video/audio without re-recording) */
  replaySegment: () => void;
  /** Reset session to awaiting-recording (for re-record flow) */
  resetForReRecord: () => void;
  /** Called when segment playback ends naturally — transitions to awaiting-recording */
  handleSegmentPlaybackEnd: () => void;
  /** Start playing the current segment (transitions to playing phase) */
  startPlaying: () => void;
}

/**
 * Orchestrates the recording session flow by coordinating between the media
 * player (useMediaPlayer) and the audio recorder (useRecorder).
 *
 * Flow:
 * 1. Segment plays → auto-pauses at end → phase becomes 'awaiting-recording'
 * 2. User presses record → countdown starts → phase becomes 'countdown'
 * 3. Countdown finishes → recording begins, video paused → phase becomes 'recording'
 * 4. User stops recording → phase becomes 'processing'
 * 5. Analysis completes → phase becomes 'scored'
 * 6. User can replay segment or move to next segment
 *
 * Key behavior:
 * - Automatically pauses video/audio playback when recording starts
 * - Provides replay method to re-play the current segment after recording
 */
export function useRecordingSession({
  player,
  recorder,
}: UseRecordingSessionOptions): UseRecordingSessionReturn {
  const [phase, setPhase] = useState<SessionPhase>('playing');

  /**
   * Called when the segment finishes playing naturally.
   * Transitions to awaiting-recording so the user can start recording.
   */
  const handleSegmentPlaybackEnd = useCallback(() => {
    setPhase('awaiting-recording');
  }, []);

  /**
   * Start playing the current segment. Transitions phase to 'playing'.
   */
  const startPlaying = useCallback(() => {
    setPhase('playing');
    player.play();
  }, [player]);

  /**
   * User pressed the record button — start the countdown.
   * Ensures playback is paused during countdown.
   */
  const startCountdown = useCallback(() => {
    // Ensure playback is paused during countdown
    if (player.isPlaying) {
      player.pause();
    }
    setPhase('countdown');
  }, [player]);

  /**
   * Countdown finished — begin actual audio recording.
   * Ensures video/audio playback is paused before recording starts.
   */
  const beginRecording = useCallback(() => {
    // Pause playback to avoid audio bleed into recording
    if (player.isPlaying) {
      player.pause();
    }
    recorder.startRecording();
    setPhase('recording');
  }, [player, recorder]);

  /**
   * Stop recording and transition to processing phase.
   */
  const finishRecording = useCallback(() => {
    recorder.stopRecording();
    setPhase('processing');
  }, [recorder]);

  /**
   * Analysis is complete — transition to scored phase.
   */
  const markScored = useCallback(() => {
    setPhase('scored');
  }, []);

  /**
   * Replay the current segment audio/video.
   * Transitions back to 'playing' phase so the user can hear the segment again.
   */
  const replaySegment = useCallback(() => {
    setPhase('playing');
    player.play();
  }, [player]);

  /**
   * Reset for re-recording the same segment.
   * Resets the recorder state and transitions back to awaiting-recording.
   */
  const resetForReRecord = useCallback(() => {
    recorder.reset();
    setPhase('awaiting-recording');
  }, [recorder]);

  return useMemo(
    () => ({
      phase,
      startCountdown,
      beginRecording,
      finishRecording,
      markScored,
      replaySegment,
      resetForReRecord,
      handleSegmentPlaybackEnd,
      startPlaying,
    }),
    [
      phase,
      startCountdown,
      beginRecording,
      finishRecording,
      markScored,
      replaySegment,
      resetForReRecord,
      handleSegmentPlaybackEnd,
      startPlaying,
    ]
  );
}
