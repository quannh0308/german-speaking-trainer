import { forwardRef } from 'react';
import type { ReactNode, RefObject } from 'react';
import type { ContentSegment } from '../../services/api-provider';
import type { MediaPlayerHandle } from './MediaPlayer';
import MediaPlayer from './MediaPlayer';
import CoverImagePlayer from './CoverImagePlayer';

export interface ContentPlayerProps {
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
  /** Content to render inside the overlay (subtitles, recording UI, score feedback) */
  children?: ReactNode;
  /** Whether the overlay is visible */
  overlayVisible?: boolean;
  /** Key that changes when the segment changes, triggering a fade transition */
  segmentKey?: string | number;
}

/**
 * ContentPlayer is the unified entry point for media playback in the speaking
 * session. It conditionally renders MediaPlayer (for video content) or
 * CoverImagePlayer (for audio-with-image content) based on the mediaType prop.
 *
 * Both underlying players expose the same MediaPlayerHandle imperative API,
 * so the parent component can control playback without knowing which player
 * is active.
 */
const ContentPlayer = forwardRef<MediaPlayerHandle, ContentPlayerProps>(
  function ContentPlayer(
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
      mediaRef,
      children,
      overlayVisible,
      segmentKey,
    },
    ref
  ) {
    if (mediaType === 'audio-with-image') {
      return (
        <CoverImagePlayer
          ref={ref}
          src={src}
          coverImageUrl={coverImageUrl}
          segments={segments}
          currentSegmentIndex={currentSegmentIndex}
          onReady={onReady}
          onSegmentEnd={onSegmentEnd}
          onTimeUpdate={onTimeUpdate}
          onNextSegment={onNextSegment}
          onPreviousSegment={onPreviousSegment}
          mediaRef={mediaRef as RefObject<HTMLAudioElement | null> | undefined}
          overlayVisible={overlayVisible}
          segmentKey={segmentKey}
        >
          {children}
        </CoverImagePlayer>
      );
    }

    // Default: video content
    return (
      <MediaPlayer
        ref={ref}
        src={src}
        mediaType={mediaType}
        coverImageUrl={coverImageUrl}
        segments={segments}
        currentSegmentIndex={currentSegmentIndex}
        onReady={onReady}
        onSegmentEnd={onSegmentEnd}
        onTimeUpdate={onTimeUpdate}
        onNextSegment={onNextSegment}
        onPreviousSegment={onPreviousSegment}
        mediaRef={mediaRef}
      />
    );
  }
);

export default ContentPlayer;
