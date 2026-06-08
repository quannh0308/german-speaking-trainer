import { useState, useCallback, useEffect, useRef } from 'react';
import { api } from '../services/api';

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

function loadCache(): VocabWord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return [];
}

function saveCache(words: VocabWord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(words));
}

function persistToCloud(words: VocabWord[]) {
  api.put('/userstate/vocabulary', words).catch(() => {});
}

async function fetchSeedFallback(): Promise<VocabWord[]> {
  try {
    const res = await fetch('/data/vocabulary-seed.json');
    if (!res.ok) return [];
    const data = await res.json();
    return data.filter((s: any) => s.english && !s.english.includes('(compound)') && s.english.trim().toLowerCase() !== s.german.replace(/[.,;:!?]+$/, '').toLowerCase()).map((s: any) => ({
      german: s.german,
      english: s.english,
      contentId: s.contentId || '',
      firstSeen: new Date().toISOString(),
      timesReviewed: 0,
      lastReviewed: null,
      mastery: 0 as const,
    }));
  } catch { return []; }
}

export function useVocabularyBank() {
  const [vocabulary, setVocabulary] = useState<VocabWord[]>(loadCache);
  const [loading, setLoading] = useState(true);
  const hasFetchedRef = useRef(false);

  useEffect(() => {
    if (hasFetchedRef.current) return;
    hasFetchedRef.current = true;

    (async () => {
      try {
        // Try DDB first
        const cloudData = await api.get<VocabWord[] | null>('/userstate/vocabulary');
        if (cloudData && Array.isArray(cloudData) && cloudData.length > 0) {
          setVocabulary(cloudData);
          saveCache(cloudData);
          setLoading(false);
          return;
        }
      } catch {}

      // If DDB empty/failed and localStorage empty, fetch seed
      if (loadCache().length === 0) {
        const seeded = await fetchSeedFallback();
        if (seeded.length > 0) {
          setVocabulary(seeded);
          saveCache(seeded);
          persistToCloud(seeded);
        }
      }
      setLoading(false);
    })();
  }, []);

  const addWordsFromContent = useCallback((contentId: string, words: { german: string; english?: string }[]) => {
    setVocabulary(prev => {
      const existing = new Set(prev.map(w => w.german.toLowerCase()));
      const newWords: VocabWord[] = words
        .filter(w => {
          if (!w.english || w.english.includes('(compound)') || w.german.length <= 1) return false;
          const cleanGerman = w.german.replace(/[.,;:!?]+$/, '');
          if (w.english.trim().toLowerCase() === cleanGerman.toLowerCase()) return false;
          return !existing.has(cleanGerman.toLowerCase());
        })
        .map(w => ({
          german: w.german.replace(/[.,;:!?]+$/, ''),
          english: w.english!,
          contentId,
          firstSeen: new Date().toISOString(),
          timesReviewed: 0,
          lastReviewed: null,
          mastery: 0,
        }));
      if (newWords.length === 0) return prev;
      const updated = [...prev, ...newWords];
      saveCache(updated);
      persistToCloud(updated);
      return updated;
    });
  }, []);

  const getVocabulary = useCallback(() => vocabulary, [vocabulary]);

  const updateWord = useCallback((german: string, updates: Partial<VocabWord>) => {
    setVocabulary(prev => {
      const updated = prev.map(w =>
        w.german.toLowerCase() === german.toLowerCase() ? { ...w, ...updates } : w
      );
      saveCache(updated);
      persistToCloud(updated);
      return updated;
    });
  }, []);

  const getVocabForContent = useCallback((contentIds: string[]) => {
    const set = new Set(contentIds);
    return vocabulary.filter(w => set.has(w.contentId));
  }, [vocabulary]);

  return { vocabulary, loading, addWordsFromContent, getVocabulary, updateWord, getVocabForContent };
}
