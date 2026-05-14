import { useRef, useCallback, useEffect, useImperativeHandle, forwardRef, useState, type RefObject } from 'react';
import type { ContentSegment } from '../../services/api-provider';

export interface MediaPlayerProps {
  /** URL to the media source (presigned S3 URL) */
  src: string;
  /** Type of media: "video" for mp4 video, "audio-with-image" for audio-only */
  mediaType: 'video' | 'audio-with-image';
  /** Cover image URL for audio-only content */
  coverImageUrl?: string;
  /** Segments for the content item */
  segments: ContentSegment[];
  /** Index of the currently active segment */
  currentSegmentIndex: number;
  /** Callback when the media element is ready */
  onReady?: () => void;
  /** Callback when playback reaches the end of the current segment */
  onSegmentEnd?: () => void;
  /** Callback with current playback time (seconds) */
  onTimeUpdate?: (currentTime: number) => void;
  /** Callback to request navigation to the next segment */
  onNextSegment?: () => void;
  /** Callback to request navigation to the previous segment */
  onPreviousSegment?: () => void;
  /** Ref to expose the underlying media element for external control */
  mediaRef?: RefObject<HTMLVideoElement | HTMLAudioElement | null>;
}

/** Imperative handle exposed by MediaPlayer via forwardRef */
export interface MediaPlayerHandle {
  /** Play the current segment from its start time */
  playSegment: () => void;
  /** Pause playback */
  pause: () => void;
  /** Toggle play/pause state */
  togglePlayPause: () => void;
  /** Seek to a specific time in seconds */
  seekTo: (timeSec: number) => void;
  /** Navigate to the next segment */
  nextSegment: () => void;
  /** Navigate to the previous segment */
  previousSegment: () => void;
  /** Whether the media is currently playing */
  isPlaying: boolean;
}

/**
 * MediaPlayer renders an HTML5 video element for mp4 content or an audio element
 * with a cover image for audio-only content. It supports segment-by-segment playback
 * by pausing at segment boundaries and exposes imperative controls for navigation.
 */
const MediaPlayer = forwardRef<MediaPlayerHandle, MediaPlayerProps>(function MediaPlayer(
  {
    src,
    mediaType,
    coverImageUrl,
    segments,
    currentSegmentIndex,
    onReady,
    onSegmentEnd,
    onTimeUpdate,
    onNextSegment,
    onPreviousSegment,
    mediaRef: externalRef,
  },
  ref
) {
  const internalVideoRef = useRef<HTMLVideoElement>(null);
  const internalAudioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const getMediaElement = useCallback((): HTMLVideoElement | HTMLAudioElement | null => {
    if (externalRef?.current) return externalRef.current;
    return mediaType === 'video' ? internalVideoRef.current : internalAudioRef.current;
  }, [externalRef, mediaType]);

  const handleTimeUpdate = useCallback(() => {
    const el = getMediaElement();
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
  }, [getMediaElement, segments, currentSegmentIndex, onTimeUpdate, onSegmentEnd]);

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
    const el = getMediaElement();
    if (!el) return;

    const segment = segments[currentSegmentIndex];
    if (!segment) return;

    const startSec = segment.startTime / 1000;
    el.currentTime = startSec;
    el.play().catch(() => {
      // Browser may block autoplay; silently handle
    });
  }, [getMediaElement, segments, currentSegmentIndex]);

  /** Pause playback */
  const pause = useCallback(() => {
    const el = getMediaElement();
    if (!el) return;
    el.pause();
  }, [getMediaElement]);

  /** Toggle play/pause. If paused at a position before segment start, seek to start first. */
  const togglePlayPause = useCallback(() => {
    const el = getMediaElement();
    if (!el) return;

    if (el.paused) {
      const segment = segments[currentSegmentIndex];
      if (segment) {
        const startSec = segment.startTime / 1000;
        const endSec = segment.endTime / 1000;
        // If current time is outside the current segment bounds, seek to start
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
  }, [getMediaElement, segments, currentSegmentIndex]);

  /** Seek to a specific time in seconds */
  const seekTo = useCallback((timeSec: number) => {
    const el = getMediaElement();
    if (!el) return;
    el.currentTime = timeSec;
  }, [getMediaElement]);

  /** Navigate to the next segment */
  const nextSegment = useCallback(() => {
    if (currentSegmentIndex < segments.length - 1) {
      onNextSegment?.();
      // After the parent updates currentSegmentIndex, the effect below will seek
    }
  }, [currentSegmentIndex, segments.length, onNextSegment]);

  /** Navigate to the previous segment */
  const previousSegment = useCallback(() => {
    if (currentSegmentIndex > 0) {
      onPreviousSegment?.();
      // After the parent updates currentSegmentIndex, the effect below will seek
    }
  }, [currentSegmentIndex, onPreviousSegment]);

  // When currentSegmentIndex changes, seek to the new segment's start time
  const prevSegmentIndexRef = useRef(currentSegmentIndex);
  useEffect(() => {
    if (prevSegmentIndexRef.current !== currentSegmentIndex) {
      prevSegmentIndexRef.current = currentSegmentIndex;
      const el = getMediaElement();
      if (!el) return;

      const segment = segments[currentSegmentIndex];
      if (segment) {
        el.currentTime = segment.startTime / 1000;
      }
    }
  }, [currentSegmentIndex, segments, getMediaElement]);

  // Expose imperative handle
  useImperativeHandle(ref, () => ({
    playSegment,
    pause,
    togglePlayPause,
    seekTo,
    nextSegment,
    previousSegment,
    isPlaying,
  }), [playSegment, pause, togglePlayPause, seekTo, nextSegment, previousSegment, isPlaying]);

  // Sync external ref with internal refs
  useEffect(() => {
    if (!externalRef) return;
    const el = mediaType === 'video' ? internalVideoRef.current : internalAudioRef.current;
    if (el && externalRef.current !== el) {
      (externalRef as React.MutableRefObject<HTMLVideoElement | HTMLAudioElement | null>).current = el;
    }
  }, [externalRef, mediaType]);

  if (mediaType === 'video') {
    return (
      <div className="relative w-full aspect-video bg-black rounded-lg overflow-hidden">
        <video
          ref={internalVideoRef}
          src={src}
          className="w-full h-full object-contain"
          onTimeUpdate={handleTimeUpdate}
          onLoadedData={handleLoadedData}
          onPlay={handlePlay}
          onPause={handlePause}
          preload="metadata"
          playsInline
          aria-label="Video player for German speaking content"
        />
      </div>
    );
  }

  // Audio-only with cover image
  return (
    <div className="relative w-full aspect-video bg-black rounded-lg overflow-hidden">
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
    </div>
  );
});

export default MediaPlayer;
