import { useEffect, useRef } from 'react';
import type { ContentSegment, ContentWord } from '../../services/api-provider';
import { getWordSelectionClass, type SelectionRange } from '../../utils/word-selection-styles';

/**
 * Formats a time in milliseconds to M:SS (e.g., "0:05", "1:23", "12:07").
 */
function formatTimestamp(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export interface TranscriptPanelProps {
  /** All segments for the current content item */
  segments: ContentSegment[];
  /** Index of the currently playing segment */
  currentSegmentIndex: number;
  /** Callback when a word is clicked in any segment */
  onWordClick?: (word: ContentWord, wordIndex: number, segmentIndex: number) => void;
  /** Index of the currently highlighted word (after click) */
  activeWordIndex?: number | null;
  /** Index of the segment containing the active word */
  activeSegmentIndex?: number | null;
  /** The current word/phrase selection range for highlighting */
  selectionRange?: SelectionRange | null;
}

/**
 * TranscriptPanel renders a scrollable list of all content segments below the
 * video/cover-image player. Each segment is displayed as a distinct row showing
 * its German text with each word as a clickable span for translation/TTS.
 *
 * The current segment is highlighted with a distinct blue background and a left
 * border accent. When the current segment changes, the panel auto-scrolls to
 * keep the active segment visible.
 *
 * Each word is rendered as a clickable span with hover highlight and keyboard
 * support (Enter/Space). Clicking a word triggers the onWordClick callback for
 * inline translation and TTS playback.
 */
export default function TranscriptPanel({
  segments,
  currentSegmentIndex,
  onWordClick,
  activeWordIndex = null,
  activeSegmentIndex = null,
  selectionRange = null,
}: TranscriptPanelProps) {
  const segmentRefs = useRef<(HTMLLIElement | null)[]>([]);
  const isInitialRender = useRef(true);

  useEffect(() => {
    // Skip auto-scroll on initial render to avoid jarring jumps
    if (isInitialRender.current) {
      isInitialRender.current = false;
      return;
    }

    const activeElement = segmentRefs.current[currentSegmentIndex];
    if (activeElement) {
      activeElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [currentSegmentIndex]);

  if (segments.length === 0) {
    return null;
  }

  return (
    <div
      className="mt-4 max-h-64 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-sm"
      role="region"
      aria-label="Transcript"
    >
      <ul className="divide-y divide-gray-100">
        {segments.map((segment, segmentIndex) => {
          const isActive = segmentIndex === currentSegmentIndex;
          return (
            <li
              key={segmentIndex}
              ref={(el) => { segmentRefs.current[segmentIndex] = el; }}
              className={`px-4 py-3 text-sm leading-relaxed transition-colors duration-150 ${
                isActive
                  ? 'border-l-4 border-l-blue-500 bg-blue-100 font-medium text-gray-900'
                  : 'border-l-4 border-l-transparent text-gray-700'
              }`}
              aria-current={isActive ? 'true' : undefined}
            >
              <span className="mb-1 block text-xs text-gray-400">
                <span className="mr-2 font-medium">{segmentIndex + 1}</span>
                <span>{formatTimestamp(segment.startTime)} – {formatTimestamp(segment.endTime)}</span>
              </span>
              <p className="flex flex-wrap gap-y-1">
                {segment.words.map((word, wordIndex) => {
                  const isActiveWord =
                    activeSegmentIndex === segmentIndex &&
                    activeWordIndex === wordIndex;
                  const selectionClass = getWordSelectionClass(wordIndex, segmentIndex, selectionRange);
                  return (
                    <span
                      key={`${word.german}-${wordIndex}`}
                      role="button"
                      tabIndex={0}
                      className={`inline-block mx-0.5 px-1 rounded cursor-pointer transition-colors duration-150
                        hover:bg-blue-200
                        ${isActiveWord ? 'bg-blue-300 underline font-semibold' : ''}
                        ${selectionClass}`}
                      onClick={() => onWordClick?.(word, wordIndex, segmentIndex)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onWordClick?.(word, wordIndex, segmentIndex);
                        }
                      }}
                      aria-label={`German word: ${word.german}`}
                      aria-selected={selectionClass !== '' || undefined}
                    >
                      {word.german}
                    </span>
                  );
                })}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
