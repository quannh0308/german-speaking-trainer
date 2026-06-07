import { useCallback } from 'react';
import { saveToCloud } from "../services/user-state-sync";

const STORAGE_KEY = 'german_streak';
const DAILY_GOAL = 5;

export type ActivityType = 'speaking' | 'practice' | 'srs_review' | 'grammar' | 'dictation' | 'dialog';

interface StreakData {
  current: number;
  longest: number;
  todayCount: number;
  lastActiveDate: string; // YYYY-MM-DD
  history: string[]; // dates with activity
}

function getToday(): string {
  return new Date().toISOString().split('T')[0];
}

function getYesterday(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().split('T')[0];
}

function loadStreak(): StreakData {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return { current: 0, longest: 0, todayCount: 0, lastActiveDate: '', history: [] };
  return JSON.parse(raw);
}

function saveStreak(data: StreakData): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); saveToCloud("streak", data);
}

export function useStreak() {

  const checkStreakAlive = useCallback((): boolean => {
    const d = loadStreak();
    const today = getToday();
    return d.lastActiveDate === today || d.lastActiveDate === getYesterday();
  }, []);

  const recordActivity = useCallback((_type: ActivityType) => {
    const d = loadStreak();
    const today = getToday();

    if (d.lastActiveDate !== today) {
      // New day — check if streak continues or breaks
      if (d.lastActiveDate === getYesterday()) {
        // Streak alive, check if yesterday met goal
        // (streak already incremented when goal was met)
      } else if (d.lastActiveDate && d.lastActiveDate !== today) {
        // Missed a day — streak breaks
        d.current = 0;
      }
      d.todayCount = 0;
      d.lastActiveDate = today;
    }

    d.todayCount++;

    // Streak increments when daily goal is met
    if (d.todayCount === DAILY_GOAL) {
      d.current++;
      d.longest = Math.max(d.longest, d.current);
      if (!d.history.includes(today)) d.history.push(today);
    }

    saveStreak(d);
    return d;
  }, []);

  const getStreak = useCallback(() => {
    const d = loadStreak();
    // If last active was before yesterday, streak is broken
    if (d.lastActiveDate && d.lastActiveDate !== getToday() && d.lastActiveDate !== getYesterday()) {
      d.current = 0;
      saveStreak(d);
    }
    return d;
  }, []);

  const getDailyProgress = useCallback(() => {
    const d = loadStreak();
    const today = getToday();
    const count = d.lastActiveDate === today ? d.todayCount : 0;
    return { count, goal: DAILY_GOAL, met: count >= DAILY_GOAL };
  }, []);

  return { recordActivity, getStreak, getDailyProgress, checkStreakAlive, DAILY_GOAL };
}
