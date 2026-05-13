/**
 * Utility for determining word selection highlight styles.
 *
 * When a word or phrase is selected via the useWordSelection hook, the selected
 * word spans should be visually highlighted with a distinct background color.
 */

export interface SelectionRange {
  /** Start index of the selection within the segment */
  startIndex: number;
  /** End index (inclusive) of the selection within the segment */
  endIndex: number;
  /** The segment index containing the selection */
  segmentIndex: number;
}

/**
 * Determines whether a word at a given index within a segment is part of the
 * current selection range.
 */
export function isWordSelected(
  wordIndex: number,
  segmentIndex: number,
  selection: SelectionRange | null
): boolean {
  if (!selection) return false;
  if (selection.segmentIndex !== segmentIndex) return false;
  return wordIndex >= selection.startIndex && wordIndex <= selection.endIndex;
}

/**
 * Returns the Tailwind CSS class string for a word based on its selection state.
 *
 * - Selected words get a distinct indigo background highlight
 * - Non-selected words get an empty string (no additional styling)
 *
 * Use this in word span className alongside existing hover/active styles.
 */
export function getWordSelectionClass(
  wordIndex: number,
  segmentIndex: number,
  selection: SelectionRange | null
): string {
  if (isWordSelected(wordIndex, segmentIndex, selection)) {
    return 'bg-indigo-500/30 ring-1 ring-indigo-400/50 rounded';
  }
  return '';
}

/**
 * Variant for the video overlay subtitle text (white text on dark background).
 * Uses a lighter highlight that contrasts well against the dark overlay.
 */
export function getWordSelectionClassOverlay(
  wordIndex: number,
  segmentIndex: number,
  selection: SelectionRange | null
): string {
  if (isWordSelected(wordIndex, segmentIndex, selection)) {
    return 'bg-indigo-400/40 ring-1 ring-indigo-300/60 rounded';
  }
  return '';
}
