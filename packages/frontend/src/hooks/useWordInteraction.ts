import { useState, useCallback, useRef } from 'react';
import type { ContentWord } from '../services/content-api';
import { translate, getTTS } from '../services/translate-api';
import type { TranslationResult } from '../services/translate-api';

export interface WordInteractionState {
  /** Index of the currently active/highlighted word */
  activeWordIndex: number | null;
  /** The word data for the currently active word */
  activeWord: ContentWord | null;
  /** Translation result from the API (null if not yet loaded) */
  translation: TranslationResult | null;
  /** Whether the translation is currently loading */
  translationLoading: boolean;
  /** Error message if translation failed */
  translationError: string | null;
  /** Whether TTS audio is currently loading */
  ttsLoading: boolean;
  /** Error message if TTS failed */
  ttsError: string | null;
}

export interface UseWordInteractionReturn extends WordInteractionState {
  /** Handler to pass to SubtitleText's onWordClick prop */
  handleWordClick: (word: ContentWord, index: number) => void;
  /** Dismiss the active word selection and clear all state */
  dismiss: () => void;
  /** Replay the last TTS audio without re-fetching (for the popover Play button) */
  replayTTS: () => void;
}

/**
 * Custom hook managing word interaction state for the video overlay.
 * Handles highlighting, TTS playback, and translation fetching when a word is clicked.
 */
export function useWordInteraction(): UseWordInteractionReturn {
  const [activeWordIndex, setActiveWordIndex] = useState<number | null>(null);
  const [activeWord, setActiveWord] = useState<ContentWord | null>(null);
  const [translation, setTranslation] = useState<TranslationResult | null>(null);
  const [translationLoading, setTranslationLoading] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);

  // Track the current audio element so we can stop it on dismiss or new click
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Track the last TTS audio URL for replay without re-fetching
  const lastAudioUrlRef = useRef<string | null>(null);

  const dismiss = useCallback(() => {
    setActiveWordIndex(null);
    setActiveWord(null);
    setTranslation(null);
    setTranslationLoading(false);
    setTranslationError(null);
    setTtsLoading(false);
    setTtsError(null);

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
  }, []);

  const handleWordClick = useCallback((word: ContentWord, index: number) => {
    // If clicking the same word, dismiss it (toggle behavior)
    if (activeWordIndex === index) {
      dismiss();
      return;
    }

    // Stop any currently playing audio
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    // Set the active word immediately for highlighting
    setActiveWordIndex(index);
    setActiveWord(word);
    setTranslation(null);
    setTranslationError(null);
    setTtsError(null);

    // Trigger TTS playback
    setTtsLoading(true);
    getTTS(word.german)
      .then((result) => {
        lastAudioUrlRef.current = result.audioUrl;
        const audio = new Audio(result.audioUrl);
        audioRef.current = audio;
        audio.play().catch(() => {
          // Browser may block autoplay; silently ignore
        });
        setTtsLoading(false);
      })
      .catch((err) => {
        setTtsError(err instanceof Error ? err.message : 'TTS playback failed');
        setTtsLoading(false);
      });

    // Fetch translation
    setTranslationLoading(true);
    translate(word.german)
      .then((result) => {
        setTranslation(result);
        setTranslationLoading(false);
      })
      .catch((err) => {
        setTranslationError(err instanceof Error ? err.message : 'Translation failed');
        setTranslationLoading(false);
      });
  }, [activeWordIndex, dismiss]);

  const replayTTS = useCallback(() => {
    if (!lastAudioUrlRef.current) return;

    // Stop any currently playing audio
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    const audio = new Audio(lastAudioUrlRef.current);
    audioRef.current = audio;
    audio.play().catch(() => {
      // Browser may block autoplay; silently ignore
    });
  }, []);

  return {
    activeWordIndex,
    activeWord,
    translation,
    translationLoading,
    translationError,
    ttsLoading,
    ttsError,
    handleWordClick,
    dismiss,
    replayTTS,
  };
}
