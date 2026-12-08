import type { CefrLevel } from '@german-trainer/shared';

export const LEVEL_BG: Record<CefrLevel, string> = {
  A1: 'bg-level-a1',
  A2: 'bg-level-a2',
  B1: 'bg-level-b1',
  B2: 'bg-level-b2',
  C1: 'bg-level-c1',
  C2: 'bg-level-c2',
};

export const LEVEL_RING: Record<CefrLevel, string> = {
  A1: 'ring-level-a1',
  A2: 'ring-level-a2',
  B1: 'ring-level-b1',
  B2: 'ring-level-b2',
  C1: 'ring-level-c1',
  C2: 'ring-level-c2',
};

interface CefrChipProps {
  level?: CefrLevel;
  className?: string;
}

export default function CefrChip({ level, className = '' }: CefrChipProps) {
  if (!level) return null;
  return (
    <span
      className={`inline-flex items-center justify-center min-w-[2.25rem] px-1.5 py-0.5 rounded-md text-xs font-bold tracking-wide shadow-sm ${LEVEL_BG[level]} text-level-fg ${className}`}
      title={`CEFR level ${level}`}
    >
      {level}
    </span>
  );
}
