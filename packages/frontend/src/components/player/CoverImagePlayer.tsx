import { useRef, useCallback, useEffect, useImperativeHandle, forwardRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import type { ContentSegment } from '../../services/api-provider';
import type { MediaPlayerHandle } from './MediaPlayer';
import VideoOverlay from './VideoOverlay';

export interface CoverImagePlayerProps {
  /** URL to the audio source (presigned S3 URL) */
  src: string;
  /** Cover image URL (AI-generated or extracted thumbnail) */
  coverImageUrl?: string;
  /** Segments for the content item */
  segments: ContentSegment[];
  /** Index of the currently active segment */
  currentSegmentIndex: number;
  /** Callback when the audio element is ready */
  onReady?: () => void;
  /** Callback when playback reaches the end of the current segment */
  onSegmentEnd?: () => void;
  /** Callback with current playback time (seconds) */
  onTimeUpdate?: (currentTime: number) => void;
  /** Callback to request navigation to the next segment */
  onNextSegment?: () => void;
  /** Callback to request navigation to the previous segment */
  onPreviousSegment?: () => void;
  /** Ref to expose the underlying audio element for external control */
  mediaRef?: RefObject<HTMLAudioElement | null>;
  /** Content to render inside the overlay (subtitles, recording UI, score feedback) */
  children?: ReactNode;
  /** Whether the overlay is visible */
  overlayVisible?: boolean;
  /** Key that changes when the segment changes, triggering a fade transition */
  segmentKey?: string | number;
}

/**
 * CoverImagePlayer displays a cover image (AI-generated or extracted thumbnail)
 * at video dimensions (16:9 aspect ratio) with a hidden audio element for playback.
 * It exposes the same MediaPlayerHandle as MediaPlayer, making it a drop-in
 * replacement for audio-with-image content.
 */
const CoverImagePlayer = forwardRef<MediaPlayerHandle, CoverImagePlayerProps>(
  function CoverImagePlayer(
    {
      src,
      coverImageUrl,
      segments,
      currentSegmentIndex,
      onReady,
      onSegmentEnd,
      onTimeUpdate,
      onNextSegment,
      onPreviousSegment,
      mediaRef: externalRef,
      children,
      overlayVisible,
      segmentKey,
    },
    ref
  ) {
    const internalAudioRef = useRef<HTMLAudioElement>(null);
    const [isPlaying, setIsPlaying] = useState(false);

    const getAudioElement = useCallback((): HTMLAudioElement | null => {
      if (externalRef?.current) return externalRef.current;
      return internalAudioRef.current;
    }, [externalRef]);

    const handleTimeUpdate = useCallback(() => {
      const el = getAudioElement();
      if (!el) return;

      const currentTime = el.currentTime;
      onTimeUpdate?.(currentTime);

      // Auto-pause at segment end boundary
      const segment = segments[currentSegmentIndex];
      if (segment) {
        const segmentEndSec = segment.endTime / 1000;
        if (currentTime >= segmentEndSec && !el.paused) {
          el.pause();
          setIsPlaying(false);
          onSegmentEnd?.();
        }
      }
    }, [getAudioElement, segments, currentSegmentIndex, onTimeUpdate, onSegmentEnd]);

    const handleLoadedData = useCallback(() => {
      onReady?.();
    }, [onReady]);

    const handlePlay = useCallback(() => {
      setIsPlaying(true);
    }, []);

    const handlePause = useCallback(() => {
      setIsPlaying(false);
    }, []);

    /** Play the current segment: seek to its start time and play until end */
    const playSegment = useCallback(() => {
      const el = getAudioElement();
      if (!el) return;

      const segment = segments[currentSegmentIndex];
      if (!segment) return;

      const startSec = segment.startTime / 1000;
      el.currentTime = startSec;
      el.play().catch(() => {
        // Browser may block autoplay; silently handle
      });
    }, [getAudioElement, segments, currentSegmentIndex]);

    /** Pause playback */
    const pause = useCallback(() => {
      const el = getAudioElement();
      if (!el) return;
      el.pause();
    }, [getAudioElement]);

    /** Toggle play/pause. If paused outside segment bounds, seek to start first. */
    const togglePlayPause = useCallback(() => {
      const el = getAudioElement();
      if (!el) return;

      if (el.paused) {
        const segment = segments[currentSegmentIndex];
        if (segment) {
          const startSec = segment.startTime / 1000;
          const endSec = segment.endTime / 1000;
          if (el.currentTime < startSec || el.currentTime >= endSec) {
            el.currentTime = startSec;
          }
        }
        el.play().catch(() => {
          // Browser may block autoplay; silently handle
        });
      } else {
        el.pause();
      }
    }, [getAudioElement, segments, currentSegmentIndex]);

    /** Seek to a specific time in seconds */
    const seekTo = useCallback(
      (timeSec: number) => {
        const el = getAudioElement();
        if (!el) return;
        el.currentTime = timeSec;
      },
      [getAudioElement]
    );

    /** Navigate to the next segment */
    const nextSegment = useCallback(() => {
      if (currentSegmentIndex < segments.length - 1) {
        onNextSegment?.();
      }
    }, [currentSegmentIndex, segments.length, onNextSegment]);

    /** Navigate to the previous segment */
    const previousSegment = useCallback(() => {
      if (currentSegmentIndex > 0) {
        onPreviousSegment?.();
      }
    }, [currentSegmentIndex, onPreviousSegment]);

    // When currentSegmentIndex changes, seek to the new segment's start time
    const prevSegmentIndexRef = useRef(currentSegmentIndex);
    useEffect(() => {
      if (prevSegmentIndexRef.current !== currentSegmentIndex) {
        prevSegmentIndexRef.current = currentSegmentIndex;
        const el = getAudioElement();
        if (!el) return;

        const segment = segments[currentSegmentIndex];
        if (segment) {
          el.currentTime = segment.startTime / 1000;
        }
      }
    }, [currentSegmentIndex, segments, getAudioElement]);

    // Expose imperative handle
    useImperativeHandle(
      ref,
      () => ({
        playSegment,
        pause,
        togglePlayPause,
        seekTo,
        nextSegment,
        previousSegment,
        isPlaying,
      }),
      [playSegment, pause, togglePlayPause, seekTo, nextSegment, previousSegment, isPlaying]
    );

    // Sync external ref with internal ref
    useEffect(() => {
      if (!externalRef) return;
      const el = internalAudioRef.current;
      if (el && externalRef.current !== el) {
        (externalRef as React.MutableRefObject<HTMLAudioElement | null>).current = el;
      }
    }, [externalRef]);

    return (
      <div className="relative w-full aspect-video bg-black rounded-lg overflow-hidden">
        {/* Cover image or gradient placeholder */}
        {coverImageUrl ? (
          <img
            src={coverImageUrl}
            alt="Content cover"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="flex items-center justify-center w-full h-full bg-gradient-to-br from-indigo-900 to-purple-900">
            <svg
              className="w-20 h-20 text-white/50"
              fill="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
            </svg>
          </div>
        )}

        {/* Hidden audio element for playback */}
        <audio
          ref={internalAudioRef}
          src={src}
          onTimeUpdate={handleTimeUpdate}
          onLoadedData={handleLoadedData}
          onPlay={handlePlay}
          onPause={handlePause}
          preload="metadata"
          aria-label="Audio player for German speaking content"
        />

        {/* Overlay for subtitles, recording UI, and score feedback */}
        <VideoOverlay visible={overlayVisible} segmentKey={segmentKey}>
          {children}
        </VideoOverlay>
      </div>
    );
  }
);

export default CoverImagePlayer;
