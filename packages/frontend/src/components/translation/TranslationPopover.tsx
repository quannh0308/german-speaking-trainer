import type { TranslationResult } from '../../services/translate-api';
import type { PopoverPosition } from '../../hooks/usePopoverPosition';

export interface TranslationPopoverProps {
  /** The German word or phrase being translated */
  germanText: string;
  /** Translation result from the API (null while loading) */
  translation: TranslationResult | null;
  /** Whether the translation is currently loading */
  loading: boolean;
  /** Error message if translation failed */
  error: string | null;
  /** Whether TTS audio is currently loading */
  ttsLoading: boolean;
  /** Callback to replay TTS audio */
  onPlayTTS: () => void;
  /** Calculated position from usePopoverPosition hook (optional — if omitted, no inline positioning is applied) */
  position?: PopoverPosition | null;
}

/**
 * TranslationPopover displays a floating popover with:
 * - English translation of the selected German word/phrase
 * - Part of speech (if available)
 * - A TTS play button to hear the pronunciation
 *
 * This component handles only rendering — positioning and dismiss logic
 * are managed by the parent component.
 */
export default function TranslationPopover({
  germanText,
  translation,
  loading,
  error,
  ttsLoading,
  onPlayTTS,
  position,
}: TranslationPopoverProps) {
  // Build inline style for absolute positioning when position is provided
  const positionStyle: React.CSSProperties | undefined = position
    ? {
        left: `${position.left}px`,
        top: `${position.top}px`,
      }
    : undefined;

  return (
    <div
      role="tooltip"
      aria-label={`Translation for: ${germanText}`}
      className="absolute z-50 w-64 rounded-lg bg-gray-900 text-white shadow-xl border border-gray-700 p-3 text-sm"
      style={positionStyle}
    >
      {/* Arrow indicator — points down when popover is above, points up when below */}
      {(!position || position.placement === 'above') && (
        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3 h-3 bg-gray-900 border-r border-b border-gray-700 rotate-45" />
      )}
      {position?.placement === 'below' && (
        <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-3 h-3 bg-gray-900 border-l border-t border-gray-700 rotate-45" />
      )}

      {/* German word header */}
      <div className="flex items-center justify-between mb-2">
        <span className="font-semibold text-indigo-300 text-base">
          {germanText}
        </span>
        <button
          type="button"
          onClick={onPlayTTS}
          disabled={ttsLoading}
          aria-label={`Play pronunciation of ${germanText}`}
          className="flex items-center justify-center w-8 h-8 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {ttsLoading ? (
            <LoadingSpinner />
          ) : (
            <SpeakerIcon />
          )}
        </button>
      </div>

      {/* Content area */}
      {loading && (
        <div className="flex items-center gap-2 text-gray-400">
          <LoadingSpinner />
          <span>Translating…</span>
        </div>
      )}

      {error && (
        <p className="text-red-400 text-xs">{error}</p>
      )}

      {translation && (
        <div className="space-y-1">
          {/* Part of speech */}
          {translation.partOfSpeech && (
            <span className="inline-block px-2 py-0.5 text-xs font-medium rounded bg-gray-700 text-gray-300">
              {translation.partOfSpeech}
            </span>
          )}

          {/* English translation */}
          <p className="text-white text-sm leading-snug">
            {translation.translation}
          </p>

          {/* Example usage */}
          {translation.exampleUsage && (
            <p className="text-gray-400 text-xs italic mt-1">
              {translation.exampleUsage}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Small loading spinner SVG */
function LoadingSpinner() {
  return (
    <svg
      className="animate-spin h-4 w-4 text-current"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}

/** Speaker/volume icon SVG */
function SpeakerIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4"
      aria-hidden="true"
    >
      <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 001.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06zM18.584 5.106a.75.75 0 011.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 01-1.06-1.06 8.25 8.25 0 000-11.668.75.75 0 010-1.06z" />
      <path d="M15.932 7.757a.75.75 0 011.061 0 6 6 0 010 8.486.75.75 0 01-1.06-1.061 4.5 4.5 0 000-6.364.75.75 0 010-1.06z" />
    </svg>
  );
}
