import type { SegmentScore } from './score';

export type SessionStatus = 'active' | 'completed';

export interface SegmentResult {
  segmentIndex: number;
  score: number;
  maxScore: number;
  transcribedText: string;
  analyzedAt: string;
}

export interface SessionRecord {
  sessionId: string;
  userId: string;
  contentId: string;
  status: SessionStatus;
  createdAt: string;
  segments: SegmentResult[];
  updatedAt?: string;
}

export interface AnalysisJob {
  jobName: string;
  sessionId: string;
  segmentIndex: number;
  expectedText: string;
  status: string;
  createdAt: string;
}

export const SEGMENT_SCORE_ATTRIBUTE_PREFIX = 'score_seg';

export function segmentScoreAttribute(segmentIndex: number): string {
  return `${SEGMENT_SCORE_ATTRIBUTE_PREFIX}${segmentIndex}`;
}

export type PhonemeStatus = 'ok' | 'length' | 'close' | 'wrong' | 'missing';

export interface PhonemeResult {
  phoneme: string;
  score: number;
  status?: PhonemeStatus;
  heard?: string;
}

export interface WordScore {
  expected: string;
  spoken: string;
  score: number;
  feedback?: string;
  expectedIpa?: string;
  heardIpa?: string;
  phonemes?: PhonemeResult[];
}

export interface AnalysisResult extends SegmentScore {
  wordScores: WordScore[];
  overallFeedback?: string;
}

export interface Session {
  id: string;
  contentId: string;
  status: string;
  segmentScores: SegmentScore[];
  createdAt: string;
}

export interface CreateSessionRequest {
  contentId: string;
}

export interface RecordingRequest {
  segmentIndex: number;
  contentType?: string;
}

export interface AnalyzeRequest {
  segmentIndex: number;
  expectedText: string;
}
