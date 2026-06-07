import { useCallback } from 'react';
import { saveToCloud } from "../services/user-state-sync";

const STORAGE_KEY = 'german_badges';

export interface Badge {
  id: string;
  name: string;
  emoji: string;
  description: string;
  condition: () => boolean;
}

function getStreak(): number {
  const raw = localStorage.getItem('german_streak');
  if (!raw) return 0;
  return JSON.parse(raw).current ?? 0;
}

function getVocabCount(): number {
  const raw = localStorage.getItem('vocabulary_bank');
  if (!raw) return 0;
  return JSON.parse(raw).length ?? 0;
}

function getSpokenCount(): number {
  // Count unique content items with scores
  const keys = Object.keys(localStorage).filter(k => k.startsWith('score_'));
  return keys.length;
}

function getTotalContentCount(): number {
  const raw = localStorage.getItem('content_items_count');
  return raw ? parseInt(raw, 10) : 302;
}

const BADGE_DEFINITIONS: Badge[] = [
  {
    id: 'first-speak',
    name: 'First Words',
    emoji: '🗣️',
    description: 'Speak your first content item',
    condition: () => getSpokenCount() >= 1,
  },
  {
    id: 'streak-7',
    name: 'Casual',
    emoji: '🔥',
    description: '7-day streak',
    condition: () => getStreak() >= 7,
  },
  {
    id: 'streak-30',
    name: 'Dedicated',
    emoji: '💪',
    description: '30-day streak',
    condition: () => getStreak() >= 30,
  },
  {
    id: 'words-100',
    name: 'Wortschatz',
    emoji: '📚',
    description: '100 words in vocabulary',
    condition: () => getVocabCount() >= 100,
  },
  {
    id: 'words-500',
    name: 'Polyglot',
    emoji: '🎓',
    description: '500 words in vocabulary',
    condition: () => getVocabCount() >= 500,
  },
  {
    id: 'grammar-complete-a1',
    name: 'Grammar Nerd',
    emoji: '✏️',
    description: 'Complete all A1 grammar drills',
    condition: () => {
      const raw = localStorage.getItem('grammar_a1_complete');
      return raw === 'true';
    },
  },
  {
    id: 'all-content-spoken',
    name: 'Completionist',
    emoji: '🏆',
    description: 'Speak all content items',
    condition: () => getSpokenCount() >= getTotalContentCount(),
  },
];

function loadUnlocked(): string[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  return JSON.parse(raw);
}

function saveUnlocked(ids: string[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(ids)); saveToCloud("badges", ids);
}

export function useBadges() {
  const checkAndUnlock = useCallback((): string[] => {
    const unlocked = loadUnlocked();
    const newlyUnlocked: string[] = [];

    for (const badge of BADGE_DEFINITIONS) {
      if (!unlocked.includes(badge.id) && badge.condition()) {
        unlocked.push(badge.id);
        newlyUnlocked.push(badge.id);
      }
    }

    if (newlyUnlocked.length > 0) saveUnlocked(unlocked);
    return newlyUnlocked;
  }, []);

  const getUnlockedBadges = useCallback((): Badge[] => {
    const unlocked = loadUnlocked();
    return BADGE_DEFINITIONS.filter(b => unlocked.includes(b.id));
  }, []);

  const getAllBadges = useCallback((): (Badge & { unlocked: boolean })[] => {
    const unlocked = loadUnlocked();
    return BADGE_DEFINITIONS.map(b => ({ ...b, unlocked: unlocked.includes(b.id) }));
  }, []);

  return { checkAndUnlock, getUnlockedBadges, getAllBadges, BADGE_DEFINITIONS };
}
