import { useState, useCallback, useEffect, useRef } from 'react';

export interface PopoverPosition {
  /** Horizontal offset (px) from the left edge of the container */
  left: number;
  /** Vertical offset (px) from the top edge of the container */
  top: number;
  /** Whether the popover is positioned above or below the word */
  placement: 'above' | 'below';
}

export interface UsePopoverPositionOptions {
  /** Minimum gap (px) between the popover and the word span. Default: 8 */
  gap?: number;
  /** Estimated popover height (px) used for above/below decision. Default: 120 */
  popoverHeight?: number;
  /** Estimated popover width (px) used for horizontal centering. Default: 256 */
  popoverWidth?: number;
}

export interface UsePopoverPositionReturn {
  /** Calculated position for the popover, or null if no anchor is set */
  position: PopoverPosition | null;
  /** Call this with the clicked word span element to calculate position */
  updatePosition: (anchorElement: HTMLElement, containerElement: HTMLElement) => void;
  /** Clear the current position (e.g., on dismiss) */
  clearPosition: () => void;
}

/**
 * Custom hook that calculates absolute positioning for a popover relative to
 * a word span element within a container.
 *
 * Positioning logic:
 * - Centers the popover horizontally relative to the word span
 * - Positions above the word by default
 * - Falls back to below if there's not enough space above
 * - Clamps horizontal position to stay within the container bounds
 */
export function usePopoverPosition(
  options: UsePopoverPositionOptions = {}
): UsePopoverPositionReturn {
  const { gap = 8, popoverHeight = 120, popoverWidth = 256 } = options;

  const [position, setPosition] = useState<PopoverPosition | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const containerRef = useRef<HTMLElement | null>(null);

  const calculatePosition = useCallback(
    (anchor: HTMLElement, container: HTMLElement): PopoverPosition => {
      const anchorRect = anchor.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();

      // Calculate the anchor's position relative to the container
      const anchorRelativeTop = anchorRect.top - containerRect.top;
      const anchorRelativeLeft = anchorRect.left - containerRect.left;
      const anchorCenterX = anchorRelativeLeft + anchorRect.width / 2;

      // Determine placement: above if there's enough space, otherwise below
      const spaceAbove = anchorRelativeTop;
      const placement: 'above' | 'below' =
        spaceAbove >= popoverHeight + gap ? 'above' : 'below';

      // Calculate vertical position
      let top: number;
      if (placement === 'above') {
        top = anchorRelativeTop - popoverHeight - gap;
      } else {
        top = anchorRelativeTop + anchorRect.height + gap;
      }

      // Calculate horizontal position (centered on the word)
      let left = anchorCenterX - popoverWidth / 2;

      // Clamp to container bounds with a small padding
      const horizontalPadding = 8;
      const maxLeft = containerRect.width - popoverWidth - horizontalPadding;
      left = Math.max(horizontalPadding, Math.min(left, maxLeft));

      return { left, top, placement };
    },
    [gap, popoverHeight, popoverWidth]
  );

  const updatePosition = useCallback(
    (anchorElement: HTMLElement, containerElement: HTMLElement) => {
      anchorRef.current = anchorElement;
      containerRef.current = containerElement;
      const pos = calculatePosition(anchorElement, containerElement);
      setPosition(pos);
    },
    [calculatePosition]
  );

  const clearPosition = useCallback(() => {
    anchorRef.current = null;
    containerRef.current = null;
    setPosition(null);
  }, []);

  // Recalculate on window resize or scroll to keep popover aligned
  useEffect(() => {
    if (!anchorRef.current || !containerRef.current) return;

    const handleReposition = () => {
      if (anchorRef.current && containerRef.current) {
        const pos = calculatePosition(anchorRef.current, containerRef.current);
        setPosition(pos);
      }
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [calculatePosition]);

  return { position, updatePosition, clearPosition };
}
