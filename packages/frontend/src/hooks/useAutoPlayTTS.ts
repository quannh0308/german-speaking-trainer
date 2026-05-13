import { useEffect, useRef } from 'react';
import type { WordSelection } from './useWordSelection';

/**
 * Custom hook that automatically plays TTS audio when a word or phrase
 * selection changes.
 *
 * Watches the `selection` object from `useWordSelection` and calls the
 * `speak` function from `useTTS` whenever the selected text changes.
 *
 * Skips playback if:
 * - The selection is null (cleared)
 * - The selection text is the same as the previous selection (no change)
 *
 * Usage:
 * ```tsx
 * const { selection, ...wordSelectionProps } = useWordSelection(getSegmentWords);
 * const { speak, ...ttsState } = useTTS();
 * useAutoPlayTTS(selection, speak);
 * ```
 */
export function useAutoPlayTTS(
  selection: WordSelection | null,
  speak: (text: string) => Promise<void>
): void {
  const prevTextRef = useRef<string | null>(null);

  useEffect(() => {
    const currentText = selection?.text ?? null;

    // Only trigger TTS when the selection text actually changes
    if (currentText && currentText !== prevTextRef.current) {
      speak(currentText);
    }

    prevTextRef.current = currentText;
  }, [selection, speak]);
}
