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
  context?: string;
  contextTranslation?: string;
  topic?: string;
  level?: string;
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
    return data.filter((s: any) => s.english).map((s: any) => ({
      german: s.german,
      english: s.english,
      contentId: s.contentId || '',
      firstSeen: new Date().toISOString(),
      timesReviewed: 0,
      lastReviewed: null,
      mastery: 0 as const,
      ...(s.context && { context: s.context }),
      ...(s.contextTranslation && { contextTranslation: s.contextTranslation }),
      ...(s.topic && { topic: s.topic }),
      ...(s.level && { level: s.level }),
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
      // Always fetch seed first (instant, reliable)
      const seeded = await fetchSeedFallback();

      // Try DDB with 3s timeout
      let cloudData: VocabWord[] | null = null;
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        cloudData = await api.get<VocabWord[] | null>('/userstate/vocabulary');
        clearTimeout(timeout);
      } catch {}

      // Use DDB if it has more words, otherwise use seed
      if (cloudData && Array.isArray(cloudData) && cloudData.length > seeded.length) {
        setVocabulary(cloudData);
        saveCache(cloudData);
      } else if (seeded.length > 0) {
        setVocabulary(seeded);
        saveCache(seeded);
      }
      setLoading(false);
    })();
  }, []);

  const addWordsFromContent = useCallback((contentId: string, words: { german: string; english?: string }[]) => {
    setVocabulary(prev => {
      const existing = new Set(prev.map(w => w.german.toLowerCase()));
      const newWords: VocabWord[] = words
        .filter(w => w.english && !w.english.includes('(compound)') && w.german.length > 1 && !existing.has(w.german.toLowerCase()))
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
