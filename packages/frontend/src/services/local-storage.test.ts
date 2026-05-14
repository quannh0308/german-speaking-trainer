import { describe, it, expect, vi, beforeEach } from 'vitest';

const localStorageMock = {
  store: {} as Record<string, string>,
  getItem(key: string) { return this.store[key] ?? null; },
  setItem(key: string, value: string) { this.store[key] = value; },
  removeItem(key: string) { delete this.store[key]; },
  clear() { this.store = {}; },
  get length() { return Object.keys(this.store).length; },
  key(_i: number) { return null; },
};
Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock });

import { saveSessionScore, getScoreHistory, getCumulativeScore, getWeeklyScore, clearScores } from './local-storage';

describe('local-storage', () => {
  beforeEach(() => {
    localStorageMock.clear();
  });

  it('saves and retrieves session scores', () => {
    saveSessionScore({ sessionId: 's1', contentId: 'c1', totalScore: 80, maxScore: 100, completedAt: new Date().toISOString() });
    const history = getScoreHistory();
    expect(history).toHaveLength(1);
    expect(history[0].sessionId).toBe('s1');
  });

  it('calculates cumulative scores', () => {
    saveSessionScore({ sessionId: 's1', contentId: 'c1', totalScore: 80, maxScore: 100, completedAt: new Date().toISOString() });
    saveSessionScore({ sessionId: 's2', contentId: 'c2', totalScore: 60, maxScore: 100, completedAt: new Date().toISOString() });
    const cum = getCumulativeScore();
    expect(cum.totalScore).toBe(140);
    expect(cum.totalMaxScore).toBe(200);
    expect(cum.contentItemsCompleted).toBe(2);
  });

  it('counts unique content items', () => {
    saveSessionScore({ sessionId: 's1', contentId: 'c1', totalScore: 80, maxScore: 100, completedAt: new Date().toISOString() });
    saveSessionScore({ sessionId: 's2', contentId: 'c1', totalScore: 90, maxScore: 100, completedAt: new Date().toISOString() });
    const cum = getCumulativeScore();
    expect(cum.contentItemsCompleted).toBe(1);
  });

  it('calculates weekly scores for current week only', () => {
    const now = new Date();
    const lastWeek = new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000);
    saveSessionScore({ sessionId: 's1', contentId: 'c1', totalScore: 50, maxScore: 100, completedAt: now.toISOString() });
    saveSessionScore({ sessionId: 's2', contentId: 'c2', totalScore: 30, maxScore: 100, completedAt: lastWeek.toISOString() });
    const weekly = getWeeklyScore();
    expect(weekly.weeklyScore).toBe(50);
    expect(weekly.sessionsCompleted).toBe(1);
  });

  it('clears all scores', () => {
    saveSessionScore({ sessionId: 's1', contentId: 'c1', totalScore: 80, maxScore: 100, completedAt: new Date().toISOString() });
    clearScores();
    expect(getScoreHistory()).toHaveLength(0);
  });
});
