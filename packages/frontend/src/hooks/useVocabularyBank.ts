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

/** Compact mastery record stored in DDB — only progress metadata, not full word data */
interface MasteryRecord {
  mastery: 0 | 1 | 2 | 3;
  timesReviewed: number;
  lastReviewed: string | null;
}

/** What we store in DDB: a map of german_word -> mastery state */
type MasteryMap = Record<string, MasteryRecord>;

const STORAGE_KEY = 'vocabulary_bank';
const MASTERY_KEY = 'vocabulary_mastery';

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

/** Extract mastery state from words into a compact map for DDB storage */
function extractMasteryMap(words: VocabWord[]): MasteryMap {
  const map: MasteryMap = {};
  for (const w of words) {
    if (w.timesReviewed > 0 || w.mastery > 0) {
      map[w.german.toLowerCase()] = {
        mastery: w.mastery,
        timesReviewed: w.timesReviewed,
        lastReviewed: w.lastReviewed,
      };
    }
  }
  return map;
}

/** Merge mastery data from DDB into seed words */
function mergeMasteryIntoWords(words: VocabWord[], mastery: MasteryMap): VocabWord[] {
  return words.map(w => {
    const m = mastery[w.german.toLowerCase()];
    if (m) {
      return { ...w, mastery: m.mastery, timesReviewed: m.timesReviewed, lastReviewed: m.lastReviewed };
    }
    return w;
  });
}

/** Persist ONLY mastery deltas to DDB — compact, well under 400KB */
function persistMasteryToCloud(words: VocabWord[]) {
  const map = extractMasteryMap(words);
  if (Object.keys(map).length === 0) return;
  api.put('/userstate/vocabulary', map).catch(() => {});
}

/** Save mastery map to localStorage for fast reload */
function saveMasteryCache(words: VocabWord[]) {
  const map = extractMasteryMap(words);
  localStorage.setItem(MASTERY_KEY, JSON.stringify(map));
}

function loadMasteryCache(): MasteryMap {
  try {
    const raw = localStorage.getItem(MASTERY_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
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
  const [vocabulary, setVocabulary] = useState<VocabWord[]>(() => {
    // Instant: merge cached mastery into cached words
    const cached = loadCache();
    if (cached.length > 0) {
      const mastery = loadMasteryCache();
      return Object.keys(mastery).length > 0 ? mergeMasteryIntoWords(cached, mastery) : cached;
    }
    return [];
  });
  const [loading, setLoading] = useState(true);
  const hasFetchedRef = useRef(false);

  useEffect(() => {
    if (hasFetchedRef.current) return;
    hasFetchedRef.current = true;

    (async () => {
      // 1. Fetch seed (instant, reliable, no auth needed)
      const seeded = await fetchSeedFallback();

      // 2. Try to fetch mastery map from DDB (3s timeout)
      let cloudMastery: MasteryMap | null = null;
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        const data = await api.get<MasteryMap | null>('/userstate/vocabulary');
        clearTimeout(timeout);
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          cloudMastery = data;
        }
      } catch {}

      // 3. Determine best mastery source: cloud > localStorage cache
      const localMastery = loadMasteryCache();
      const mastery = cloudMastery && Object.keys(cloudMastery).length > 0
        ? cloudMastery
        : localMastery;

      // 4. Merge mastery into seed words
      const words = seeded.length > 0 ? seeded : loadCache();
      const merged = Object.keys(mastery).length > 0
        ? mergeMasteryIntoWords(words, mastery)
        : words;

      setVocabulary(merged);
      saveCache(merged);
      saveMasteryCache(merged);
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
      saveMasteryCache(updated);
      persistMasteryToCloud(updated);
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
      saveMasteryCache(updated);
      persistMasteryToCloud(updated);
      return updated;
    });
  }, []);

  const getVocabForContent = useCallback((contentIds: string[]) => {
    const set = new Set(contentIds);
    return vocabulary.filter(w => set.has(w.contentId));
  }, [vocabulary]);

  return { vocabulary, loading, addWordsFromContent, getVocabulary, updateWord, getVocabForContent };
}
