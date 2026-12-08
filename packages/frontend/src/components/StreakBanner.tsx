import { useStreak } from '../hooks/useStreak';
import { useXP } from '../hooks/useXP';

export default function StreakBanner() {
  const { getStreak, getDailyProgress } = useStreak();
  const { getTodayXP } = useXP();

  const streak = getStreak();
  const daily = getDailyProgress();
  const todayXP = getTodayXP();

  return (
    <div className="flex items-center gap-4 px-4 py-2 bg-surface  rounded-lg shadow-sm mb-4 text-sm">
      <span className="flex items-center gap-1" title={`${streak.current}-day streak (longest: ${streak.longest})`}>
        🔥 <strong>{streak.current}</strong> days
      </span>
      <span className="text-fg-subtle ">|</span>
      <span className="flex items-center gap-1" title="Daily activity goal">
        🎯 <strong>{daily.count}/{daily.goal}</strong>
        {daily.met && <span className="text-success text-xs">✓</span>}
      </span>
      <span className="text-fg-subtle ">|</span>
      <span className="flex items-center gap-1" title="XP earned today">
        ⭐ <strong>{todayXP}</strong> XP
      </span>
    </div>
  );
}
