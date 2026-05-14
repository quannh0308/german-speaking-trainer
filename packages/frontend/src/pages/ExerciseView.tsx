import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  getExercises,
  submitExercises,
} from '../services/api-provider';
import type { Exercise, ExerciseSet, ExerciseResult } from '../services/api-provider';
import VocabularyExercise from '../components/exercises/VocabularyExercise';
import FillBlankExercise from '../components/exercises/FillBlankExercise';
import ListeningExercise from '../components/exercises/ListeningExercise';
import ExerciseResults from '../components/exercises/ExerciseResults';

/**
 * ExerciseView page — fetches an exercise set by ID and renders exercises
 * one at a time with a progress indicator. Supports vocabulary (multiple choice),
 * fill-in-the-blank, and listening comprehension exercise types.
 */
export default function ExerciseView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [exerciseSet, setExerciseSet] = useState<ExerciseSet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  // Track which exercises have confirmed feedback (for text-input exercises)
  const [confirmedFeedback, setConfirmedFeedback] = useState<Record<string, boolean>>({});
  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResults, setSubmitResults] = useState<ExerciseResult[] | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    getExercises(id)
      .then((data) => setExerciseSet(data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load exercises'))
      .finally(() => setLoading(false));
  }, [id]);

  const exercises = exerciseSet?.exercises ?? [];
  const totalQuestions = exercises.length;
  const currentExercise = exercises[currentIndex] ?? null;
  const allAnswered = totalQuestions > 0 && Object.keys(answers).length === totalQuestions;

  function handleAnswer(exerciseId: string, answer: string) {
    setAnswers((prev) => ({ ...prev, [exerciseId]: answer }));
    // For vocabulary (multiple choice), confirm feedback immediately on selection
    const exercise = exercises.find((ex) => ex.id === exerciseId);
    if (exercise?.type === 'vocabulary') {
      setConfirmedFeedback((prev) => ({ ...prev, [exerciseId]: true }));
    }
  }

  function handleConfirmAnswer(exerciseId: string) {
    setConfirmedFeedback((prev) => ({ ...prev, [exerciseId]: true }));
  }

  function handleNext() {
    if (currentIndex < totalQuestions - 1) {
      setCurrentIndex((i) => i + 1);
    }
  }

  function handlePrevious() {
    if (currentIndex > 0) {
      setCurrentIndex((i) => i - 1);
    }
  }

  function handleSubmit() {
    if (!id) return;
    setSubmitting(true);
    setSubmitError(null);

    const exerciseAnswers = Object.entries(answers).map(([exerciseId, answer]) => ({
      exerciseId,
      answer,
    }));

    submitExercises(id, exerciseAnswers)
      .then((result) => {
        setSubmitResults(result.results);
      })
      .catch((err) => {
        setSubmitError(err instanceof Error ? err.message : 'Failed to submit exercises');
      })
      .finally(() => {
        setSubmitting(false);
      });
  }

  // --- Loading state ---
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <LoadingSpinner />
          <p className="text-gray-400 text-sm">Loading exercises…</p>
        </div>
      </div>
    );
  }

  // --- Error state ---
  if (error) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <div className="rounded-lg bg-red-900/30 border border-red-700 p-4">
          <p className="text-red-300 text-sm">{error}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-3 text-sm text-indigo-400 hover:text-indigo-300 underline"
          >
            Back to Content Browser
          </button>
        </div>
      </div>
    );
  }

  // --- Results state (after successful submission) ---
  if (submitResults) {
    return (
      <ExerciseResults
        results={submitResults}
        exercises={exercises}
        answers={answers}
        onBackToContent={() => navigate('/')}
      />
    );
  }

  // --- Empty state ---
  if (!exerciseSet || totalQuestions === 0) {
    return (
      <div className="p-6 max-w-2xl mx-auto text-center">
        <p className="text-gray-400">No exercises found.</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-3 text-sm text-indigo-400 hover:text-indigo-300 underline"
        >
          Back to Content Browser
        </button>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-2xl mx-auto">
      {/* Header with progress */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-white">Exercises</h1>
        <span className="text-sm text-gray-400">
          Question {currentIndex + 1} of {totalQuestions}
        </span>
      </div>

      {/* Progress bar */}
      <div className="w-full h-2 bg-gray-700 rounded-full mb-8">
        <div
          className="h-2 bg-indigo-500 rounded-full transition-all duration-300"
          style={{ width: `${((currentIndex + 1) / totalQuestions) * 100}%` }}
        />
      </div>

      {/* Current exercise */}
      {currentExercise && (
        <ExerciseCard
          exercise={currentExercise}
          selectedAnswer={answers[currentExercise.id] ?? null}
          onAnswer={(answer) => handleAnswer(currentExercise.id, answer)}
          showFeedback={!!confirmedFeedback[currentExercise.id]}
          onConfirm={() => handleConfirmAnswer(currentExercise.id)}
        />
      )}

      {/* Navigation buttons */}
      <div className="flex items-center justify-between mt-8">
        <button
          type="button"
          onClick={handlePrevious}
          disabled={currentIndex === 0}
          className="rounded-lg border border-gray-600 px-4 py-2 text-sm text-gray-300 hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Previous
        </button>

        <div className="flex gap-3">
          {currentIndex < totalQuestions - 1 ? (
            <button
              type="button"
              onClick={handleNext}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors"
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!allAnswered || submitting}
              className="rounded-lg bg-green-600 px-5 py-2 text-sm font-semibold text-white hover:bg-green-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? 'Submitting…' : 'Submit All'}
            </button>
          )}
        </div>
      </div>

      {/* Submission error */}
      {submitError && (
        <div className="mt-4 rounded-lg bg-red-900/30 border border-red-700 p-3">
          <p className="text-red-300 text-sm">{submitError}</p>
        </div>
      )}

      {/* Answer status dots */}
      <div className="flex justify-center gap-1.5 mt-6">
        {exercises.map((ex, idx) => (
          <button
            key={ex.id}
            type="button"
            onClick={() => setCurrentIndex(idx)}
            aria-label={`Go to question ${idx + 1}`}
            className={`w-2.5 h-2.5 rounded-full transition-colors ${
              idx === currentIndex
                ? 'bg-indigo-400'
                : answers[ex.id]
                  ? 'bg-green-500'
                  : 'bg-gray-600'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

// --- Exercise Card ---

interface ExerciseCardProps {
  exercise: Exercise;
  selectedAnswer: string | null;
  onAnswer: (answer: string) => void;
  showFeedback: boolean;
  onConfirm: () => void;
}

function ExerciseCard({ exercise, selectedAnswer, onAnswer, showFeedback, onConfirm }: ExerciseCardProps) {
  switch (exercise.type) {
    case 'vocabulary':
      return (
        <VocabularyExercise
          exercise={exercise}
          selectedAnswer={selectedAnswer}
          onAnswer={onAnswer}
          showFeedback={showFeedback}
        />
      );
    case 'fill-blank':
      return (
        <FillBlankExercise
          exercise={exercise}
          selectedAnswer={selectedAnswer}
          onAnswer={onAnswer}
          showFeedback={showFeedback}
          onConfirm={onConfirm}
        />
      );
    case 'listening':
      return (
        <ListeningExercise
          exercise={exercise}
          selectedAnswer={selectedAnswer}
          onAnswer={onAnswer}
          showFeedback={showFeedback}
          onConfirm={onConfirm}
        />
      );
    default:
      return (
        <div className="rounded-lg bg-gray-800 border border-gray-700 p-6">
          <p className="text-gray-400">Unknown exercise type</p>
        </div>
      );
  }
}

// --- Icons ---

function LoadingSpinner() {
  return (
    <svg
      className="animate-spin h-6 w-6 text-indigo-400"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}
