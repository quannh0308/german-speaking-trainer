import { useState, useCallback } from 'react';
import { saveToCloud } from "../services/user-state-sync";

export interface SRSCard {
  word: string;
  interval: number;      // days until next review
  ease: number;          // ease factor (>=1.3)
  repetitions: number;   // consecutive correct answers
  nextReview: string;    // ISO date string
  lastReview: string;    // ISO date string
}

export interface SRSStats {
  total: number;
  due: number;
  learning: number;
  mature: number;
}

type SRSState = Record<string, SRSCard>;

const STORAGE_KEY = 'srs-state';

function loadState(): SRSState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

function saveState(state: SRSState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); saveToCloud("srs", state);
}

// SM-2 intervals for first ratings
const RATING_INTERVALS: Record<number, number> = {
  1: 1 / 1440,   // 1 minute in days
  2: 10 / 1440,  // 10 minutes in days
  3: 1,           // 1 day
  4: 4,           // 4 days
};

function sm2(card: SRSCard | undefined, rating: number): SRSCard {
  const now = new Date().toISOString();
  const defaults: SRSCard = {
    word: '',
    interval: 0,
    ease: 2.5,
    repetitions: 0,
    nextReview: now,
    lastReview: now,
  };
  const c = card ?? defaults;

  if (rating < 3) {
    // Failed — reset repetitions
    const interval = RATING_INTERVALS[rating] ?? (1 / 1440);
    const nextReview = new Date(Date.now() + interval * 86400000).toISOString();
    return { ...c, repetitions: 0, interval, nextReview, lastReview: now, ease: Math.max(1.3, c.ease - 0.2) };
  }

  // Passed
  let newInterval: number;
  const newReps = c.repetitions + 1;
  if (newReps === 1) {
    newInterval = RATING_INTERVALS[rating] ?? 1;
  } else if (newReps === 2) {
    newInterval = 6;
  } else {
    newInterval = c.interval * c.ease;
  }

  const easeAdjust = 0.1 - (5 - rating) * (0.08 + (5 - rating) * 0.02);
  const newEase = Math.max(1.3, c.ease + easeAdjust);
  const nextReview = new Date(Date.now() + newInterval * 86400000).toISOString();

  return { ...c, interval: newInterval, ease: newEase, repetitions: newReps, nextReview, lastReview: now };
}

export function useSpacedRepetition() {
  const [state, setState] = useState<SRSState>(loadState);

  const rateSRS = useCallback((word: string, rating: number) => {
    setState(prev => {
      const card = prev[word];
      const updated = sm2(card, rating);
      updated.word = word;
      const next = { ...prev, [word]: updated };
      saveState(next);
      return next;
    });
  }, []);

  const getDueWords = useCallback((): string[] => {
    const now = Date.now();
    return Object.values(state)
      .filter(card => new Date(card.nextReview).getTime() <= now)
      .sort((a, b) => new Date(a.nextReview).getTime() - new Date(b.nextReview).getTime())
      .map(c => c.word);
  }, [state]);

  const getSRSStats = useCallback((): SRSStats => {
    const cards = Object.values(state);
    const now = Date.now();
    const due = cards.filter(c => new Date(c.nextReview).getTime() <= now).length;
    const mature = cards.filter(c => c.interval >= 21).length;
    return { total: cards.length, due, learning: cards.length - mature, mature };
  }, [state]);

  const ensureCard = useCallback((word: string) => {
    setState(prev => {
      if (prev[word]) return prev;
      const card: SRSCard = {
        word,
        interval: 0,
        ease: 2.5,
        repetitions: 0,
        nextReview: new Date().toISOString(),
        lastReview: new Date().toISOString(),
      };
      const next = { ...prev, [word]: card };
      saveState(next);
      return next;
    });
  }, []);

  return { state, rateSRS, getDueWords, getSRSStats, ensureCard };
}
