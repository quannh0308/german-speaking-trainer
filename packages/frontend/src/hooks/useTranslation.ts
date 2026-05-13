import { useState, useCallback, useRef } from 'react';
import { translate } from '../services/translate-api';
import type { TranslationResult } from '../services/translate-api';

export interface UseTranslationReturn {
  /** The current translation result (null if not yet loaded or cleared) */
  translation: TranslationResult | null;
  /** Whether a translation request is in progress */
  loading: boolean;
  /** Error message if the translation request failed */
  error: string | null;
  /** Fetch translation for a given German word or phrase (uses cache if available) */
  fetchTranslation: (text: string) => Promise<TranslationResult | null>;
  /** Clear the current translation state */
  clear: () => void;
}

/**
 * In-memory translation cache shared across all hook instances.
 * Avoids redundant API calls for previously translated words/phrases.
 */
const translationCache = new Map<string, TranslationResult>();

/**
 * Custom hook that calls the translate API on word/phrase selection
 * and caches results in memory to avoid redundant API calls.
 *
 * Usage:
 * ```tsx
 * const { translation, loading, error, fetchTranslation, clear } = useTranslation();
 * // On word click:
 * await fetchTranslation('Hallo');
 * ```
 */
export function useTranslation(): UseTranslationReturn {
  const [translation, setTranslation] = useState<TranslationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Track the latest request to avoid stale responses overwriting newer ones
  const latestRequestRef = useRef<string | null>(null);

  const fetchTranslation = useCallback(async (text: string): Promise<TranslationResult | null> => {
    const normalizedText = text.trim();
    if (!normalizedText) {
      return null;
    }

    // Mark this as the latest request
    latestRequestRef.current = normalizedText;

    // Check cache first
    const cached = translationCache.get(normalizedText);
    if (cached) {
      setTranslation(cached);
      setLoading(false);
      setError(null);
      return cached;
    }

    // Fetch from API
    setLoading(true);
    setError(null);
    setTranslation(null);

    try {
      const result = await translate(normalizedText);

      // Only update state if this is still the latest request
      if (latestRequestRef.current === normalizedText) {
        translationCache.set(normalizedText, result);
        setTranslation(result);
        setLoading(false);
      }

      return result;
    } catch (err) {
      // Only update state if this is still the latest request
      if (latestRequestRef.current === normalizedText) {
        const message = err instanceof Error ? err.message : 'Translation failed';
        setError(message);
        setLoading(false);
      }
      return null;
    }
  }, []);

  const clear = useCallback(() => {
    latestRequestRef.current = null;
    setTranslation(null);
    setLoading(false);
    setError(null);
  }, []);

  return {
    translation,
    loading,
    error,
    fetchTranslation,
    clear,
  };
}
