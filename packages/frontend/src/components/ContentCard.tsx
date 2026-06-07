import type { ContentItem } from '../services/api-provider';

interface ContentCardProps {
  item: ContentItem;
  currentScore?: number;
  onClick?: () => void;
}

function ContentCard({ item, currentScore, onClick }: ContentCardProps) {
  const progressPercent =
    item.maxScore > 0 && currentScore !== undefined
      ? Math.min(Math.round((currentScore / item.maxScore) * 100), 100)
      : null;

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col rounded-lg shadow-md bg-white dark:bg-gray-800 overflow-hidden hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 text-left w-full"
    >
      {/* Thumbnail */}
      <div className="relative w-full h-40 bg-gray-200">
        {item.coverImageUrl ? (
          <img
            src={item.coverImageUrl}
            alt={item.title}
            className="w-full h-full object-cover"
            onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder-lesson.svg?v=2'; }}
          />
        ) : (
          <img src="/placeholder-lesson.svg?v=2" alt="German lesson" className="w-full h-full object-cover" />
        )}
      </div>

      {/* Card body */}
      <div className="flex flex-col gap-2 p-4 flex-1">
        {/* Title */}
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 line-clamp-2">
          {item.title}
        </h3>
        {item.englishTitle && (
          <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-1">
            {item.englishTitle}
          </p>
        )}

        {/* Difficulty badge (inline placeholder — replaced by DifficultyBadge in 5.3) */}
        <span
          className={`inline-block self-start px-2 py-0.5 text-xs font-medium rounded-full ${
            item.difficulty === 'beginner'
              ? 'bg-green-100 text-green-800'
              : item.difficulty === 'intermediate'
                ? 'bg-yellow-100 text-yellow-800'
                : 'bg-red-100 text-red-800'
          }`}
        >
          {item.difficulty}
        </span>

        {/* Progress bar */}
        {progressPercent !== null && (
          <div className="w-full">
            <div className="flex justify-between text-xs text-gray-500 mb-1">
              <span>Progress</span>
              <span>
                {currentScore}/{item.maxScore}
              </span>
            </div>
            <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* License badge (inline placeholder — replaced by LicenseBadge in 5.4) */}
        <span
          className={`inline-block self-start px-2 py-0.5 text-xs font-medium rounded-full mt-auto ${
            item.monetizable
              ? 'bg-green-100 text-green-800'
              : 'bg-yellow-100 text-yellow-800'
          }`}
        >
          {item.monetizable ? 'Monetizable' : 'Personal Use'}
        </span>
      </div>
    </button>
  );
}

export default ContentCard;
