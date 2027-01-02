import { Link } from 'react-router-dom';
import { Card } from '../ui/Card';
import { DueChip } from '../ui/Chip';
import { formatHm } from '../../lib/format';
import { computeGoalPercentage, computeRemainingSeconds, type SplitSegment } from '../../lib/stats';
import { SLOT_BG_CLASS } from '../../lib/slots';

interface WeekCardProps {
  weekTotalSec: number;
  weeklyGoalSec: number;
  dueCount: number;
  splitSegments: SplitSegment[];
  showViewGoalsLink?: boolean;
}

export function WeekCard({
  weekTotalSec,
  weeklyGoalSec,
  dueCount,
  splitSegments,
  showViewGoalsLink = false,
}: WeekCardProps) {
  const pct = computeGoalPercentage(weekTotalSec, weeklyGoalSec);
  const remainingSec = computeRemainingSeconds(weekTotalSec, weeklyGoalSec);
  const goalReached = weekTotalSec >= weeklyGoalSec && weeklyGoalSec > 0;

  return (
    <Card
      as="section"
      variant="low"
      aria-label="Weekly summary"
      className="p-gutter-xl flex flex-col justify-between gap-gutter-lg transition-colors duration-state-change h-full"
    >
      <div className="flex items-center justify-between gap-gutter-sm">
        <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
          Week
        </span>
        <Link
          to="/revision"
          className="inline-flex items-center hover:opacity-90 transition-opacity rounded-full"
          aria-label={dueCount > 0 ? `${dueCount} revisions due` : 'All caught up'}
        >
          <DueChip count={dueCount} />
        </Link>
      </div>

      <div className="flex items-baseline justify-between gap-gutter-md flex-wrap">
        <span className="font-headline text-headline-lg text-on-surface tabular-nums">
          {formatHm(weekTotalSec)}
        </span>
        <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
          / {formatHm(weeklyGoalSec)} goal
        </span>
      </div>

      <div className="flex flex-col gap-gutter-sm">
        <div
          className="w-full h-2.5 rounded-full bg-surface-container-high overflow-hidden flex gap-0.5"
          aria-label="Subject time distribution"
        >
          {splitSegments.map((seg, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === splitSegments.length - 1;
            const roundClass =
              splitSegments.length === 1
                ? 'rounded-full'
                : isFirst
                  ? 'rounded-l-full'
                  : isLast
                    ? 'rounded-r-full'
                    : '';
            return (
              <div
                key={seg.subjectId}
                className={`h-full ${SLOT_BG_CLASS[seg.slot]} ${roundClass}`}
                style={{ width: `${seg.pct}%` }}
                title={`${seg.subjectName}: ${formatHm(seg.seconds)}`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-gutter-sm font-mono text-mono-sm text-on-surface-variant tabular-nums">
          <span>{pct}%</span>
          <div className="flex items-center gap-gutter-md">
            <span>{goalReached ? 'Goal reached' : `${formatHm(remainingSec)} left`}</span>
            {showViewGoalsLink ? (
              <Link
                to="/goals"
                className="text-on-surface hover:underline underline-offset-4 whitespace-nowrap"
              >
                View goals →
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </Card>
  );
}
