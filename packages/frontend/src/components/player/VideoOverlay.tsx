import type { ReactNode } from 'react';

export interface VideoOverlayProps {
  /** Content to render inside the overlay (subtitles, recording UI, score feedback) */
  children: ReactNode;
  /** Whether the overlay is visible */
  visible?: boolean;
  /** Additional CSS classes to apply to the overlay container */
  className?: string;
  /** Key that changes when the segment changes, triggering a fade transition */
  segmentKey?: string | number;
}

/**
 * VideoOverlay renders a translucent overlay positioned absolutely over the
 * parent video/cover-image container. The overlay background is pointer-events-none
 * so clicks pass through to the video, while interactive children use
 * pointer-events-auto to remain clickable.
 *
 * Features:
 * - Semi-transparent dark background with subtle backdrop blur for readability
 * - Gradient fade from transparent to dark at the bottom edge
 * - Smooth opacity/transform transitions when visibility or segment content changes
 */
export default function VideoOverlay({
  children,
  visible = true,
  className = '',
  segmentKey,
}: VideoOverlayProps) {
  return (
    <div
      className={`absolute inset-0 pointer-events-none flex flex-col justify-end transition-opacity duration-300 ease-in-out ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      } ${className}`}
      aria-hidden={!visible}
    >
      {/* Gradient overlay for smooth visual transition from video to text area */}
      <div className="pointer-events-none h-24 bg-gradient-to-t from-black/60 to-transparent" />

      {/* Text container with backdrop blur and semi-transparent background */}
      <div className="pointer-events-auto bg-black/60 backdrop-blur-sm px-4 py-3">
        {/* Transition wrapper: fades content in when segmentKey changes */}
        <div
          key={segmentKey}
          className="animate-fade-in"
        >
          {children}
        </div>
      </div>
    </div>
  );
}
