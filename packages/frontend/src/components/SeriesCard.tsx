import type { ContentItem } from '@german-trainer/shared';
import CefrChip from './CefrChip';
import { CoverImage, formatMinutes, LockIcon } from './lesson-status';

interface SeriesCardProps {
  item: ContentItem;
  onClick?: () => void;
}

function SeriesCard({ item, onClick }: SeriesCardProps) {
  const series = item.series!;
  const minutes = formatMinutes(item.seriesDurationSec);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative text-left w-full pt-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-xl"
    >
      <div className="absolute inset-x-6 top-0 h-6 rounded-t-xl bg-surface-3 border border-border" aria-hidden="true" />
      <div className="absolute inset-x-3 top-1.5 h-6 rounded-t-xl bg-surface-2 border border-border-strong" aria-hidden="true" />
      <div className="relative flex flex-col h-full rounded-xl bg-surface border border-border-strong overflow-hidden shadow-md group-hover:shadow-lg group-hover:-translate-y-0.5 transition-all duration-200">
        <div className="relative w-full aspect-video bg-surface-3">
          <CoverImage item={item} />
          <CefrChip level={item.cefr} className="absolute top-2 left-2" />
          <span className="absolute top-2 right-2 px-2 py-0.5 text-xs font-semibold rounded-full shadow-sm bg-accent text-accent-fg">
            Serie
          </span>
          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/60 text-white text-xs font-medium">
            {series.parts} Teile{minutes ? ` · ${minutes}` : ''}
          </span>
        </div>
        <div className="flex flex-col gap-1 p-4 flex-1">
          <h3 className="text-sm font-semibold text-fg line-clamp-2 group-hover:text-accent transition-colors">{series.title}</h3>
          <p className="text-xs text-fg-muted">{series.speaker} · {series.date}</p>
          <div className="mt-auto pt-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-accent">Alle Teile ansehen →</span>
            {!item.monetizable && (
              <span className="inline-flex items-center gap-1 text-fg-subtle" title="Third-party content, personal use only">
                <LockIcon /> Personal use
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}

export default SeriesCard;
