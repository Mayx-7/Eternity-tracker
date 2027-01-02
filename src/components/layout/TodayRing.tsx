import { StatusChip } from '../ui/Chip';
import { formatClock } from '../../lib/format';

interface TodayRingProps {
  todaySeconds: number;
  dailyGoalSec: number;
  status: 'Ready' | 'Running' | 'Paused' | 'Logged';
  size?: 'desktop' | 'mobile';
}

export function TodayRing({ todaySeconds, dailyGoalSec, status, size = 'desktop' }: TodayRingProps) {
  const isDesktop = size === 'desktop';
  const dim = isDesktop ? 216 : 188;
  const center = dim / 2;
  const outerR = isDesktop ? 98 : 85;
  const innerR = isDesktop ? 84 : 73;
  const outerDash = isDesktop ? '1.5 8.76' : '1.5 7.4';
  const cardinalDash = isDesktop ? '2 151.94' : '2 131.52';
  const strokeW = isDesktop ? 5 : 4.5;
  const dotR = isDesktop ? 4 : 3.5;

  const circumference = 2 * Math.PI * innerR;
  const ratio = dailyGoalSec > 0 ? Math.min(1, Math.max(0, todaySeconds / dailyGoalSec)) : 0;
  const dashOffset = circumference * (1 - ratio);
  const angle = ratio * Math.PI * 2;
  const dotX = center + innerR * Math.cos(angle);
  const dotY = center + innerR * Math.sin(angle);

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 ${
        isDesktop ? 'w-[216px] h-[216px]' : 'w-[188px] h-[188px]'
      }`}
    >
      <svg
        className="w-full h-full -rotate-90"
        viewBox={`0 0 ${dim} ${dim}`}
        aria-hidden="true"
      >
        <circle
          cx={center}
          cy={center}
          r={outerR}
          fill="none"
          className="stroke-outline-variant"
          strokeWidth={1.5}
          strokeDasharray={outerDash}
        />
        <circle
          cx={center}
          cy={center}
          r={outerR}
          fill="none"
          className="stroke-on-surface-variant"
          strokeWidth={3}
          strokeDasharray={cardinalDash}
        />
        <circle
          cx={center}
          cy={center}
          r={innerR}
          fill="none"
          className="stroke-surface-container-low"
          strokeWidth={strokeW}
        />
        {ratio > 0 ? (
          <circle
            cx={center}
            cy={center}
            r={innerR}
            fill="none"
            className="stroke-primary transition-all duration-state-change"
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        ) : null}
        <circle
          cx={dotX}
          cy={dotY}
          r={dotR}
          className={ratio > 0 ? 'fill-secondary' : 'fill-outline-variant'}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center gap-gutter-xs text-center">
        <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
          Today
        </span>
        <span className="font-mono text-headline-md text-on-surface tabular-nums tracking-tight">
          {formatClock(todaySeconds)}
        </span>
        {isDesktop ? <StatusChip status={status} /> : null}
      </div>
    </div>
  );
}
