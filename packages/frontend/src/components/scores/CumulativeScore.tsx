import type { CumulativeScore as CumulativeScoreData } from '../../services/api-provider';

interface CumulativeScoreProps {
  data: CumulativeScoreData;
}

/**
 * Large, visually prominent display of total accumulated score vs total max score.
 * Includes a circular progress indicator and content items completed count.
 */
function CumulativeScore({ data }: CumulativeScoreProps) {
  const { totalScore, totalMaxScore, contentItemsCompleted } = data;

  const percentage =
    totalMaxScore > 0 ? Math.round((totalScore / totalMaxScore) * 100) : 0;

  // SVG circular progress ring dimensions
  const radius = 54;
  const strokeWidth = 10;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <h3 className="text-lg font-semibold text-gray-900">Cumulative Score</h3>

      <div className="mt-4 flex items-center gap-6">
        {/* Circular progress indicator */}
        <div className="relative flex-shrink-0">
          <svg
            width="128"
            height="128"
            viewBox="0 0 128 128"
            className="transform -rotate-90"
            aria-hidden="true"
          >
            {/* Background circle */}
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke="#e5e7eb"
              strokeWidth={strokeWidth}
            />
            {/* Progress arc */}
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke="#4f46e5"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-500"
            />
          </svg>
          {/* Percentage text in center */}
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-2xl font-bold text-indigo-600">
              {percentage}%
            </span>
          </div>
        </div>

        {/* Score details */}
        <div className="flex flex-col">
          <p className="text-4xl font-bold text-gray-900">{Math.round(totalScore)}</p>
          <p className="text-sm text-gray-500">
            of {totalMaxScore} possible points
          </p>
          <div className="mt-3 flex items-center gap-2 text-sm text-gray-600">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4 text-indigo-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span>
              {contentItemsCompleted} content{' '}
              {contentItemsCompleted === 1 ? 'item' : 'items'} completed
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CumulativeScore;
