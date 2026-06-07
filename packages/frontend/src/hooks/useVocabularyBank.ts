import { useState, useCallback } from 'react';
import { saveToCloud } from "../services/user-state-sync";

export interface VocabWord {
  german: string;
  english: string;
  contentId: string;
  firstSeen: string;
  timesReviewed: number;
  lastReviewed: string | null;
  mastery: 0 | 1 | 2 | 3;
}

const STORAGE_KEY = 'vocabulary_bank';

function loadBank(): VocabWord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveBank(words: VocabWord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(words)); saveToCloud("vocabulary", words);
}

export function useVocabularyBank() {
  const [vocabulary, setVocabulary] = useState<VocabWord[]>(loadBank);

  const addWordsFromContent = useCallback((contentId: string, words: { german: string; english?: string }[]) => {
    setVocabulary(prev => {
      const existing = new Set(prev.map(w => w.german.toLowerCase()));
      const newWords: VocabWord[] = words
        .filter(w => !existing.has(w.german.toLowerCase()))
        .map(w => ({
          german: w.german,
          english: w.english || '',
          contentId,
          firstSeen: new Date().toISOString(),
          timesReviewed: 0,
          lastReviewed: null,
          mastery: 0,
        }));
      if (newWords.length === 0) return prev;
      const updated = [...prev, ...newWords];
      saveBank(updated);
      return updated;
    });
  }, []);

  const getVocabulary = useCallback(() => loadBank(), []);

  const updateWord = useCallback((german: string, updates: Partial<VocabWord>) => {
    setVocabulary(prev => {
      const updated = prev.map(w =>
        w.german.toLowerCase() === german.toLowerCase() ? { ...w, ...updates } : w
      );
      saveBank(updated);
      return updated;
    });
  }, []);

  const getVocabForContent = useCallback((contentIds: string[]) => {
    const set = new Set(contentIds);
    return loadBank().filter(w => set.has(w.contentId));
  }, []);

  return { vocabulary, addWordsFromContent, getVocabulary, updateWord, getVocabForContent };
}
