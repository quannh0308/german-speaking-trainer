import { useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import ExercisePrompt from '../components/exercises/ExercisePrompt';
import { useExerciseGeneration } from '../hooks/useExerciseGeneration';

/**
 * SpeakingPlayer page — hosts the speaking session for a content item.
 *
 * After the session is complete, it shows the ExercisePrompt modal offering
 * the learner the choice to generate follow-up exercises or skip back to
 * the Content Browser.
 */
export default function SpeakingPlayer() {
  const { id: contentId } = useParams<{ id: string }>();
  const navigate = useNavigate();

  // Session state
  const [sessionId] = useState<string | null>(null);
  const [sessionComplete, setSessionComplete] = useState(false);
  const [showExercisePrompt, setShowExercisePrompt] = useState(false);

  // Exercise generation hook
  const { generate, loading: exerciseLoading } = useExerciseGeneration(sessionId);

  /**
   * Called when the speaking session finishes (all segments recorded and scored).
   * Shows the ExercisePrompt modal.
   */
  const handleSessionComplete = useCallback(() => {
    setSessionComplete(true);
    setShowExercisePrompt(true);
  }, []);

  /**
   * "Skip" handler — dismisses the ExercisePrompt modal and navigates
   * back to the Content Browser (home route "/").
   */
  const handleSkipExercises = useCallback(() => {
    setShowExercisePrompt(false);
    navigate('/');
  }, [navigate]);

  /**
   * "Start Exercises" handler — triggers exercise generation via the API
   * and navigates to the exercise view on success.
   */
  const handleStartExercises = useCallback(() => {
    generate();
  }, [generate]);

  return (
    <div className="flex flex-col h-full">
      {/* Player area — placeholder for full player integration */}
      <div className="flex-1 flex items-center justify-center bg-gray-900 rounded-lg min-h-[400px]">
        {contentId ? (
          <div className="text-center text-white">
            <p className="text-lg font-medium">Speaking Session</p>
            <p className="text-sm text-gray-400 mt-2">Content: {contentId}</p>
            {!sessionComplete && (
              <button
                type="button"
                onClick={handleSessionComplete}
                className="mt-6 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-500 transition-colors text-sm"
              >
                Complete Session (Dev)
              </button>
            )}
          </div>
        ) : (
          <p className="text-gray-400">No content selected</p>
        )}
      </div>

      {/* Exercise Prompt Modal — shown after session completion */}
      <ExercisePrompt
        isOpen={showExercisePrompt}
        onStartExercises={handleStartExercises}
        onSkip={handleSkipExercises}
        loading={exerciseLoading}
      />
    </div>
  );
}
