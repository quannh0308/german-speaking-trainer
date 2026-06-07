import type { VocabWord } from './useVocabularyBank';

const SEEDED_KEY = 'vocab_seeded_v3';
const STORAGE_KEY = 'vocabulary_bank';

export async function seedVocabularyBank() {
  if (localStorage.getItem(SEEDED_KEY)) return;

  const resp = await fetch('/data/vocabulary-seed.json');
  if (!resp.ok) return;
  const seeds: { german: string; english: string; contentId: string; ipa?: string }[] = await resp.json();

  const existing: VocabWord[] = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  const existingKeys = new Set(existing.map(w => w.german.toLowerCase()));

  const newWords: VocabWord[] = seeds
    .filter(s => !existingKeys.has(s.german.toLowerCase()))
    .map(s => ({
      german: s.german,
      english: s.english,
      contentId: s.contentId,
      firstSeen: new Date().toISOString(),
      timesReviewed: 0,
      lastReviewed: null,
      mastery: 0 as const,
    }));

  if (newWords.length > 0) {
    const updated = [...existing, ...newWords];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  }

  localStorage.setItem(SEEDED_KEY, 'true');
}
