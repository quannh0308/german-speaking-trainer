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
      <h1 className="text-2xl font-bold text-fg ">Profile & Stats</h1>

      {/* Stats cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard emoji="🔥" label="Current Streak" value={`${streak.current} days`} />
        <StatCard emoji="🏅" label="Longest Streak" value={`${streak.longest} days`} />
        <StatCard emoji="⭐" label="Total XP" value={totalXP.toLocaleString()} />
        <StatCard emoji="📈" label="Today's XP" value={`+${todayXP}`} />
      </div>

      {/* Badges */}
      <section>
        <h2 className="text-lg font-semibold text-fg  mb-3">Badges</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {badges.map(badge => (
            <div
              key={badge.id}
              className={`p-4 rounded-lg border text-center transition-all ${
                badge.unlocked
                  ? 'bg-surface  border-accent  shadow-sm'
                  : 'bg-surface-2  border-border  opacity-50'
              }`}
            >
              <div className="text-3xl mb-1">{badge.unlocked ? badge.emoji : '🔒'}</div>
              <div className="text-sm font-medium text-fg ">{badge.name}</div>
              <div className="text-xs text-fg-subtle  mt-1">{badge.description}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Streak History */}
      <section>
        <h2 className="text-lg font-semibold text-fg  mb-3">Streak History</h2>
        {streak.history.length === 0 ? (
          <p className="text-fg-subtle  text-sm">No streak days recorded yet. Complete 5 activities in a day to start!</p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {streak.history.slice(-30).map(date => (
              <div
                key={date}
                className="w-6 h-6 bg-success  rounded-sm"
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
    <div className="bg-surface  rounded-lg p-4 shadow-sm border border-border ">
      <div className="text-2xl mb-1">{emoji}</div>
      <div className="text-lg font-bold text-fg ">{value}</div>
      <div className="text-xs text-fg-subtle ">{label}</div>
    </div>
  );
}
