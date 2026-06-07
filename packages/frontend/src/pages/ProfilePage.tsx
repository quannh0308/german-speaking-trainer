import { useStreak } from '../hooks/useStreak';
import { useXP } from '../hooks/useXP';
import { useBadges } from '../hooks/useBadges';

export default function ProfilePage() {
  const { getStreak } = useStreak();
  const { getTotalXP, getTodayXP } = useXP();
  const { getAllBadges } = useBadges();

  const streak = getStreak();
  const totalXP = getTotalXP();
  const todayXP = getTodayXP();
  const badges = getAllBadges();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Profile & Stats</h1>

      {/* Stats cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard emoji="🔥" label="Current Streak" value={`${streak.current} days`} />
        <StatCard emoji="🏅" label="Longest Streak" value={`${streak.longest} days`} />
        <StatCard emoji="⭐" label="Total XP" value={totalXP.toLocaleString()} />
        <StatCard emoji="📈" label="Today's XP" value={`+${todayXP}`} />
      </div>

      {/* Badges */}
      <section>
        <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-3">Badges</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {badges.map(badge => (
            <div
              key={badge.id}
              className={`p-4 rounded-lg border text-center transition-all ${
                badge.unlocked
                  ? 'bg-white dark:bg-gray-800 border-indigo-200 dark:border-indigo-700 shadow-sm'
                  : 'bg-gray-100 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700 opacity-50'
              }`}
            >
              <div className="text-3xl mb-1">{badge.unlocked ? badge.emoji : '🔒'}</div>
              <div className="text-sm font-medium text-gray-900 dark:text-white">{badge.name}</div>
              <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{badge.description}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Streak History */}
      <section>
        <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-3">Streak History</h2>
        {streak.history.length === 0 ? (
          <p className="text-gray-500 dark:text-gray-400 text-sm">No streak days recorded yet. Complete 5 activities in a day to start!</p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {streak.history.slice(-30).map(date => (
              <div
                key={date}
                className="w-6 h-6 bg-green-400 dark:bg-green-600 rounded-sm"
                title={date}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({ emoji, label, value }: { emoji: string; label: string; value: string }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg p-4 shadow-sm border border-gray-100 dark:border-gray-700">
      <div className="text-2xl mb-1">{emoji}</div>
      <div className="text-lg font-bold text-gray-900 dark:text-white">{value}</div>
      <div className="text-xs text-gray-500 dark:text-gray-400">{label}</div>
    </div>
  );
}
