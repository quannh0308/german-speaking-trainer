import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock import.meta.env
vi.stubEnv('VITE_API_MODE', 'local');

// Mock the mock-api module
vi.mock('./mock-api', () => ({
  isAuthenticated: () => true,
  listContent: vi.fn(async () => ({
    items: [
      { id: 'sample-daily-001', title: 'Im Supermarkt einkaufen', topic: 'daily', difficulty: 'beginner', mediaType: 'audio-with-image', mediaUrl: '', coverImageUrl: '', license: 'owned', sourceAttribution: '', monetizable: true, totalSegments: 3, maxScore: 198, createdAt: '' },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
  })),
  getContent: vi.fn(async (id: string) => ({
    id, title: 'Test', topic: 'daily', difficulty: 'beginner',
    mediaType: 'audio-with-image', mediaUrl: '', coverImageUrl: '', license: 'owned',
    sourceAttribution: '', monetizable: true, totalSegments: 1, maxScore: 100, createdAt: '',
    segments: [{ germanText: 'Hallo', englishTranslation: 'Hello', startTime: 0, endTime: 500, words: [] }],
  })),
  getScoresSummary: vi.fn(async () => ({ cumulative: { totalScore: 0, totalMaxScore: 0, contentItemsCompleted: 0 }, weekly: { yearWeek: '2026-W20', weeklyScore: 0, sessionsCompleted: 0 }, recentScores: [] })),
  getContentScores: vi.fn(async () => ({ contentId: '', sessions: [] })),
  getWeeklyScores: vi.fn(async () => ({ weeks: [] })),
  createSession: vi.fn(async () => ({ id: 'mock-1', contentId: '', status: 'active', segmentScores: [], createdAt: '' })),
  getSession: vi.fn(async () => ({ id: 'mock-1', contentId: '', status: 'active', segmentScores: [], createdAt: '' })),
  analyzeRecording: vi.fn(async () => ({ segmentIndex: 0, score: 8, maxScore: 10, wordScores: [] })),
  getTTS: vi.fn(async () => ({ audioUrl: '' })),
  translate: vi.fn(async () => ({ translation: 'Hello' })),
  generateExercises: vi.fn(async () => ({ id: 'e1', sessionId: '', exercises: [], status: 'pending' })),
  submitExercises: vi.fn(async () => ({ id: 'e1', results: [] })),
  getExercises: vi.fn(async () => ({ id: 'e1', sessionId: '', exercises: [], status: 'completed' })),
}));

describe('api-provider integration (local mode)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('listContent returns content without network calls', async () => {
    const { listContent } = await import('./api-provider');
    const result = await listContent();
    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toBe('Im Supermarkt einkaufen');
  });

  it('getContent returns detail in local mode', async () => {
    const { getContent } = await import('./api-provider');
    const detail = await getContent('sample-daily-001');
    expect(detail.segments).toHaveLength(1);
  });

  it('isLocal flag is true in development', async () => {
    const { isLocal } = await import('./api-provider');
    expect(isLocal).toBe(true);
  });

  it('no fetch calls are made (no network)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { listContent } = await import('./api-provider');
    await listContent();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
