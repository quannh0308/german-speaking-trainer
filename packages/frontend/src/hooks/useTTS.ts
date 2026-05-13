import { useState, useCallback, useRef } from 'react';
import { getTTS } from '../services/translate-api';

export interface UseTTSReturn {
  /** Whether a TTS request is in progress */
  loading: boolean;
  /** Error message if the TTS request or playback failed */
  error: string | null;
  /** Whether audio is currently playing */
  playing: boolean;
  /** Speak a German word or phrase — fetches audio URL and plays it */
  speak: (text: string) => Promise<void>;
  /** Replay the last spoken audio without re-fetching */
  replay: () => void;
  /** Stop any currently playing audio and clear state */
  stop: () => void;
}

/**
 * In-memory TTS audio URL cache shared across all hook instances.
 * Avoids redundant API calls for previously requested words/phrases.
 */
const ttsCache = new Map<string, string>();

/**
 * Custom hook that calls the TTS API (POST /tts) with a German word or phrase,
 * receives a presigned S3 audio URL, and plays it via the HTML5 Audio element.
 *
 * Features:
 * - Caches audio URLs to avoid redundant API calls
 * - Provides loading/error/playing state
 * - Supports replay without re-fetching
 * - Stops previous audio when a new speak() call is made
 *
 * Usage:
 * ```tsx
 * const { speak, replay, stop, loading, error, playing } = useTTS();
 * // On word click:
 * await speak('Guten Morgen');
 * // To replay:
 * replay();
 * ```
 */
export function useTTS(): UseTTSReturn {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  // Track the current Audio element for stop/replay
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Track the latest request to avoid stale responses
  const latestRequestRef = useRef<string | null>(null);
  // Track the last audio URL for replay
  const lastUrlRef = useRef<string | null>(null);

  /**
   * Play audio from a URL, managing the playing state and event listeners.
   */
  const playAudio = useCallback((url: string) => {
    // Stop any currently playing audio
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    const audio = new Audio(url);
    audioRef.current = audio;
    lastUrlRef.current = url;

    audio.addEventListener('play', () => setPlaying(true));
    audio.addEventListener('ended', () => setPlaying(false));
    audio.addEventListener('pause', () => setPlaying(false));
    audio.addEventListener('error', () => {
      setPlaying(false);
      setError('Audio playback failed');
    });

    audio.play().catch(() => {
      // Browser may block autoplay; update state accordingly
      setPlaying(false);
    });
  }, []);

  const speak = useCallback(async (text: string): Promise<void> => {
    const normalizedText = text.trim();
    if (!normalizedText) {
      return;
    }

    // Mark this as the latest request
    latestRequestRef.current = normalizedText;

    // Stop any currently playing audio
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    // Check cache first
    const cached = ttsCache.get(normalizedText);
    if (cached) {
      setLoading(false);
      setError(null);
      playAudio(cached);
      return;
    }

    // Fetch from API
    setLoading(true);
    setError(null);
    setPlaying(false);

    try {
      const result = await getTTS(normalizedText);

      // Only update state if this is still the latest request
      if (latestRequestRef.current === normalizedText) {
        ttsCache.set(normalizedText, result.audioUrl);
        setLoading(false);
        playAudio(result.audioUrl);
      }
    } catch (err) {
      // Only update state if this is still the latest request
      if (latestRequestRef.current === normalizedText) {
        const message = err instanceof Error ? err.message : 'TTS request failed';
        setError(message);
        setLoading(false);
      }
    }
  }, [playAudio]);

  const replay = useCallback(() => {
    if (lastUrlRef.current) {
      setError(null);
      playAudio(lastUrlRef.current);
    }
  }, [playAudio]);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    latestRequestRef.current = null;
    setPlaying(false);
    setLoading(false);
    setError(null);
  }, []);

  return {
    loading,
    error,
    playing,
    speak,
    replay,
    stop,
  };
}
