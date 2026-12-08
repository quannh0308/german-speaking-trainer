type Difficulty = 'beginner' | 'intermediate' | 'advanced';

interface DifficultyBadgeProps {
  difficulty: Difficulty;
}

const colorMap: Record<Difficulty, string> = {
  beginner: 'bg-success-soft text-success-strong',
  intermediate: 'bg-warning-soft text-warning-strong',
  advanced: 'bg-danger-soft text-danger-strong',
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
