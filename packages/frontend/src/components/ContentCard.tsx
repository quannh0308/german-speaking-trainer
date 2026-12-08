import { topicLabel, type ContentItem, type ContentProgress } from '@german-trainer/shared';
import CefrChip from './CefrChip';
import { CoverImage, formatMinutes, LockIcon, practiceStatus, StatusBadge } from './lesson-status';

interface ContentCardProps {
  item: ContentItem;
  progress?: ContentProgress;
  onClick?: () => void;
}

function ContentCard({ item, progress, onClick }: ContentCardProps) {
  const status = practiceStatus(item, progress);
  const started = status !== 'new';
  const score = progress?.totalScore ?? 0;
  const percent = item.maxScore > 0 ? Math.min(Math.round((score / item.maxScore) * 100), 100) : 0;
  const minutes = formatMinutes(item.durationSec);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col rounded-xl bg-surface border border-border overflow-hidden shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 text-left w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <div className="relative w-full aspect-video bg-surface-3">
        <CoverImage item={item} />
        <CefrChip level={item.cefr} className="absolute top-2 left-2" />
        <StatusBadge status={status} className="absolute top-2 right-2" />
        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/60 text-white text-xs font-medium">
          {item.totalSegments} sentences{minutes ? ` · ${minutes}` : ''}
        </span>
        {started && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-black/30" aria-hidden="true">
            <div className="h-full bg-accent" style={{ width: `${percent}%` }} />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1 p-4 flex-1">
        <h3 className="text-sm font-semibold text-fg line-clamp-2 group-hover:text-accent transition-colors">{item.title}</h3>
        {item.englishTitle && <p className="text-xs text-fg-subtle line-clamp-1">{item.englishTitle}</p>}
        <p className="mt-1 text-xs text-fg-muted">
          {topicLabel(item.topic)} · <span className="capitalize">{item.difficulty}</span>
        </p>
        <div className="mt-auto pt-2 flex items-center justify-between gap-2 text-xs">
          {started ? (
            <span className="text-fg-subtle">Progress <span className="font-medium text-fg-muted">{score}/{item.maxScore}</span></span>
          ) : <span />}
          {!item.monetizable && (
            <span className="inline-flex items-center gap-1 text-fg-subtle" title="Third-party content, personal use only">
              <LockIcon /> Personal use
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

export default ContentCard;
