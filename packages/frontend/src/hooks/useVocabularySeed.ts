import type { VocabWord } from './useVocabularyBank';

const SEEDED_KEY = 'vocab_seeded_v4';
const STORAGE_KEY = 'vocabulary_bank';

// Import seed data at build time
const seedModules = import.meta.glob('/data/vocabulary-seed.json', { eager: true }) as Record<string, any>;
const seedData: { german: string; english: string; contentId: string }[] = 
  Object.values(seedModules).map((m: any) => m.default ?? m)[0] ?? [];

export function seedVocabularyBank() {
  if (localStorage.getItem(SEEDED_KEY)) return;
  if (!seedData.length) return;

  const existing: VocabWord[] = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  const existingKeys = new Set(existing.map(w => w.german.toLowerCase()));

  const newWords: VocabWord[] = seedData
    .filter(s => s.english && !existingKeys.has(s.german.toLowerCase()))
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
