import { useCallback } from 'react';
import { saveToCloud } from "../services/user-state-sync";

const STORAGE_KEY = 'german_xp';

export type XPSource = 'speaking' | 'practice' | 'srs_review' | 'grammar' | 'dictation' | 'dialog';

export const XP_VALUES: Record<XPSource, number> = {
  speaking: 15,
  practice: 10,
  srs_review: 1,
  grammar: 8,
  dictation: 5,
  dialog: 20,
};

interface XPEntry {
  amount: number;
  source: XPSource;
  date: string; // YYYY-MM-DD
  timestamp: number;
}

interface XPData {
  total: number;
  entries: XPEntry[];
}

function getToday(): string {
  return new Date().toISOString().split('T')[0];
}

function loadXP(): XPData {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return { total: 0, entries: [] };
  return JSON.parse(raw);
}

function saveXP(data: XPData): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); saveToCloud("xp", data);
}

export function useXP() {
  const addXP = useCallback((amount: number, source: XPSource) => {
    const data = loadXP();
    data.total += amount;
    data.entries.push({ amount, source, date: getToday(), timestamp: Date.now() });
    saveXP(data);
    return data.total;
  }, []);

  const getTotalXP = useCallback((): number => {
    return loadXP().total;
  }, []);

  const getTodayXP = useCallback((): number => {
    const today = getToday();
    return loadXP().entries
      .filter(e => e.date === today)
      .reduce((sum, e) => sum + e.amount, 0);
  }, []);

  return { addXP, getTotalXP, getTodayXP, XP_VALUES };
}
