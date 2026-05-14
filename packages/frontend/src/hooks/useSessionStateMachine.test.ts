import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSessionStateMachine } from './useSessionStateMachine';

describe('useSessionStateMachine', () => {
  it('starts in LOADING state', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 3 }));
    expect(result.current.state).toBe('LOADING');
    expect(result.current.currentSegmentIndex).toBe(0);
  });

  it('transitions LOADING → PLAYING on startSession', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 3 }));
    act(() => result.current.startSession());
    expect(result.current.state).toBe('PLAYING');
  });

  it('transitions PLAYING → PAUSED_FOR_RECORDING on segmentEnded', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 3 }));
    act(() => result.current.startSession());
    act(() => result.current.segmentEnded());
    expect(result.current.state).toBe('PAUSED_FOR_RECORDING');
  });

  it('transitions PAUSED_FOR_RECORDING → RECORDING on startRecording', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 3 }));
    act(() => result.current.startSession());
    act(() => result.current.segmentEnded());
    act(() => result.current.startRecording());
    expect(result.current.state).toBe('RECORDING');
  });

  it('transitions RECORDING → ANALYZING on submitRecording', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 3 }));
    act(() => result.current.startSession());
    act(() => result.current.segmentEnded());
    act(() => result.current.startRecording());
    act(() => result.current.submitRecording());
    expect(result.current.state).toBe('ANALYZING');
  });

  it('transitions ANALYZING → SHOWING_SCORE on showScore', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 3 }));
    act(() => result.current.startSession());
    act(() => result.current.segmentEnded());
    act(() => result.current.startRecording());
    act(() => result.current.submitRecording());
    act(() => result.current.showScore());
    expect(result.current.state).toBe('SHOWING_SCORE');
  });

  it('advances to next segment on nextSegment', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 3 }));
    act(() => result.current.startSession());
    act(() => result.current.segmentEnded());
    act(() => result.current.startRecording());
    act(() => result.current.submitRecording());
    act(() => result.current.showScore());
    act(() => result.current.nextSegment());
    expect(result.current.state).toBe('PLAYING');
    expect(result.current.currentSegmentIndex).toBe(1);
  });

  it('transitions to COMPLETE on last segment nextSegment', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 1 }));
    act(() => result.current.startSession());
    act(() => result.current.segmentEnded());
    act(() => result.current.startRecording());
    act(() => result.current.submitRecording());
    act(() => result.current.showScore());
    act(() => result.current.nextSegment());
    expect(result.current.state).toBe('COMPLETE');
  });

  it('reRecord goes back to PAUSED_FOR_RECORDING', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 3 }));
    act(() => result.current.startSession());
    act(() => result.current.segmentEnded());
    act(() => result.current.startRecording());
    act(() => result.current.submitRecording());
    act(() => result.current.showScore());
    act(() => result.current.reRecord());
    expect(result.current.state).toBe('PAUSED_FOR_RECORDING');
    expect(result.current.currentSegmentIndex).toBe(0);
  });

  it('replaySegment goes back to PLAYING', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 3 }));
    act(() => result.current.startSession());
    act(() => result.current.segmentEnded());
    act(() => result.current.replaySegment());
    expect(result.current.state).toBe('PLAYING');
  });

  it('skipSegment advances without recording', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 3 }));
    act(() => result.current.startSession());
    act(() => result.current.segmentEnded());
    act(() => result.current.skipSegment());
    expect(result.current.state).toBe('PLAYING');
    expect(result.current.currentSegmentIndex).toBe(1);
  });

  it('skipSegment on last segment goes to COMPLETE', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 1 }));
    act(() => result.current.startSession());
    act(() => result.current.segmentEnded());
    act(() => result.current.skipSegment());
    expect(result.current.state).toBe('COMPLETE');
  });

  it('previousSegment goes back', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 3 }));
    act(() => result.current.startSession());
    act(() => result.current.segmentEnded());
    act(() => result.current.skipSegment());
    // Now at segment 1
    act(() => result.current.previousSegment());
    expect(result.current.currentSegmentIndex).toBe(0);
    expect(result.current.state).toBe('PLAYING');
  });

  it('previousSegment does nothing at segment 0', () => {
    const { result } = renderHook(() => useSessionStateMachine({ totalSegments: 3 }));
    act(() => result.current.startSession());
    act(() => result.current.previousSegment());
    expect(result.current.currentSegmentIndex).toBe(0);
    expect(result.current.state).toBe('PLAYING');
  });
});
