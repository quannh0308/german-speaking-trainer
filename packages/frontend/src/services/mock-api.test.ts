import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock local-data module
vi.mock('./local-data', () => ({
  listContent: vi.fn(() => ({
    items: [
      { id: 'sample-daily-001', title: 'Im Supermarkt', topic: 'daily', difficulty: 'beginner', mediaType: 'audio-with-image', mediaUrl: '', coverImageUrl: '', license: 'owned', sourceAttribution: '', monetizable: true, totalSegments: 1, maxScore: 100, createdAt: '' },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
  })),
  getContent: vi.fn((id: string) => {
    if (id === 'sample-daily-001') {
      return {
        id: 'sample-daily-001', title: 'Im Supermarkt', topic: 'daily', difficulty: 'beginner',
        mediaType: 'audio-with-image', mediaUrl: '', coverImageUrl: '', license: 'owned',
        sourceAttribution: '', monetizable: true, totalSegments: 1, maxScore: 100, createdAt: '',
        segments: [{
          germanText: 'Guten Tag', englishTranslation: 'Good day', startTime: 0, endTime: 900,
          words: [{ german: 'Guten', english: 'Good', startTime: 0, endTime: 500 }, { german: 'Tag', english: 'day', startTime: 500, endTime: 900 }],
        }],
      };
    }
    return null;
  }),
}));

// Mock localStorage
const localStorageMock = { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn(), length: 0, key: vi.fn() };
Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock });

import {
  getMockUser, isAuthenticated, listContent, getContent,
  createSession, getSession, analyzeRecording,
  getScoresSummary, getTTS, translate, generateExercises, submitExercises,
} from './mock-api';

describe('mock-api', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorageMock.getItem.mockReturnValue(null);
  });

  describe('auth', () => {
    it('returns hardcoded mock user', () => {
      expect(getMockUser().userId).toBe('local-dev-user');
    });

    it('always returns authenticated', () => {
      expect(isAuthenticated()).toBe(true);
    });
  });

  describe('content', () => {
    it('listContent returns local data', async () => {
      const result = await listContent();
      expect(result.items).toHaveLength(1);
    });

    it('getContent returns detail for valid ID', async () => {
      const detail = await getContent('sample-daily-001');
      expect(detail.segments).toHaveLength(1);
    });

    it('getContent throws for invalid ID', async () => {
      await expect(getContent('nonexistent')).rejects.toThrow('Content not found');
    });
  });

  describe('sessions', () => {
    it('creates and retrieves sessions', async () => {
      const session = await createSession('sample-daily-001');
      expect(session.id).toContain('mock-session');
      expect(session.status).toBe('active');

      const retrieved = await getSession(session.id);
      expect(retrieved.contentId).toBe('sample-daily-001');
    });

    it('throws for unknown session', async () => {
      await expect(getSession('nonexistent')).rejects.toThrow('Session not found');
    });
  });

  describe('scoring', () => {
    it('returns deterministic 80% score', async () => {
      const session = await createSession('sample-daily-001');
      const result = await analyzeRecording(session.id, 0, 'Guten Tag');
      // 2 words * 10 = 20 max, 80% = 16
      expect(result.maxScore).toBe(20);
      expect(result.score).toBe(16);
      expect(result.wordScores).toHaveLength(2);
      expect(result.wordScores[0].score).toBe(1.0);
    });
  });

  describe('scores summary', () => {
    it('returns empty summary when no stored data', async () => {
      const summary = await getScoresSummary();
      expect(summary.cumulative.totalScore).toBe(0);
    });
  });

  describe('TTS', () => {
    it('returns empty audio URL', async () => {
      const result = await getTTS('Hallo');
      expect(result.audioUrl).toBe('');
    });
  });

  describe('translation', () => {
    it('returns stored translation for known word', async () => {
      const result = await translate('Guten');
      expect(result.translation).toBe('Good');
    });

    it('returns unavailable for unknown word', async () => {
      const result = await translate('Unbekannt');
      expect(result.translation).toBe('[translation unavailable]');
    });
  });

  describe('exercises', () => {
    it('generates vocabulary exercises from content', async () => {
      const session = await createSession('sample-daily-001');
      const set = await generateExercises(session.id);
      expect(set.exercises.length).toBeGreaterThan(0);
      expect(set.exercises[0].type).toBe('vocabulary');
    });

    it('submits exercises and returns all correct', async () => {
      const result = await submitExercises('eset-1', [{ exerciseId: 'ex-1', answer: 'Good' }]);
      expect(result.results[0].correct).toBe(true);
    });
  });
});
