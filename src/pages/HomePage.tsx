import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { TodayRing } from '../components/layout/TodayRing';
import { WeekCard } from '../components/layout/WeekCard';
import { DueChip, SubjectBadge } from '../components/ui/Chip';
import { Icon } from '../components/ui/Button';
import { formatEyebrowDate } from '../lib/dates';
import { formatHm } from '../lib/format';
import { getGreetingLines } from '../lib/greeting';
import { countDueTopics } from '../lib/revision';
import {
  computeGoalPercentage,
  computeRhythmBars,
  computeSplitShares,
  computeSubjectWeekSeconds,
  computeTodaySeconds,
  computeWeekTotalSeconds,
  getSlotForPosition,
} from '../lib/stats';
import { SLOT_BG_CLASS } from '../lib/slots';

export function HomePage() {
  const { user, loading: authLoading } = useAuth();
  const {
    profile,
    activeSubjects,
    sessions,
    activeSession,
    revisionTopics,
    todayStr,
    activeElapsedSec,
    loading,
  } = useData();

  const [greetingNow, setGreetingNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setGreetingNow(new Date());
    const id = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const rawDisplayName =
    loading || authLoading
      ? null
      : profile.displayName?.trim() || user?.displayName?.trim() || null;

  const greeting = useMemo(
    () => getGreetingLines(greetingNow, rawDisplayName),
    [greetingNow, rawDisplayName]
  );

  const todaySeconds = useMemo(
    () => computeTodaySeconds(sessions, todayStr, activeElapsedSec),
    [sessions, todayStr, activeElapsedSec]
  );

  const ringStatus: 'Ready' | 'Running' | 'Paused' | 'Logged' = activeSession
    ? activeSession.pausedAt
      ? 'Paused'
      : 'Running'
    : todaySeconds > 0
      ? 'Logged'
      : 'Ready';

  const rhythmBars = useMemo(
    () => computeRhythmBars(sessions, todayStr, profile.dailyGoalSec, activeElapsedSec),
    [sessions, todayStr, profile.dailyGoalSec, activeElapsedSec]
  );

  const weekTotalSec = useMemo(
    () => computeWeekTotalSeconds(sessions, todayStr, profile.weekStart, activeElapsedSec),
    [sessions, todayStr, profile.weekStart, activeElapsedSec]
  );

  const subjectWeekSec = useMemo(
    () =>
      computeSubjectWeekSeconds(
        sessions,
        todayStr,
        profile.weekStart,
        activeSession?.subjectId ?? null,
        activeElapsedSec
      ),
    [sessions, todayStr, profile.weekStart, activeSession?.subjectId, activeElapsedSec]
  );

  const splitSegments = useMemo(
    () => computeSplitShares(activeSubjects, subjectWeekSec),
    [activeSubjects, subjectWeekSec]
  );

  const dueCount = useMemo(
    () => countDueTopics(revisionTopics, todayStr),
    [revisionTopics, todayStr]
  );

  if (loading) {
    return (
      <div className="flex flex-col gap-gutter-lg flex-1 justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
          <div className="lg:col-span-7 h-[280px] rounded-lg bg-surface-container-low border border-outline-variant" />
          <div className="lg:col-span-5 h-[280px] rounded-lg bg-surface-container-low border border-outline-variant" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <div className="h-[136px] rounded-lg bg-surface-container-low border border-outline-variant" />
          <div className="h-[136px] rounded-lg bg-surface-container-low border border-outline-variant" />
        </div>
      </div>
    );
  }

  const barHeightPx = (ratio: number, seconds: number, maxPx: number) => {
    if (seconds <= 0) return 4;
    return Math.max(6, Math.round(ratio * maxPx));
  };

  return (
    <div className="flex flex-col justify-center flex-1 gap-gutter-md md:gap-gutter-lg">
      {/* Top 12-Column Editorial Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
        {/* Left (7 cols): Sculptural Today Clock + Studio Identity */}
        <section
          aria-label="Today's study clock"
          className="lg:col-span-7 rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col md:flex-row items-center justify-between gap-gutter-md md:gap-gutter-xl transition-colors duration-state-change"
        >
          {/* Mobile Greeting Above Ring */}
          <div className="md:hidden w-full min-w-0 text-center flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
              {formatEyebrowDate(todayStr)}
            </span>
            <p className="font-headline text-display-lg-mobile text-on-surface leading-[38px] tracking-[-0.25px]">
              <span className="block">{greeting.line1}</span>
              <span className="block truncate">{greeting.line2}</span>
            </p>
          </div>

          {/* Desktop Ring */}
          <div className="hidden md:block">
            <TodayRing
              todaySeconds={todaySeconds}
              dailyGoalSec={profile.dailyGoalSec}
              status={ringStatus}
              size="desktop"
            />
          </div>

          {/* Mobile Ring */}
          <div className="md:hidden">
            <TodayRing
              todaySeconds={todaySeconds}
              dailyGoalSec={profile.dailyGoalSec}
              status={ringStatus}
              size="mobile"
            />
          </div>

          {/* Desktop Right Side: Eyebrow, Live Greeting, 7-Day Rhythm with Weekday Initials */}
          <div className="hidden md:flex flex-1 flex-col justify-between gap-gutter-lg self-stretch py-gutter-xs min-w-0">
            <div className="flex flex-col gap-gutter-xs min-w-0">
              <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                {formatEyebrowDate(todayStr)}
              </span>
              <h1 className="font-headline text-display-lg text-on-surface min-w-0">
                <span className="block">{greeting.line1}</span>
                <span className="block truncate">{greeting.line2}</span>
              </h1>
              {activeSubjects.length === 0 && sessions.length === 0 ? (
                <p className="font-body text-body-md text-on-surface-variant mt-gutter-xs">
                  Ready for a 25m block
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-end gap-2 h-[72px]" aria-label="7-day study rhythm">
                {rhythmBars.map((bar) => {
                  const h = barHeightPx(bar.ratio, bar.seconds, 48);
                  const bg =
                    bar.seconds <= 0
                      ? 'bg-surface-container-high'
                      : bar.isToday
                        ? 'bg-secondary'
                        : bar.isOldest
                          ? 'bg-surface-container-high'
                          : 'bg-primary';
                  return (
                    <div key={bar.date} className="flex-1 flex flex-col items-center gap-1">
                      <div
                        className={`w-full rounded-sm ${bg} transition-all duration-state-change`}
                        style={{ height: `${h}px` }}
                        title={`${bar.date}: ${formatHm(bar.seconds)}`}
                      />
                      <span
                        className={`font-mono text-mono-sm ${
                          bar.isToday ? 'text-on-surface' : 'text-on-surface-variant'
                        }`}
                      >
                        {bar.initial}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mobile Below-Ring: 7-Day Rhythm (no labels) + 1-line Week Summary */}
          <div className="md:hidden w-full flex flex-col gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
            <div className="flex items-end gap-1.5 h-7" aria-label="7-day study rhythm">
              {rhythmBars.map((bar) => {
                const h = barHeightPx(bar.ratio, bar.seconds, 28);
                const bg =
                  bar.seconds <= 0
                    ? 'bg-surface-container-high'
                    : bar.isToday
                      ? 'bg-secondary'
                      : bar.isOldest
                        ? 'bg-surface-container-high'
                        : 'bg-primary';
                return (
                  <div
                    key={bar.date}
                    className={`flex-1 rounded-sm ${bg}`}
                    style={{ height: `${h}px` }}
                  />
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-gutter-xs">
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {formatHm(weekTotalSec)} / {formatHm(profile.weeklyGoalSec)}
              </span>
              <Link to="/revision" className="rounded-full">
                <DueChip count={dueCount} />
              </Link>
            </div>
          </div>
        </section>

        {/* Right (5 cols): Desktop Weekly Balance Card */}
        <div className="hidden md:block lg:col-span-5">
          <WeekCard
            weekTotalSec={weekTotalSec}
            weeklyGoalSec={profile.weeklyGoalSec}
            dueCount={dueCount}
            splitSegments={splitSegments}
          />
        </div>
      </div>

      {/* Subject Launchpad or Empty State */}
      {activeSubjects.length === 0 ? (
        <section aria-label="Get started">
          <Link
            to="/subjects?add=1"
            className="group rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex items-center justify-between gap-gutter-md hover:border-primary transition-colors duration-state-change"
          >
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                Ready for a 25m block
              </span>
              <h2 className="font-headline text-headline-md text-on-surface">
                Add your first subject
              </h2>
            </div>
            <span className="w-9 h-9 rounded-full bg-surface-container-low text-on-surface group-hover:bg-primary group-hover:text-on-primary flex items-center justify-center shrink-0 transition-colors duration-state-change">
              <Icon name="arrow_forward" size={18} />
            </span>
          </Link>
        </section>
      ) : (
        <section
          aria-label="Subjects"
          className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm md:gap-gutter-md"
        >
          {activeSubjects.map((subject, idx) => {
            const slot = getSlotForPosition(idx);
            const weekSec = subjectWeekSec.get(subject.id) ?? 0;
            const pct = computeGoalPercentage(weekSec, subject.weeklyTargetSec);
            return (
              <Link
                key={subject.id}
                to={`/focus?subject=${encodeURIComponent(subject.id)}`}
                className="group rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-md md:p-gutter-lg flex flex-col justify-between gap-gutter-sm md:gap-gutter-md hover:border-primary transition-colors duration-state-change"
              >
                {/* Desktop layout */}
                <div className="hidden md:flex items-center justify-between gap-gutter-sm">
                  <SubjectBadge position={idx + 1} slot={slot} />
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {formatHm(weekSec)}
                  </span>
                </div>

                <div className="hidden md:flex items-center justify-between gap-gutter-md">
                  <h2 className="font-headline text-headline-md text-on-surface truncate">
                    {subject.name}
                  </h2>
                  <span className="tap-target w-9 h-9 rounded-full bg-surface-container-low text-on-surface group-hover:bg-primary group-hover:text-on-primary flex items-center justify-center shrink-0 transition-colors duration-state-change">
                    <Icon name="arrow_forward" size={18} />
                  </span>
                </div>

                {/* Mobile compact row layout */}
                <div className="flex md:hidden items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <SubjectBadge position={idx + 1} slot={slot} compact />
                    <h2 className="font-headline text-title-lg text-on-surface truncate">
                      {subject.name}
                    </h2>
                  </div>
                  <div className="flex items-center gap-gutter-sm shrink-0">
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {formatHm(weekSec)}
                    </span>
                    <span className="tap-target w-7 h-7 rounded-full bg-surface-container-low text-on-surface flex items-center justify-center">
                      <Icon name="arrow_forward" size={15} />
                    </span>
                  </div>
                </div>

                <div className="w-full h-1 rounded-full bg-surface-container-low overflow-hidden">
                  <div
                    className={`h-full rounded-full ${SLOT_BG_CLASS[slot]} transition-all duration-state-change`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </Link>
            );
          })}
        </section>
      )}
    </div>
  );
}
