import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { generateExercises } from '../services/exercises-api';

export interface UseExerciseGenerationReturn {
  /** Trigger exercise generation for the given session */
  generate: () => void;
  /** Whether the generation request is in progress */
  loading: boolean;
  /** Error message if generation failed */
  error: string | null;
  /** The generated exercise set ID (available after success) */
  exerciseId: string | null;
}

/**
 * Hook that generates exercises for a completed speaking session and
 * navigates to the exercise view on success.
 *
 * Usage:
 * ```tsx
 * const { generate, loading, error } = useExerciseGeneration(sessionId);
 * <ExercisePrompt onStartExercises={generate} loading={loading} ... />
 * ```
 */
export function useExerciseGeneration(sessionId: string | null): UseExerciseGenerationReturn {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exerciseId, setExerciseId] = useState<string | null>(null);

  const generate = useCallback(async () => {
    if (!sessionId) return;

    setLoading(true);
    setError(null);

    try {
      const exerciseSet = await generateExercises(sessionId);
      setExerciseId(exerciseSet.id);
      navigate(`/exercises/${encodeURIComponent(exerciseSet.id)}`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate exercises';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [sessionId, navigate]);

  return { generate, loading, error, exerciseId };
}
