import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSessionStateMachine } from '../hooks/useSessionStateMachine';

// Mock the mock-api module for analyzeRecording
vi.mock('../services/api-provider', () => ({
  getContent: vi.fn(async () => ({
    id: 'test-content',
    title: 'Test',
    topic: 'daily',
    difficulty: 'beginner',
    mediaType: 'audio-with-image',
    mediaUrl: '',
    coverImageUrl: '',
    license: 'owned',
    sourceAttribution: '',
    monetizable: true,
    totalSegments: 2,
    maxScore: 40,
    createdAt: '',
    segments: [
      { germanText: 'Guten Tag', englishTranslation: 'Good day', startTime: 0, endTime: 1000, words: [{ german: 'Guten', english: 'Good', startTime: 0, endTime: 500 }, { german: 'Tag', english: 'day', startTime: 500, endTime: 1000 }] },
      { germanText: 'Wie geht es', englishTranslation: 'How are you', startTime: 1000, endTime: 2000, words: [{ german: 'Wie', english: 'How', startTime: 1000, endTime: 1300 }, { german: 'geht', english: 'goes', startTime: 1300, endTime: 1600 }, { german: 'es', english: 'it', startTime: 1600, endTime: 2000 }] },
    ],
  })),
  createSession: vi.fn(async () => ({ id: 'test-session-1', contentId: 'test-content', status: 'active', segmentScores: [], createdAt: '' })),
  analyzeRecording: vi.fn(async (_sid: string, segIdx: number, text: string) => {
    const words = text.split(/\s+/);
    return { segmentIndex: segIdx, score: words.length * 8, maxScore: words.length * 10, wordScores: words.map((w: string) => ({ expected: w, spoken: w, score: 1.0 })), overallFeedback: 'Good!' };
  }),
  translate: vi.fn(async () => ({ translation: 'Good' })),
  getTTS: vi.fn(async () => ({ audioUrl: '' })),
}));

describe('Speaking Session Integration', () => {
  describe('full session flow with state machine', () => {
    it('completes a full 2-segment session', () => {
      const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 2 }));

      // Start session
      act(() => result.current.startSession());
      expect(result.current.state).toBe('PLAYING');
      expect(result.current.currentSegmentIndex).toBe(0);

      // Segment 1 ends
      act(() => result.current.segmentEnded());
      expect(result.current.state).toBe('PAUSED_FOR_RECORDING');

      // Record segment 1
      act(() => result.current.startRecording());
      expect(result.current.state).toBe('RECORDING');

      // Submit recording
      act(() => result.current.submitRecording());
      expect(result.current.state).toBe('ANALYZING');

      // Score arrives
      act(() => result.current.showScore());
      expect(result.current.state).toBe('SHOWING_SCORE');

      // Advance to segment 2
      act(() => result.current.nextSegment());
      expect(result.current.state).toBe('PLAYING');
      expect(result.current.currentSegmentIndex).toBe(1);

      // Segment 2 ends
      act(() => result.current.segmentEnded());
      expect(result.current.state).toBe('PAUSED_FOR_RECORDING');

      // Record segment 2
      act(() => result.current.startRecording());
      act(() => result.current.submitRecording());
      act(() => result.current.showScore());
      expect(result.current.state).toBe('SHOWING_SCORE');

      // Complete session (last segment)
      act(() => result.current.nextSegment());
      expect(result.current.state).toBe('COMPLETE');
    });

    it('supports re-record flow', () => {
      const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 2 }));

      act(() => result.current.startSession());
      act(() => result.current.segmentEnded());
      act(() => result.current.startRecording());
      act(() => result.current.submitRecording());
      act(() => result.current.showScore());

      // Re-record
      act(() => result.current.reRecord());
      expect(result.current.state).toBe('PAUSED_FOR_RECORDING');
      expect(result.current.currentSegmentIndex).toBe(0);

      // Record again
      act(() => result.current.startRecording());
      act(() => result.current.submitRecording());
      act(() => result.current.showScore());
      expect(result.current.state).toBe('SHOWING_SCORE');
    });

    it('supports replay flow', () => {
      const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 2 }));

      act(() => result.current.startSession());
      act(() => result.current.segmentEnded());

      // Replay before recording
      act(() => result.current.replaySegment());
      expect(result.current.state).toBe('PLAYING');
      expect(result.current.currentSegmentIndex).toBe(0);
    });

    it('supports skip and go back', () => {
      const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 3 }));

      act(() => result.current.startSession());
      act(() => result.current.segmentEnded());

      // Skip segment 0
      act(() => result.current.skipSegment());
      expect(result.current.currentSegmentIndex).toBe(1);

      // Go back to segment 0
      act(() => result.current.previousSegment());
      expect(result.current.currentSegmentIndex).toBe(0);
      expect(result.current.state).toBe('PLAYING');
    });
  });

  describe('segment playback triggers pause', () => {
    it('auto-pauses at segment end boundary', () => {
      const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 2 }));

      act(() => result.current.startSession());
      expect(result.current.state).toBe('PLAYING');

      // Simulate segment end callback
      act(() => result.current.segmentEnded());
      expect(result.current.state).toBe('PAUSED_FOR_RECORDING');
    });
  });

  describe('recording flow from prompt to submission', () => {
    it('transitions through recording states correctly', () => {
      const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 1 }));

      act(() => result.current.startSession());
      act(() => result.current.segmentEnded());
      expect(result.current.state).toBe('PAUSED_FOR_RECORDING');

      act(() => result.current.startRecording());
      expect(result.current.state).toBe('RECORDING');

      act(() => result.current.submitRecording());
      expect(result.current.state).toBe('ANALYZING');

      act(() => result.current.showScore());
      expect(result.current.state).toBe('SHOWING_SCORE');
    });
  });

  describe('score display logic', () => {
    it('shows score after analysis and allows continue or re-record', () => {
      const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 2 }));

      act(() => result.current.startSession());
      act(() => result.current.segmentEnded());
      act(() => result.current.startRecording());
      act(() => result.current.submitRecording());
      act(() => result.current.showScore());

      expect(result.current.state).toBe('SHOWING_SCORE');

      // Can continue
      act(() => result.current.nextSegment());
      expect(result.current.state).toBe('PLAYING');
      expect(result.current.currentSegmentIndex).toBe(1);
    });
  });

  describe('word interaction for translation', () => {
    it('useWordInteraction tracks active word', async () => {
      const { useWordInteraction } = await import('../hooks/useWordInteraction');
      const { result } = renderHook(() => useWordInteraction());

      const word = { german: 'Guten', english: 'Good', startTime: 0, endTime: 500 };

      act(() => result.current.handleWordClick(word, 0));
      expect(result.current.activeWordIndex).toBe(0);
      expect(result.current.activeWord?.german).toBe('Guten');

      // Toggle off
      act(() => result.current.handleWordClick(word, 0));
      expect(result.current.activeWordIndex).toBeNull();
    });
  });

  describe('session completion flow', () => {
    it('reaches COMPLETE after all segments scored', () => {
      const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 2 }));

      // Segment 1
      act(() => result.current.startSession());
      act(() => result.current.segmentEnded());
      act(() => result.current.startRecording());
      act(() => result.current.submitRecording());
      act(() => result.current.showScore());
      act(() => result.current.nextSegment());

      // Segment 2
      act(() => result.current.segmentEnded());
      act(() => result.current.startRecording());
      act(() => result.current.submitRecording());
      act(() => result.current.showScore());
      act(() => result.current.nextSegment());

      expect(result.current.state).toBe('COMPLETE');
    });
  });
});
