type Difficulty = 'beginner' | 'intermediate' | 'advanced';

interface DifficultyBadgeProps {
  difficulty: Difficulty;
}

const colorMap: Record<Difficulty, string> = {
  beginner: 'bg-green-100 text-green-800',
  intermediate: 'bg-yellow-100 text-yellow-800',
  advanced: 'bg-red-100 text-red-800',
};

function DifficultyBadge({ difficulty }: DifficultyBadgeProps) {
  const label = difficulty.charAt(0).toUpperCase() + difficulty.slice(1);

  return (
    <span
      className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full ${colorMap[difficulty]}`}
    >
      {label}
    </span>
  );
}

export default DifficultyBadge;
