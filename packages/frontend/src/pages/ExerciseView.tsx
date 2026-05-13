import { useParams } from 'react-router-dom';

/**
 * ExerciseView page — renders an exercise set for a given exercise ID.
 * Full implementation will be added in Task 5.
 */
export default function ExerciseView() {
  const { id } = useParams<{ id: string }>();

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold text-white mb-4">Exercises</h1>
      <p className="text-gray-400">Loading exercise set: {id}</p>
    </div>
  );
}
