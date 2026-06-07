import { useNavigate } from 'react-router-dom';
import type { RecentScore } from '../../services/api-provider';
import { listContent } from '../../services/local-data';

// Build a title lookup from local content
const contentTitleMap: Record<string, string> = {};
try {
  const all = listContent();
  for (const item of all.items) {
    const label = item.title + (item.englishTitle ? ` / ${item.englishTitle}` : '');
    contentTitleMap[item.id] = label;
  }
} catch { /* ignore */ }

interface ContentScoreListProps {
  scores: RecentScore[];
}

/** Aggregated score data per content item */
interface ContentItemScore {
  contentId: string;
  title?: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  lastPracticed: string;
}

/**
 * Displays a list of all practiced content items with per-item score,
 * max score, completion percentage, and a progress bar.
 *
 * Aggregates multiple sessions for the same content item by taking
 * the best (highest) score achieved.
 */
function ContentScoreList({ scores }: ContentScoreListProps) {
  const aggregated = aggregateByContent(scores);
  const navigate = useNavigate();

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <h3 className="text-lg font-semibold text-gray-900">Content Scores</h3>

      {aggregated.length === 0 ? (
        <p className="mt-4 text-center text-sm text-gray-500">
          No scores recorded yet. Complete a speaking session to see your
          progress!
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-gray-100">
          {aggregated.map((item) => (
            <li
              key={item.contentId}
              className="py-4 first:pt-0 last:pb-0 cursor-pointer hover:bg-gray-50 -mx-2 px-2 rounded-lg transition-colors"
              onClick={() => navigate(`/player/${item.contentId}`)}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-900 truncate max-w-[200px]">
                  {item.title || contentTitleMap[item.contentId] || item.contentId}
                </span>
                <span className="ml-2 text-sm text-gray-600">
                  {Math.round(item.totalScore)} / {item.maxScore}
                </span>
              </div>

              {/* Progress bar */}
              <div className="mt-2 flex items-center gap-3">
                <div className="flex-1 h-2 rounded-full bg-gray-200 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                    style={{ width: `${item.percentage}%` }}
                  />
                </div>
                <span className="text-xs font-medium text-indigo-600 w-10 text-right">
                  {item.percentage}%
                </span>
              </div>

              {/* Last practiced date */}
              <p className="mt-1 text-xs text-gray-400">
                Last practiced: {formatDate(item.lastPracticed)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Aggregate scores by content item, taking the best score per item.
 * Returns items sorted by most recently practiced first.
 */
function aggregateByContent(scores: RecentScore[]): ContentItemScore[] {
  const map = new Map<string, ContentItemScore>();

  for (const score of scores) {
    const existing = map.get(score.contentId);

    if (!existing) {
      const percentage =
        score.maxScore > 0
          ? Math.round((score.totalScore / score.maxScore) * 100)
          : 0;

      map.set(score.contentId, {
        contentId: score.contentId,
        title: score.title,
        totalScore: score.totalScore,
        maxScore: score.maxScore,
        percentage,
        lastPracticed: score.completedAt,
      });
    } else {
      // Keep the best score for this content item
      if (score.totalScore > existing.totalScore) {
        existing.totalScore = score.totalScore;
        existing.maxScore = score.maxScore;
        existing.percentage =
          score.maxScore > 0
            ? Math.round((score.totalScore / score.maxScore) * 100)
            : 0;
      }
      // Track the most recent practice date
      if (score.completedAt > existing.lastPracticed) {
        existing.lastPracticed = score.completedAt;
      }
    }
  }

  // Sort by most recently practiced first
  return Array.from(map.values()).sort(
    (a, b) => b.lastPracticed.localeCompare(a.lastPracticed)
  );
}

/** Format ISO 8601 date string to a readable short format */
function formatDate(isoDate: string): string {
  try {
    const date = new Date(isoDate);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return isoDate;
  }
}

export default ContentScoreList;
