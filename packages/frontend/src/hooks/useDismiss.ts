import { useEffect, useCallback, type RefObject } from 'react';

export interface UseDismissOptions {
  /** Whether the dismiss listeners are currently active */
  enabled: boolean;
  /** Callback invoked when a dismiss event occurs (click-outside or Escape key) */
  onDismiss: () => void;
  /** Ref to the popover/floating element — clicks inside this element are ignored */
  popoverRef: RefObject<HTMLElement | null>;
  /** Optional ref to an anchor element — clicks on the anchor are also ignored */
  anchorRef?: RefObject<HTMLElement | null>;
}

/**
 * Custom hook that dismisses a floating element (popover, tooltip, etc.)
 * when the user clicks outside of it or presses the Escape key.
 *
 * Usage:
 * ```tsx
 * const popoverRef = useRef<HTMLDivElement>(null);
 * useDismiss({
 *   enabled: isOpen,
 *   onDismiss: () => setIsOpen(false),
 *   popoverRef,
 * });
 * ```
 */
export function useDismiss({
  enabled,
  onDismiss,
  popoverRef,
  anchorRef,
}: UseDismissOptions): void {
  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onDismiss();
      }
    },
    [onDismiss]
  );

  const handlePointerDown = useCallback(
    (event: PointerEvent) => {
      const target = event.target as Node;

      // Ignore clicks inside the popover
      if (popoverRef.current?.contains(target)) {
        return;
      }

      // Ignore clicks on the anchor element (e.g., the word that triggered the popover)
      if (anchorRef?.current?.contains(target)) {
        return;
      }

      onDismiss();
    },
    [onDismiss, popoverRef, anchorRef]
  );

  useEffect(() => {
    if (!enabled) return;

    // Use a short delay to avoid immediately dismissing on the same click that opened the popover
    const timeoutId = setTimeout(() => {
      document.addEventListener('keydown', handleKeyDown);
      document.addEventListener('pointerdown', handlePointerDown);
    }, 0);

    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [enabled, handleKeyDown, handlePointerDown]);
}
