/**
 * API Provider — re-exports either real API or mock API functions
 * based on VITE_API_MODE environment variable.
 *
 * Pages/components import from this module instead of individual API files.
 */
import type { ContentFilters, ContentListResponse, ContentDetail } from './content-api';
import type { ScoresSummary, ContentScores, WeeklyScoresResponse } from './scores-api';
import type { Session, AnalysisResult } from './session-api';
import type { ExerciseSet, ExerciseAnswer, ExerciseSubmitResult } from './exercises-api';
import type { TranslationResult, TTSResult } from './translate-api';

// Re-export all types for consumer convenience
export type { ContentItem, ContentDetail, ContentFilters, ContentListResponse, ContentSegment, ContentWord } from './content-api';
export type { ScoresSummary, ContentScores, WeeklyScoresResponse, CumulativeScore, WeeklyScore, RecentScore, WeeklyScoreEntry } from './scores-api';
export type { Session, AnalysisResult, WordScore } from './session-api';
export type { Exercise, ExerciseSet, ExerciseAnswer, ExerciseResult, ExerciseSubmitResult } from './exercises-api';
export type { TranslationResult, TTSResult } from './translate-api';


// Content
export async function listContent(filters?: ContentFilters): Promise<ContentListResponse> {
  const m = await import('./content-api');
  return m.listContent(filters);
}

export async function getContent(id: string): Promise<ContentDetail> {
  const m = await import('./content-api');
  return m.getContent(id);
}

// Sessions
export async function createSession(contentId: string): Promise<Session> {
  const m = await import('./session-api');
  return m.createSession(contentId);
}

export async function getSession(sessionId: string): Promise<Session> {
  const m = await import('./session-api');
  return m.getSession(sessionId);
}

export async function analyzeRecording(sessionId: string, segmentIndex: number, expectedText: string): Promise<AnalysisResult> {
  const m = await import('./session-api');
  return m.analyzeRecording(sessionId, segmentIndex, expectedText);
}

// Scores
export async function getScoresSummary(): Promise<ScoresSummary> {
  const m = await import('./scores-api');
  return m.getScoresSummary();
}

export async function getContentScores(contentId: string): Promise<ContentScores> {
  const m = await import('./scores-api');
  return m.getContentScores(contentId);
}

export async function getWeeklyScores(): Promise<WeeklyScoresResponse> {
  const m = await import('./scores-api');
  return m.getWeeklyScores();
}

// TTS & Translation
export async function getTTS(text: string): Promise<TTSResult> {
  const m = await import('./translate-api');
  return m.getTTS(text);
}

export async function translate(text: string): Promise<TranslationResult> {
  const m = await import('./translate-api');
  return m.translate(text);
}

// Exercises
export async function generateExercises(sessionId: string): Promise<ExerciseSet> {
  const m = await import('./exercises-api');
  return m.generateExercises(sessionId);
}

export async function submitExercises(id: string, answers: ExerciseAnswer[]): Promise<ExerciseSubmitResult> {
  const m = await import('./exercises-api');
  return m.submitExercises(id, answers);
}

export async function getExercises(id: string): Promise<ExerciseSet> {
  const m = await import('./exercises-api');
  return m.getExercises(id);
}
