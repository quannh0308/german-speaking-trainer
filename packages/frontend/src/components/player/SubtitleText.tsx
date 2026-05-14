import type { ContentSegment, ContentWord } from '../../services/api-provider';
import { getWordSelectionClassOverlay, type SelectionRange } from '../../utils/word-selection-styles';

export interface SubtitleTextProps {
  /** The current content segment to display */
  segment: ContentSegment | null;
  /** Callback when a word is clicked, receives the word object and its index */
  onWordClick?: (word: ContentWord, index: number) => void;
  /** Index of the currently highlighted word (e.g., after click) */
  activeWordIndex?: number | null;
  /** The current word/phrase selection range for highlighting */
  selectionRange?: SelectionRange | null;
  /** The segment index of this subtitle (used for selection matching) */
  segmentIndex?: number;
}

/**
 * SubtitleText renders the current segment's German text as subtitle-style text.
 * Each word is wrapped in a clickable span for inline translation/TTS interaction.
 * Designed to be rendered as a child of VideoOverlay at the bottom of the video.
 */
export default function SubtitleText({
  segment,
  onWordClick,
  activeWordIndex = null,
  selectionRange = null,
  segmentIndex = 0,
}: SubtitleTextProps) {
  if (!segment || segment.words.length === 0) {
    return null;
  }

  return (
    <p
      className="text-center text-white text-lg leading-relaxed select-none"
      style={{ textShadow: '0 1px 3px rgba(0,0,0,0.6)' }}
      aria-label="German subtitle text"
    >
      {segment.words.map((word, index) => {
        const selectionClass = getWordSelectionClassOverlay(index, segmentIndex, selectionRange);
        return (
          <span
            key={`${word.german}-${index}`}
            role="button"
            tabIndex={0}
            className={`inline-block mx-0.5 px-0.5 rounded cursor-pointer transition-colors duration-150
              hover:bg-white/20
              ${activeWordIndex === index ? 'bg-white/30 underline' : ''}
              ${selectionClass}`}
            onClick={() => onWordClick?.(word, index)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onWordClick?.(word, index);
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
  );
}
