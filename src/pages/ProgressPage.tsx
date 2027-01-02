import { useMemo, useState } from 'react';
import { useData } from '../contexts/DataContext';
import { Card } from '../components/ui/Card';
import { Button, Icon } from '../components/ui/Button';
import { SubjectBadge } from '../components/ui/Chip';
import { formatHm, formatHmCompact, formatTimeOfDay } from '../lib/format';
import {
  addLocalMonths,
  buildMonthGrid,
  formatFullDate,
  formatMonthLabel,
  getWeekdayHeaders,
  toLocalDateString,
  toMonthKey,
} from '../lib/dates';
import { getStepLabel } from '../lib/revision';
import {
  computeGoalPercentage,
  computeLongestStreak,
  computeMonthStats,
  computeStreak,
  getHeatmapLevel,
  getSlotForPosition,
  sumSecondsByDate,
} from '../lib/stats';
import { SLOT_BG_CLASS, type SlotIndex } from '../lib/slots';

const MODE_LABELS: Record<string, string> = {
  block: 'Focus block',
  stopwatch: 'Stopwatch',
  manual: 'Manual',
};

export function ProgressPage() {
  const {
    profile,
    activeSubjects,
    subjects,
    sessions,
    activeSession,
    revisionTopics,
    writtenGoals,
    todayStr,
    activeElapsedSec,
  } = useData();

  const currentMonthKey = useMemo(() => toMonthKey(todayStr), [todayStr]);
  const [monthKey, setMonthKey] = useState(currentMonthKey);
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const subjectById = useMemo(() => {
    const map = new Map<string, { name: string; slot: SlotIndex; position: number }>();
    activeSubjects.forEach((s, idx) =>
      map.set(s.id, { name: s.name, slot: getSlotForPosition(idx), position: idx + 1 })
    );
    subjects.forEach((s) => {
      if (!map.has(s.id)) {
        map.set(s.id, { name: s.name, slot: 1, position: 1 });
      }
    });
    return map;
  }, [activeSubjects, subjects]);

  const secondsByDate = useMemo(() => {
    const map = sumSecondsByDate(sessions);
    if (activeElapsedSec > 0) {
      map.set(todayStr, (map.get(todayStr) ?? 0) + Math.floor(activeElapsedSec));
    }
    return map;
  }, [sessions, todayStr, activeElapsedSec]);

  const sessionCountByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sessions) {
      map.set(s.localDate, (map.get(s.localDate) ?? 0) + 1);
    }
    return map;
  }, [sessions]);

  const allTimeTotalSec = useMemo(
    () =>
      sessions.reduce((sum, s) => sum + Math.max(0, s.durationSec), 0) +
      Math.max(0, Math.floor(activeElapsedSec)),
    [sessions, activeElapsedSec]
  );

  const currentStreak = useMemo(
    () => computeStreak(sessions, todayStr, profile.streakMinSec, activeElapsedSec),
    [sessions, todayStr, profile.streakMinSec, activeElapsedSec]
  );

  const longestStreak = useMemo(
    () => computeLongestStreak(sessions, todayStr, profile.streakMinSec, activeElapsedSec),
    [sessions, todayStr, profile.streakMinSec, activeElapsedSec]
  );

  const monthStats = useMemo(
    () =>
      computeMonthStats(
        sessions,
        monthKey,
        todayStr,
        activeSession?.subjectId ?? null,
        activeElapsedSec
      ),
    [sessions, monthKey, todayStr, activeSession?.subjectId, activeElapsedSec]
  );

  const weekdayHeaders = useMemo(
    () => getWeekdayHeaders(profile.weekStart),
    [profile.weekStart]
  );

  const gridCells = useMemo(
    () => buildMonthGrid(monthKey, profile.weekStart),
    [monthKey, profile.weekStart]
  );

  // Detailed breakdown for selectedDate
  const daySessions = useMemo(
    () =>
      sessions
        .filter((s) => s.localDate === selectedDate)
        .sort((a, b) => a.startedAt.localeCompare(b.startedAt)),
    [sessions, selectedDate]
  );

  const dayTotalSec = useMemo(() => {
    const logged = daySessions.reduce((sum, s) => sum + Math.max(0, s.durationSec), 0);
    return selectedDate === todayStr ? logged + Math.max(0, Math.floor(activeElapsedSec)) : logged;
  }, [daySessions, selectedDate, todayStr, activeElapsedSec]);

  const daySubjectTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of daySessions) {
      map.set(s.subjectId, (map.get(s.subjectId) ?? 0) + Math.max(0, s.durationSec));
    }
    if (selectedDate === todayStr && activeSession?.subjectId && activeElapsedSec > 0) {
      map.set(
        activeSession.subjectId,
        (map.get(activeSession.subjectId) ?? 0) + Math.floor(activeElapsedSec)
      );
    }
    return Array.from(map.entries())
      .map(([subjectId, seconds]) => ({ subjectId, seconds }))
      .sort((a, b) => b.seconds - a.seconds);
  }, [daySessions, selectedDate, todayStr, activeSession?.subjectId, activeElapsedSec]);

  const dayRevisions = useMemo(() => {
    const items: Array<{ id: string; title: string; subjectId: string; stepIndex: number }> = [];
    for (const topic of revisionTopics) {
      for (const h of topic.history ?? []) {
        if (h.revisedOn === selectedDate) {
          items.push({
            id: `${topic.id}-${h.stepIndex}`,
            title: topic.title,
            subjectId: topic.subjectId,
            stepIndex: h.stepIndex,
          });
        }
      }
    }
    return items;
  }, [revisionTopics, selectedDate]);

  const dayCompletedGoals = useMemo(
    () =>
      writtenGoals.filter(
        (g) =>
          g.completed &&
          g.completedAt &&
          toLocalDateString(new Date(g.completedAt)) === selectedDate
      ),
    [writtenGoals, selectedDate]
  );

  const dayGoalPct = computeGoalPercentage(dayTotalSec, profile.dailyGoalSec);

  const handleSelectCell = (date: string, inMonth: boolean) => {
    setSelectedDate(date);
    if (!inMonth) {
      setMonthKey(toMonthKey(date));
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header & All-Time / Month Stats Strip */}
      <Card as="section" variant="elevated" className="p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-end justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
              Archive & insights
            </span>
            <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface">
              Progress
            </h1>
          </div>
          {monthKey !== currentMonthKey || selectedDate !== todayStr ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setMonthKey(currentMonthKey);
                setSelectedDate(todayStr);
              }}
            >
              Jump to today
            </Button>
          ) : null}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-sm md:gap-gutter-md">
          <div className="rounded bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
              All time
            </span>
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {formatHm(allTimeTotalSec)}
            </span>
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
              {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}
            </span>
          </div>

          <div className="rounded bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
              {formatMonthLabel(monthKey).split(' ')[0]}
            </span>
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {formatHm(monthStats.totalSec)}
            </span>
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
              {monthStats.activeDays} active {monthStats.activeDays === 1 ? 'day' : 'days'}
            </span>
          </div>

          <div className="rounded bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
              Daily avg
            </span>
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {formatHm(monthStats.avgActiveDaySec)}
            </span>
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
              {monthStats.bestDaySec > 0 ? `Best ${formatHm(monthStats.bestDaySec)}` : 'No sessions yet'}
            </span>
          </div>

          <div className="rounded bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
              Longest streak
            </span>
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {longestStreak}d
            </span>
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
              Current {currentStreak}d
            </span>
          </div>
        </div>
      </Card>

      {/* Main 12-Col Layout: Calendar Heatmap (7) + Selected Day Detail (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Calendar Heatmap */}
        <Card
          as="section"
          variant="elevated"
          aria-label="Study calendar heatmap"
          className="lg:col-span-7 p-gutter-md sm:p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md"
        >
          {/* Month Navigation */}
          <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
            <div className="flex flex-col gap-0.5">
              <h2 className="font-headline text-headline-md text-on-surface">
                {formatMonthLabel(monthKey)}
              </h2>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {formatHm(monthStats.totalSec)} total · {monthStats.activeDays} active ·{' '}
                {monthStats.sessionCount} {monthStats.sessionCount === 1 ? 'session' : 'sessions'}
              </span>
            </div>

            <div className="flex items-center gap-gutter-xs shrink-0">
              <Button
                variant="icon"
                size="sm"
                icon="chevron_left"
                aria-label="Previous month"
                onClick={() => setMonthKey((k) => addLocalMonths(k, -1))}
              />
              <Button
                variant="icon"
                size="sm"
                icon="chevron_right"
                aria-label="Next month"
                onClick={() => setMonthKey((k) => addLocalMonths(k, 1))}
              />
            </div>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
            {weekdayHeaders.map((day) => (
              <span
                key={day}
                className="font-mono text-[11px] sm:text-mono-sm uppercase text-on-surface-variant py-1"
              >
                {day}
              </span>
            ))}
          </div>

          {/* Heatmap Grid */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5" role="grid" aria-label={formatMonthLabel(monthKey)}>
            {gridCells.map((cell) => {
              const sec = secondsByDate.get(cell.date) ?? 0;
              const count = sessionCountByDate.get(cell.date) ?? 0;
              const level = getHeatmapLevel(sec, profile.dailyGoalSec);
              const isToday = cell.date === todayStr;
              const isSelected = cell.date === selectedDate;
              const label =
                sec > 0
                  ? `${formatFullDate(cell.date)}: ${formatHm(sec)} logged, ${count} ${
                      count === 1 ? 'session' : 'sessions'
                    }`
                  : `${formatFullDate(cell.date)}: Nothing logged`;

              return (
                <button
                  key={cell.date}
                  type="button"
                  aria-label={label}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectCell(cell.date, cell.inMonth)}
                  style={{
                    backgroundColor: `var(--heatmap-bg-${level})`,
                    color: `var(--heatmap-fg-${level})`,
                  }}
                  className={`relative min-h-[50px] sm:min-h-[68px] rounded border border-outline-variant p-1 sm:p-1.5 flex flex-col items-start justify-between text-left transition-colors duration-state-change focus-visible:outline-2 focus-visible:outline-primary ${
                    cell.inMonth ? '' : 'opacity-50'
                  } ${
                    isSelected
                      ? 'ring-2 ring-primary ring-offset-0 border-primary z-10'
                      : 'hover:border-primary'
                  }`}
                >
                  <div className="w-full flex items-center justify-between gap-0.5">
                    <span className="font-mono text-[10px] sm:text-mono-sm tabular-nums leading-none">
                      {cell.dayOfMonth}
                    </span>
                    {isToday ? (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-secondary shrink-0"
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>

                  {sec > 0 ? (
                    <>
                      <span className="hidden sm:inline font-mono text-[11px] leading-tight tabular-nums font-medium">
                        {formatHm(sec)}
                      </span>
                      <span className="sm:hidden font-mono text-[10px] leading-none tabular-nums tracking-tight truncate max-w-full">
                        {formatHmCompact(sec)}
                      </span>
                    </>
                  ) : (
                    <span className="font-mono text-[10px] sm:text-[11px] opacity-40 leading-none">
                      —
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Intensity Legend */}
          <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-variant flex-wrap">
            <span className="font-body text-body-sm text-on-surface-variant">
              Select a day to see every session logged.
            </span>
            <div className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-on-surface-variant">
              <span>Less</span>
              {[0, 1, 2, 3, 4].map((lvl) => (
                <span
                  key={lvl}
                  style={{ backgroundColor: `var(--heatmap-bg-${lvl})` }}
                  className="w-3.5 h-3.5 rounded-[5px] border border-outline-variant"
                  aria-hidden="true"
                />
              ))}
              <span>More</span>
            </div>
          </div>
        </Card>

        {/* Selected Day Breakdown */}
        <Card
          as="section"
          variant="elevated"
          aria-label="Selected day log"
          className="lg:col-span-5 p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                Selected day
              </span>
              {selectedDate === todayStr ? (
                <span className="rounded-full bg-secondary-container text-on-secondary-container px-gutter-sm py-0.5 font-mono text-mono-sm">
                  Today
                </span>
              ) : null}
            </div>
            <h2 className="font-headline text-headline-md text-on-surface">
              {formatFullDate(selectedDate)}
            </h2>
          </div>

          {/* Day Total & Progress Bar */}
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-baseline justify-between gap-gutter-sm flex-wrap">
              <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                {formatHm(dayTotalSec)}
              </span>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                / {formatHm(profile.dailyGoalSec)} · {dayGoalPct}%
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-surface-container-low overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all duration-state-change"
                style={{ width: `${dayGoalPct}%` }}
              />
            </div>
          </div>

          {dayTotalSec === 0 && dayRevisions.length === 0 && dayCompletedGoals.length === 0 ? (
            <div className="rounded bg-surface-container-low border border-outline-variant p-gutter-lg text-center">
              <p className="font-body text-body-sm text-on-surface-variant">
                Nothing logged on this day.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-lg">
              {/* By Subject */}
              {daySubjectTotals.length > 0 ? (
                <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                  <h3 className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                    By subject
                  </h3>
                  <div className="flex flex-col gap-gutter-sm">
                    {daySubjectTotals.map((row) => {
                      const meta = subjectById.get(row.subjectId) ?? {
                        name: 'Subject',
                        slot: 1 as SlotIndex,
                        position: 1,
                      };
                      const sharePct =
                        dayTotalSec > 0 ? Math.round((row.seconds / dayTotalSec) * 100) : 0;
                      return (
                        <div key={row.subjectId} className="flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-gutter-sm">
                            <div className="flex items-center gap-gutter-xs min-w-0">
                              <SubjectBadge position={meta.position} slot={meta.slot} compact />
                              <span className="font-body text-body-md text-on-surface truncate">
                                {meta.name}
                              </span>
                            </div>
                            <span className="font-mono text-mono-sm text-on-surface tabular-nums shrink-0">
                              {formatHm(row.seconds)}{' '}
                              <span className="text-on-surface-variant">({sharePct}%)</span>
                            </span>
                          </div>
                          <div className="w-full h-1 rounded-full bg-surface-container-low overflow-hidden">
                            <div
                              className={`h-full rounded-full ${SLOT_BG_CLASS[meta.slot]}`}
                              style={{ width: `${sharePct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Logged Sessions */}
              {daySessions.length > 0 ? (
                <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                  <h3 className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                    Sessions ({daySessions.length})
                  </h3>
                  <div className="flex flex-col gap-gutter-xs">
                    {daySessions.map((sess) => {
                      const meta = subjectById.get(sess.subjectId) ?? {
                        name: 'Subject',
                        slot: 1 as SlotIndex,
                        position: 1,
                      };
                      return (
                        <div
                          key={sess.id}
                          className="rounded bg-surface-container-low border border-outline-variant px-gutter-md py-gutter-sm flex items-start justify-between gap-gutter-sm"
                        >
                          <div className="flex items-start gap-gutter-sm min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${SLOT_BG_CLASS[meta.slot]}`}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="font-body text-body-md text-on-surface truncate">
                                {meta.name}
                              </p>
                              <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                {formatTimeOfDay(sess.startedAt)}–{formatTimeOfDay(sess.endedAt)} ·{' '}
                                {MODE_LABELS[sess.mode] ?? 'Session'}
                              </p>
                              {sess.note ? (
                                <p className="font-body text-body-sm text-on-surface-variant mt-0.5 break-words">
                                  {sess.note}
                                </p>
                              ) : null}
                            </div>
                          </div>
                          <span className="rounded-full bg-surface-container-lowest border border-outline-variant px-gutter-sm py-0.5 font-mono text-mono-sm text-on-surface tabular-nums shrink-0">
                            {formatHm(sess.durationSec)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Revisions Completed That Day */}
              {dayRevisions.length > 0 ? (
                <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                  <h3 className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                    Revisions completed ({dayRevisions.length})
                  </h3>
                  <div className="flex flex-col gap-gutter-xs">
                    {dayRevisions.map((item) => {
                      const meta = subjectById.get(item.subjectId);
                      return (
                        <div
                          key={item.id}
                          className="rounded bg-surface-container-low border border-outline-variant px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-body text-body-sm text-on-surface truncate">
                              {item.title}
                            </p>
                            {meta ? (
                              <p className="font-mono text-mono-sm text-on-surface-variant truncate">
                                {meta.name}
                              </p>
                            ) : null}
                          </div>
                          <span className="rounded-full bg-surface-container-lowest border border-outline-variant px-gutter-sm py-0.5 font-mono text-mono-sm text-on-surface-variant shrink-0">
                            {getStepLabel(item.stepIndex)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Written Goals Completed That Day */}
              {dayCompletedGoals.length > 0 ? (
                <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                  <h3 className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                    Goals completed ({dayCompletedGoals.length})
                  </h3>
                  <div className="flex flex-col gap-gutter-xs">
                    {dayCompletedGoals.map((goal) => (
                      <div
                        key={goal.id}
                        className="rounded bg-surface-container-low border border-outline-variant px-gutter-md py-gutter-sm flex items-center gap-gutter-sm"
                      >
                        <Icon name="check_circle" size={16} className="text-on-surface shrink-0" />
                        <span className="font-body text-body-sm text-on-surface truncate">
                          {goal.title}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </Card>
      </div>

      {/* Selected Month Breakdown by Subject */}
      {monthStats.subjectTotals.length > 0 ? (
        <Card as="section" variant="elevated" className="p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
          <h2 className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
            {formatMonthLabel(monthKey)} by subject
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            {monthStats.subjectTotals.map((row) => {
              const meta = subjectById.get(row.subjectId) ?? {
                name: 'Subject',
                slot: 1 as SlotIndex,
                position: 1,
              };
              const pct =
                monthStats.totalSec > 0 ? Math.round((row.seconds / monthStats.totalSec) * 100) : 0;
              return (
                <div key={row.subjectId} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <div className="flex items-center gap-gutter-xs min-w-0">
                      <SubjectBadge position={meta.position} slot={meta.slot} compact />
                      <span className="font-body text-body-md text-on-surface truncate">
                        {meta.name}
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0">
                      {formatHm(row.seconds)} · {pct}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-surface-container-low overflow-hidden">
                    <div
                      className={`h-full rounded-full ${SLOT_BG_CLASS[meta.slot]}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
