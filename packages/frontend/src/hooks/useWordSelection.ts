import { useState, useCallback, useRef } from 'react';
import type { ContentWord } from '../services/api-provider';

export interface WordSelection {
  /** The selected words (single word or phrase) */
  words: ContentWord[];
  /** Combined German text of the selection */
  text: string;
  /** Start index of the selection within the segment */
  startIndex: number;
  /** End index (inclusive) of the selection within the segment */
  endIndex: number;
  /** The segment index containing the selection */
  segmentIndex: number;
  /** Whether this is a phrase (multiple words) or single word */
  isPhrase: boolean;
  /** The anchor element (first selected word span) for popover positioning */
  anchorElement: HTMLElement | null;
}

export interface UseWordSelectionReturn {
  /** The current word/phrase selection (null if nothing selected) */
  selection: WordSelection | null;
  /** Handle a word click event — detects single click vs shift-click for phrase */
  handleWordClick: (
    word: ContentWord,
    wordIndex: number,
    segmentIndex: number,
    event: React.MouseEvent<HTMLElement>
  ) => void;
  /** Handle pointer down for drag-selection start */
  handlePointerDown: (
    word: ContentWord,
    wordIndex: number,
    segmentIndex: number,
    event: React.PointerEvent<HTMLElement>
  ) => void;
  /** Handle pointer enter during drag to extend selection */
  handlePointerEnter: (
    word: ContentWord,
    wordIndex: number,
    segmentIndex: number
  ) => void;
  /** Handle pointer up to finalize drag selection */
  handlePointerUp: () => void;
  /** Clear the current selection */
  clearSelection: () => void;
  /** Whether a drag selection is currently in progress */
  isDragging: boolean;
}

interface DragState {
  /** Segment index where the drag started */
  segmentIndex: number;
  /** Word index where the drag started */
  startWordIndex: number;
  /** Current end word index during drag */
  currentWordIndex: number;
  /** The segment's words array for building the selection */
  segmentWords: ContentWord[];
  /** The anchor element (first word span) */
  anchorElement: HTMLElement;
}

/**
 * Custom hook that detects single word click vs phrase selection.
 *
 * Selection modes:
 * - **Single click**: Selects one word
 * - **Shift-click**: Extends selection from the previously clicked word to the
 *   shift-clicked word, creating a phrase selection
 * - **Click-drag**: Pointer down on one word, drag across others, pointer up
 *   to select a contiguous phrase
 *
 * Returns the selected word(s) text and anchor element for popover positioning.
 */
export function useWordSelection(
  getSegmentWords: (segmentIndex: number) => ContentWord[]
): UseWordSelectionReturn {
  const [selection, setSelection] = useState<WordSelection | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const dragStateRef = useRef<DragState | null>(null);
  const lastClickRef = useRef<{
    segmentIndex: number;
    wordIndex: number;
  } | null>(null);

  const buildSelection = useCallback(
    (
      segmentIndex: number,
      startIndex: number,
      endIndex: number,
      anchorElement: HTMLElement | null,
      segmentWords: ContentWord[]
    ): WordSelection => {
      const lo = Math.min(startIndex, endIndex);
      const hi = Math.max(startIndex, endIndex);
      const words = segmentWords.slice(lo, hi + 1);
      const text = words.map((w) => w.german).join(' ');

      return {
        words,
        text,
        startIndex: lo,
        endIndex: hi,
        segmentIndex,
        isPhrase: lo !== hi,
        anchorElement,
      };
    },
    []
  );

  const clearSelection = useCallback(() => {
    setSelection(null);
    lastClickRef.current = null;
    dragStateRef.current = null;
    setIsDragging(false);
  }, []);

  const handleWordClick = useCallback(
    (
      _word: ContentWord,
      wordIndex: number,
      segmentIndex: number,
      event: React.MouseEvent<HTMLElement>
    ) => {
      // If a drag just completed, don't also process as a click
      if (dragStateRef.current) {
        return;
      }

      const target = event.currentTarget;

      if (event.shiftKey && lastClickRef.current) {
        // Shift-click: extend selection from last click to this word
        const prev = lastClickRef.current;

        // Only support phrase selection within the same segment
        if (prev.segmentIndex === segmentIndex) {
          const segmentWords = getSegmentWords(segmentIndex);
          const newSelection = buildSelection(
            segmentIndex,
            prev.wordIndex,
            wordIndex,
            target,
            segmentWords
          );
          setSelection(newSelection);
          // Don't update lastClickRef — keep the anchor for further shift-clicks
          return;
        }
      }

      // Single click: select just this word
      const segmentWords = getSegmentWords(segmentIndex);
      const newSelection = buildSelection(
        segmentIndex,
        wordIndex,
        wordIndex,
        target,
        segmentWords
      );
      setSelection(newSelection);
      lastClickRef.current = { segmentIndex, wordIndex };
    },
    [getSegmentWords, buildSelection]
  );

  const handlePointerDown = useCallback(
    (
      _word: ContentWord,
      wordIndex: number,
      segmentIndex: number,
      event: React.PointerEvent<HTMLElement>
    ) => {
      // Only start drag on primary button (left click)
      if (event.button !== 0) return;

      const segmentWords = getSegmentWords(segmentIndex);
      dragStateRef.current = {
        segmentIndex,
        startWordIndex: wordIndex,
        currentWordIndex: wordIndex,
        segmentWords,
        anchorElement: event.currentTarget,
      };
      setIsDragging(true);

      // Capture pointer to receive events even outside the element
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [getSegmentWords]
  );

  const handlePointerEnter = useCallback(
    (_word: ContentWord, wordIndex: number, segmentIndex: number) => {
      const drag = dragStateRef.current;
      if (!drag) return;

      // Only extend within the same segment
      if (segmentIndex !== drag.segmentIndex) return;

      drag.currentWordIndex = wordIndex;

      // Update selection preview during drag
      const newSelection = buildSelection(
        drag.segmentIndex,
        drag.startWordIndex,
        wordIndex,
        drag.anchorElement,
        drag.segmentWords
      );
      setSelection(newSelection);
    },
    [buildSelection]
  );

  const handlePointerUp = useCallback(() => {
    const drag = dragStateRef.current;
    if (!drag) {
      setIsDragging(false);
      return;
    }

    // Finalize the selection
    const newSelection = buildSelection(
      drag.segmentIndex,
      drag.startWordIndex,
      drag.currentWordIndex,
      drag.anchorElement,
      drag.segmentWords
    );
    setSelection(newSelection);

    // Update lastClickRef to the start of the drag for potential shift-click extension
    lastClickRef.current = {
      segmentIndex: drag.segmentIndex,
      wordIndex: drag.startWordIndex,
    };

    dragStateRef.current = null;
    setIsDragging(false);
  }, [buildSelection]);

  return {
    selection,
    handleWordClick,
    handlePointerDown,
    handlePointerEnter,
    handlePointerUp,
    clearSelection,
    isDragging,
  };
}
