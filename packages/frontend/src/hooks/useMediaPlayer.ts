import { useRef, useState, useCallback, useMemo } from 'react';
import type { MediaPlayerHandle } from '../components/player/MediaPlayer';
import type { ContentSegment } from '../services/api-provider';

export interface UseMediaPlayerOptions {
  /** Array of content segments for the current media */
  segments: ContentSegment[];
}

export interface UseMediaPlayerReturn {
  /** Ref to attach to the MediaPlayer component's forwardRef */
  playerRef: React.RefObject<MediaPlayerHandle | null>;
  /** Whether the media is currently playing */
  isPlaying: boolean;
  /** Whether the media is paused (not playing and not in initial state) */
  isPaused: boolean;
  /** Whether the media element is ready for playback */
  isReady: boolean;
  /** Index of the currently active segment */
  currentSegmentIndex: number;
  /** Current playback time in seconds */
  currentTime: number;
  /** Completion status for each segment (true = segment has been fully played) */
  segmentCompletionStatus: boolean[];
  /** Play the current segment from its start time */
  play: () => void;
  /** Pause playback */
  pause: () => void;
  /** Toggle between play and pause */
  togglePlayPause: () => void;
  /** Navigate to the next segment */
  nextSegment: () => void;
  /** Navigate to the previous segment */
  previousSegment: () => void;
  /** Play from the very first segment */
  playFromStart: () => void;
  /** Callback to pass to MediaPlayer's onReady prop */
  handleReady: () => void;
  /** Callback to pass to MediaPlayer's onSegmentEnd prop */
  handleSegmentEnd: () => void;
  /** Callback to pass to MediaPlayer's onTimeUpdate prop */
  handleTimeUpdate: (time: number) => void;
  /** Callback to pass to MediaPlayer's onNextSegment prop */
  handleNextSegment: () => void;
  /** Callback to pass to MediaPlayer's onPreviousSegment prop */
  handlePreviousSegment: () => void;
}

/**
 * Custom hook that manages playback state, segment navigation, and time tracking
 * for the MediaPlayer component. This is the primary state manager that a parent
 * page/component uses to drive the MediaPlayer.
 *
 * Usage:
 * ```tsx
 * const player = useMediaPlayer({ segments });
 * return (
 *   <MediaPlayer
 *     ref={player.playerRef}
 *     src={mediaUrl}
 *     mediaType="video"
 *     segments={segments}
 *     currentSegmentIndex={player.currentSegmentIndex}
 *     onReady={player.handleReady}
 *     onSegmentEnd={player.handleSegmentEnd}
 *     onTimeUpdate={player.handleTimeUpdate}
 *     onNextSegment={player.handleNextSegment}
 *     onPreviousSegment={player.handlePreviousSegment}
 *   />
 * );
 * ```
 */
export function useMediaPlayer({ segments }: UseMediaPlayerOptions): UseMediaPlayerReturn {
  const playerRef = useRef<MediaPlayerHandle>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [currentSegmentIndex, setCurrentSegmentIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [segmentCompletionStatus, setSegmentCompletionStatus] = useState<boolean[]>(
    () => new Array(segments.length).fill(false)
  );

  // --- Callbacks for MediaPlayer props ---

  const handleReady = useCallback(() => {
    setIsReady(true);
  }, []);

  const handleSegmentEnd = useCallback(() => {
    setIsPlaying(false);
    setIsPaused(true);
    // Mark the current segment as completed
    setSegmentCompletionStatus((prev) => {
      const next = [...prev];
      next[currentSegmentIndex] = true;
      return next;
    });
  }, [currentSegmentIndex]);

  const handleTimeUpdate = useCallback((time: number) => {
    setCurrentTime(time);
  }, []);

  const handleNextSegment = useCallback(() => {
    if (currentSegmentIndex < segments.length - 1) {
      setCurrentSegmentIndex((prev) => prev + 1);
      setIsPlaying(false);
      setIsPaused(true);
    }
  }, [currentSegmentIndex, segments.length]);

  const handlePreviousSegment = useCallback(() => {
    if (currentSegmentIndex > 0) {
      setCurrentSegmentIndex((prev) => prev - 1);
      setIsPlaying(false);
      setIsPaused(true);
    }
  }, [currentSegmentIndex]);

  // --- Exposed control methods ---

  const play = useCallback(() => {
    playerRef.current?.playSegment();
    setIsPlaying(true);
    setIsPaused(false);
  }, []);

  const pause = useCallback(() => {
    playerRef.current?.pause();
    setIsPlaying(false);
    setIsPaused(true);
  }, []);

  const togglePlayPause = useCallback(() => {
    playerRef.current?.togglePlayPause();
    setIsPlaying((prev) => !prev);
    setIsPaused((prev) => !prev);
  }, []);

  const nextSegment = useCallback(() => {
    playerRef.current?.nextSegment();
  }, []);

  const previousSegment = useCallback(() => {
    playerRef.current?.previousSegment();
  }, []);

  const playFromStart = useCallback(() => {
    setCurrentSegmentIndex(0);
    // Use a microtask to ensure state update is processed before playing
    queueMicrotask(() => {
      playerRef.current?.playSegment();
      setIsPlaying(true);
      setIsPaused(false);
    });
  }, []);

  return useMemo(
    () => ({
      playerRef,
      isPlaying,
      isPaused,
      isReady,
      currentSegmentIndex,
      currentTime,
      segmentCompletionStatus,
      play,
      pause,
      togglePlayPause,
      nextSegment,
      previousSegment,
      playFromStart,
      handleReady,
      handleSegmentEnd,
      handleTimeUpdate,
      handleNextSegment,
      handlePreviousSegment,
    }),
    [
      isPlaying,
      isPaused,
      isReady,
      currentSegmentIndex,
      currentTime,
      segmentCompletionStatus,
      play,
      pause,
      togglePlayPause,
      nextSegment,
      previousSegment,
      playFromStart,
      handleReady,
      handleSegmentEnd,
      handleTimeUpdate,
      handleNextSegment,
      handlePreviousSegment,
    ]
  );
}
