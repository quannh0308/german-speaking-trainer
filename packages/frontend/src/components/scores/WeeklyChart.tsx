import type { WeeklyScoreEntry } from '../../services/api-provider';

interface WeeklyChartProps {
  data: WeeklyScoreEntry[];
}

/**
 * Bar chart showing weekly scores over time using simple SVG.
 * Each bar represents a week's score with week labels on x-axis
 * and score values on y-axis.
 */
function WeeklyChart({ data }: WeeklyChartProps) {
  if (data.length === 0) {
    return (
      <div className="rounded-lg bg-white p-6 shadow">
        <h3 className="text-lg font-semibold text-gray-900">Weekly Progress</h3>
        <p className="mt-4 text-center text-sm text-gray-500">
          No weekly data yet. Complete some sessions to see your progress!
        </p>
      </div>
    );
  }

  const maxScore = Math.max(...data.map((d) => d.weeklyScore), 1);

  // Chart dimensions
  const chartWidth = 600;
  const chartHeight = 200;
  const paddingTop = 20;
  const paddingBottom = 40;
  const paddingLeft = 50;
  const paddingRight = 20;

  const plotWidth = chartWidth - paddingLeft - paddingRight;
  const plotHeight = chartHeight - paddingTop - paddingBottom;

  const barGap = 4;
  const barWidth = Math.max(
    8,
    (plotWidth - barGap * (data.length - 1)) / data.length
  );

  // Y-axis tick values
  const yTicks = getYTicks(maxScore);

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <h3 className="text-lg font-semibold text-gray-900">Weekly Progress</h3>
      <div className="mt-4 overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="w-full min-w-[400px]"
          role="img"
          aria-label="Weekly scores bar chart"
        >
          {/* Y-axis grid lines and labels */}
          {yTicks.map((tick) => {
            const y =
              paddingTop + plotHeight - (tick / maxScore) * plotHeight;
            return (
              <g key={tick}>
                <line
                  x1={paddingLeft}
                  y1={y}
                  x2={chartWidth - paddingRight}
                  y2={y}
                  stroke="#e5e7eb"
                  strokeWidth={1}
                />
                <text
                  x={paddingLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-gray-500"
                  fontSize={11}
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* X-axis baseline */}
          <line
            x1={paddingLeft}
            y1={paddingTop + plotHeight}
            x2={chartWidth - paddingRight}
            y2={paddingTop + plotHeight}
            stroke="#d1d5db"
            strokeWidth={1}
          />

          {/* Bars */}
          {data.map((entry, index) => {
            const barHeight = (entry.weeklyScore / maxScore) * plotHeight;
            const x = paddingLeft + index * (barWidth + barGap);
            const y = paddingTop + plotHeight - barHeight;
            const label = formatWeekLabel(entry.yearWeek);

            return (
              <g key={entry.yearWeek}>
                {/* Bar */}
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barHeight}
                  rx={2}
                  className="fill-indigo-500 hover:fill-indigo-600"
                />
                {/* Score value above bar */}
                {barHeight > 0 && (
                  <text
                    x={x + barWidth / 2}
                    y={y - 4}
                    textAnchor="middle"
                    className="fill-gray-700"
                    fontSize={10}
                  >
                    {entry.weeklyScore}
                  </text>
                )}
                {/* Week label below bar */}
                <text
                  x={x + barWidth / 2}
                  y={paddingTop + plotHeight + 16}
                  textAnchor="middle"
                  className="fill-gray-500"
                  fontSize={10}
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {/* Legend */}
      <p className="mt-2 text-center text-xs text-gray-400">
        Scores per week ({data.length} week{data.length !== 1 ? 's' : ''})
      </p>
    </div>
  );
}

/** Format "2024-W01" → "W01" for compact display */
function formatWeekLabel(yearWeek: string): string {
  const parts = yearWeek.split('-');
  return parts.length === 2 ? parts[1] : yearWeek;
}

/** Generate sensible y-axis tick values */
function getYTicks(maxValue: number): number[] {
  if (maxValue <= 5) return [0, 1, 2, 3, 4, 5].filter((t) => t <= maxValue);

  const step = Math.ceil(maxValue / 4);
  const ticks: number[] = [];
  for (let i = 0; i <= maxValue; i += step) {
    ticks.push(i);
  }
  if (ticks[ticks.length - 1] < maxValue) {
    ticks.push(maxValue);
  }
  return ticks;
}

export default WeeklyChart;
