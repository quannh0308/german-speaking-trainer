import { describe, it, expect, beforeEach } from 'vitest';
import { saveSessionState, getSavedSessionState, clearSessionState } from './session-recovery';

describe('session-recovery', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns null when no saved state', () => {
    expect(getSavedSessionState('content-1')).toBeNull();
  });

  it('saves and retrieves session state', () => {
    const state = { contentId: 'content-1', segmentIndex: 3, scores: { 0: { score: 8, maxScore: 10 } }, savedAt: '2026-01-01T00:00:00Z' };
    saveSessionState(state);
    expect(getSavedSessionState('content-1')).toEqual(state);
  });

  it('returns null for different contentId', () => {
    saveSessionState({ contentId: 'content-1', segmentIndex: 2, scores: {}, savedAt: '2026-01-01T00:00:00Z' });
    expect(getSavedSessionState('content-2')).toBeNull();
  });

  it('clearSessionState removes saved state', () => {
    saveSessionState({ contentId: 'content-1', segmentIndex: 1, scores: {}, savedAt: '2026-01-01T00:00:00Z' });
    clearSessionState();
    expect(getSavedSessionState('content-1')).toBeNull();
  });
});
