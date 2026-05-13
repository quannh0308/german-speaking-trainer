import { api } from './api';

// --- Interfaces ---

export interface Exercise {
  id: string;
  type: 'vocabulary' | 'fill-blank' | 'listening';
  question: string;
  options?: string[];
  correctAnswer: string;
}

export interface ExerciseSet {
  id: string;
  sessionId: string;
  exercises: Exercise[];
  status: 'pending' | 'completed';
}

export interface ExerciseAnswer {
  exerciseId: string;
  answer: string;
}

export interface ExerciseResult {
  exerciseId: string;
  correct: boolean;
  correctAnswer: string;
}

export interface ExerciseSubmitResult {
  id: string;
  results: ExerciseResult[];
}

// --- API Methods ---

/**
 * Generate exercises for a completed speaking session.
 * The backend uses Bedrock to create vocabulary, fill-blank, and listening exercises
 * based on the session's vocabulary and phrases.
 */
export async function generateExercises(sessionId: string): Promise<ExerciseSet> {
  return api.post<ExerciseSet>('/exercises/generate', { sessionId });
}

/**
 * Submit exercise answers for grading.
 * Returns results indicating which answers were correct along with the correct answers.
 */
export async function submitExercises(
  id: string,
  answers: ExerciseAnswer[],
): Promise<ExerciseSubmitResult> {
  return api.post<ExerciseSubmitResult>(
    `/exercises/${encodeURIComponent(id)}/submit`,
    { answers },
  );
}

/**
 * Get an exercise set by ID, including all questions.
 */
export async function getExercises(id: string): Promise<ExerciseSet> {
  return api.get<ExerciseSet>(`/exercises/${encodeURIComponent(id)}`);
}
