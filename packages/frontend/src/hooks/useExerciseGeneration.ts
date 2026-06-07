import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { generateExercises } from '../services/api-provider';
import type { ExerciseSet } from '../services/exercises-api';

// Eagerly load all pre-generated exercise files
const exerciseModules = import.meta.glob('/data/exercises/*.json', { eager: true }) as Record<string, { default?: { contentId: string; sets: Array<{ setId: string; exercises: Array<{ id: string; type: string; question: string; options?: string[]; correctAnswer: string }> }> } }>;

function loadPreGenerated(contentId: string): ExerciseSet | null {
  const key = `/data/exercises/${contentId}.json`;
  const mod = exerciseModules[key];
  const data = mod?.default ?? (mod as unknown as { contentId: string; sets: Array<{ setId: string; exercises: Array<{ id: string; type: string; question: string; options?: string[]; correctAnswer: string }> }> });
  if (!data?.sets?.length) return null;
  // Pick a random set
  const set = data.sets[Math.floor(Math.random() * data.sets.length)];
  return {
    id: `pre-${contentId}-${set.setId}`,
    sessionId: contentId,
    exercises: set.exercises.map(e => ({
      id: e.id,
      type: e.type as 'vocabulary' | 'fill-blank' | 'listening',
      question: e.question,
      options: e.options,
      correctAnswer: e.correctAnswer,
    })),
    status: 'pending',
  };
}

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
 * Hook that loads pre-generated exercises for a content item, falling back
 * to API generation if no pre-generated set exists.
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
      // Try pre-generated first (contentId may be embedded in sessionId or IS the sessionId)
      const contentId = sessionId.includes('#') ? sessionId.split('#').pop()! : sessionId;
      const preGenerated = loadPreGenerated(contentId);

      if (preGenerated) {
        setExerciseId(preGenerated.id);
        // Store in sessionStorage so exercise page can read it
        sessionStorage.setItem(`exercises:${preGenerated.id}`, JSON.stringify(preGenerated));
        navigate(`/exercises/${encodeURIComponent(preGenerated.id)}`);
      } else {
        // Fallback to API generation
        const exerciseSet = await generateExercises(sessionId);
        setExerciseId(exerciseSet.id);
        navigate(`/exercises/${encodeURIComponent(exerciseSet.id)}`);
      }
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
