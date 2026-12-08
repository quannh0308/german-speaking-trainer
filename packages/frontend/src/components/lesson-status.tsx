import type { ContentItem, ContentProgress } from '@german-trainer/shared';

export type PracticeStatus = 'new' | 'in-progress' | 'completed';

export function practiceStatus(item: ContentItem, progress?: ContentProgress): PracticeStatus {
  if (!progress || progress.segmentsCompleted === 0) return 'new';
  if (progress.segmentsCompleted >= item.totalSegments) return 'completed';
  return 'in-progress';
}

const BADGE: Record<PracticeStatus, { label: string; className: string }> = {
  new: { label: 'New', className: 'bg-success-soft text-success-strong' },
  'in-progress': { label: 'In Progress', className: 'bg-warning-soft text-warning-strong' },
  completed: { label: 'Completed', className: 'bg-info-soft text-info-strong' },
};

export function StatusBadge({ status, className = '' }: { status: PracticeStatus; className?: string }) {
  const b = BADGE[status];
  return (
    <span className={`px-2 py-0.5 text-xs font-semibold rounded-full shadow-sm ${b.className} ${className}`}>
      {b.label}
    </span>
  );
}

export function formatMinutes(seconds?: number): string | null {
  if (!seconds) return null;
  return seconds < 60 ? '<1 min' : `${Math.round(seconds / 60)} min`;
}

export function LockIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

export function CoverImage({ item, className = '' }: { item: ContentItem; className?: string }) {
  return (
    <img
      src={item.coverImageUrl || '/placeholder-lesson.svg?v=2'}
      alt={item.title}
      loading="lazy"
      className={`w-full h-full object-cover ${className}`}
      onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder-lesson.svg?v=2'; }}
    />
  );
}
