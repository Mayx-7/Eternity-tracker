import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../contexts/DataContext';
import { Card } from '../components/ui/Card';
import { Button, Icon } from '../components/ui/Button';
import { Chip, SubjectBadge } from '../components/ui/Chip';
import { Modal } from '../components/ui/Modal';
import { formatHm } from '../lib/format';
import {
  addLocalDays,
  addLocalMonths,
  formatMonthLabel,
  formatShortDate,
  formatWeekRange,
  getWeekStartDate,
  toMonthKey,
} from '../lib/dates';
import {
  computeGoalPercentage,
  computePreviousWeeks,
  computeRemainingSeconds,
  computeStreak,
  computeSubjectWeekSeconds,
  computeTodaySeconds,
  computeWeekTotalSeconds,
  getSlotForPosition,
} from '../lib/stats';
import { SLOT_BG_CLASS, type SlotIndex } from '../lib/slots';
import type { GoalPeriod, WrittenGoal } from '../types';

function StepperControl({
  label,
  unit,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (next: number) => void;
}) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div className="flex items-center gap-gutter-xs">
      <Button
        variant="icon"
        size="sm"
        icon="remove"
        aria-label={`Decrease ${label}`}
        onClick={() => onChange(clamp(Number((value - step).toFixed(2))))}
      />
      <div className="inline-flex items-center rounded bg-surface border border-outline-variant px-2 py-1">
        <input
          type="number"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (!Number.isNaN(parsed) && parsed >= min && parsed <= max) onChange(parsed);
          }}
          className="w-14 bg-transparent border-0 p-0 text-center font-mono text-mono-md text-on-surface tabular-nums focus:ring-0"
        />
        <span className="font-mono text-mono-sm text-on-surface-variant ml-0.5">{unit}</span>
      </div>
      <Button
        variant="icon"
        size="sm"
        icon="add"
        aria-label={`Increase ${label}`}
        onClick={() => onChange(clamp(Number((value + step).toFixed(2))))}
      />
    </div>
  );
}

interface WrittenGoalsCardProps {
  period: GoalPeriod;
  eyebrow: string;
  isCurrentPeriod: boolean;
  goals: WrittenGoal[];
  subjectById: Map<string, { name: string; slot: SlotIndex }>;
  onPrevPeriod: () => void;
  onNextPeriod: () => void;
  onResetPeriod: () => void;
  onOpenAdd: () => void;
  onToggleGoal: (id: string) => Promise<void>;
  onEditGoal: (goal: WrittenGoal) => void;
  onDeleteGoal: (id: string) => Promise<void>;
}

function WrittenGoalsCard({
  period,
  eyebrow,
  isCurrentPeriod,
  goals,
  subjectById,
  onPrevPeriod,
  onNextPeriod,
  onResetPeriod,
  onOpenAdd,
  onToggleGoal,
  onEditGoal,
  onDeleteGoal,
}: WrittenGoalsCardProps) {
  const doneCount = goals.filter((g) => g.completed).length;
  const pct = goals.length > 0 ? Math.round((doneCount / goals.length) * 100) : 0;
  const heading = period === 'weekly' ? 'Weekly goals' : 'Monthly goals';
  const emptyText =
    period === 'weekly'
      ? 'No goals written for this week yet.'
      : 'No goals written for this month yet.';

  return (
    <Card
      as="section"
      variant="elevated"
      aria-label={heading}
      className="p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md h-full"
    >
      {/* Header matching reference: Eyebrow + Fraunces Title + "+ Add goal" pill */}
      <div className="flex items-start justify-between gap-gutter-md">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-gutter-xs flex-wrap">
            <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
              {eyebrow}
            </span>
            <button
              type="button"
              onClick={onPrevPeriod}
              aria-label={`Previous ${period === 'weekly' ? 'week' : 'month'}`}
              className="tap-target w-6 h-6 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container flex items-center justify-center transition-colors duration-state-change"
            >
              <Icon name="chevron_left" size={15} />
            </button>
            <button
              type="button"
              onClick={onNextPeriod}
              aria-label={`Next ${period === 'weekly' ? 'week' : 'month'}`}
              className="tap-target w-6 h-6 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container flex items-center justify-center transition-colors duration-state-change"
            >
              <Icon name="chevron_right" size={15} />
            </button>
            {!isCurrentPeriod ? (
              <button
                type="button"
                onClick={onResetPeriod}
                className="font-mono text-mono-sm text-on-surface-variant hover:text-on-surface underline underline-offset-4 ml-1"
              >
                Current
              </button>
            ) : null}
          </div>
          <h2 className="font-headline text-headline-md md:text-[28px] md:leading-[34px] text-on-surface">
            {heading}
          </h2>
        </div>

        <Button
          variant="secondary"
          size="sm"
          icon="add"
          onClick={onOpenAdd}
          className="shrink-0 bg-surface-container-low"
        >
          Add goal
        </Button>
      </div>

      {/* Progress Row + Thin Bar */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-gutter-sm font-mono text-mono-sm text-on-surface-variant tabular-nums">
          <span>
            {doneCount} / {goals.length} completed
          </span>
          <span>{pct}%</span>
        </div>
        <div className="w-full h-1 rounded-full bg-surface-container-high overflow-hidden">
          <div
            className="h-full rounded-full bg-primary transition-all duration-state-change"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Goal Rows */}
      <div className="flex flex-col gap-gutter-sm flex-1 pt-1">
        {goals.length === 0 ? (
          <div className="rounded bg-surface-container-low border border-outline-variant p-gutter-lg text-center">
            <p className="font-body text-body-sm text-on-surface-variant">{emptyText}</p>
          </div>
        ) : (
          goals.map((goal) => {
            const subjectMeta = goal.subjectId ? subjectById.get(goal.subjectId) : null;
            return (
              <div
                key={goal.id}
                className="rounded bg-surface-container-lowest border border-outline-variant p-gutter-md flex items-start justify-between gap-gutter-md transition-colors duration-state-change hover:border-outline"
              >
                <div className="flex items-start gap-gutter-sm min-w-0 flex-1">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={goal.completed}
                    aria-label={
                      goal.completed
                        ? `Mark "${goal.title}" incomplete`
                        : `Mark "${goal.title}" complete`
                    }
                    onClick={() => onToggleGoal(goal.id)}
                    className={`tap-target mt-0.5 w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors duration-state-change ${
                      goal.completed
                        ? 'bg-primary border-primary text-on-primary'
                        : 'bg-transparent border-outline text-transparent hover:border-primary'
                    }`}
                  >
                    <Icon name="check" size={14} />
                  </button>

                  <div className="min-w-0 flex flex-col gap-1.5 flex-1">
                    <div className="flex flex-col gap-0.5">
                      <span
                        className={`font-body text-body-md font-medium leading-snug break-words ${
                          goal.completed ? 'line-through text-on-surface-variant' : 'text-on-surface'
                        }`}
                      >
                        {goal.title}
                      </span>
                      {goal.description ? (
                        <span className="font-body text-body-sm text-on-surface-variant leading-snug break-words">
                          {goal.description}
                        </span>
                      ) : null}
                    </div>

                    <div className="pt-0.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-2.5 py-0.5 font-mono text-[11px] leading-tight text-on-surface-variant max-w-full">
                        {subjectMeta ? (
                          <>
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${SLOT_BG_CLASS[subjectMeta.slot]}`}
                              aria-hidden="true"
                            />
                            <span className="truncate">{subjectMeta.name}</span>
                          </>
                        ) : (
                          <span>General</span>
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onEditGoal(goal)}
                    aria-label={`Edit "${goal.title}"`}
                    className="tap-target w-8 h-8 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container flex items-center justify-center transition-colors duration-state-change"
                  >
                    <Icon name="edit" size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteGoal(goal.id)}
                    aria-label={`Delete "${goal.title}"`}
                    className="tap-target w-8 h-8 rounded-full text-on-surface-variant hover:text-error hover:bg-surface-container flex items-center justify-center transition-colors duration-state-change"
                  >
                    <Icon name="delete" size={16} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </Card>
  );
}

export function GoalsPage() {
  const {
    profile,
    activeSubjects,
    subjects,
    sessions,
    activeSession,
    writtenGoals,
    todayStr,
    activeElapsedSec,
    updateProfile,
    updateSubject,
    addWrittenGoal,
    updateWrittenGoal,
    toggleWrittenGoal,
    deleteWrittenGoal,
  } = useData();

  const currentWeekKey = useMemo(
    () => getWeekStartDate(todayStr, profile.weekStart),
    [todayStr, profile.weekStart]
  );
  const currentMonthKey = useMemo(() => toMonthKey(todayStr), [todayStr]);

  const [selectedWeekKey, setSelectedWeekKey] = useState(currentWeekKey);
  const [selectedMonthKey, setSelectedMonthKey] = useState(currentMonthKey);

  useEffect(() => {
    setSelectedWeekKey(currentWeekKey);
  }, [currentWeekKey]);

  // Unified Add / Edit Goal Modal (sophisticated pill-based subject picker)
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<WrittenGoal | null>(null);
  const [formPeriod, setFormPeriod] = useState<GoalPeriod>('weekly');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formSubjectId, setFormSubjectId] = useState<string>('');
  const [formError, setFormError] = useState('');
  const [formSaving, setFormSaving] = useState(false);

  const subjectById = useMemo(() => {
    const map = new Map<string, { name: string; slot: SlotIndex }>();
    activeSubjects.forEach((s, idx) =>
      map.set(s.id, { name: s.name, slot: getSlotForPosition(idx) })
    );
    subjects.forEach((s) => {
      if (!map.has(s.id)) map.set(s.id, { name: s.name, slot: 1 });
    });
    return map;
  }, [activeSubjects, subjects]);

  const weeklyGoalsList = useMemo(
    () =>
      writtenGoals
        .filter((g) => g.period === 'weekly' && g.periodKey === selectedWeekKey)
        .sort(
          (a, b) =>
            Number(a.completed) - Number(b.completed) || a.createdAt.localeCompare(b.createdAt)
        ),
    [writtenGoals, selectedWeekKey]
  );

  const monthlyGoalsList = useMemo(
    () =>
      writtenGoals
        .filter((g) => g.period === 'monthly' && g.periodKey === selectedMonthKey)
        .sort(
          (a, b) =>
            Number(a.completed) - Number(b.completed) || a.createdAt.localeCompare(b.createdAt)
        ),
    [writtenGoals, selectedMonthKey]
  );

  const todaySec = useMemo(
    () => computeTodaySeconds(sessions, todayStr, activeElapsedSec),
    [sessions, todayStr, activeElapsedSec]
  );

  const weekTotalSec = useMemo(
    () => computeWeekTotalSeconds(sessions, todayStr, profile.weekStart, activeElapsedSec),
    [sessions, todayStr, profile.weekStart, activeElapsedSec]
  );

  const weekPct = computeGoalPercentage(weekTotalSec, profile.weeklyGoalSec);
  const weekLeftSec = computeRemainingSeconds(weekTotalSec, profile.weeklyGoalSec);
  const todayPct = computeGoalPercentage(todaySec, profile.dailyGoalSec);

  const streak = useMemo(
    () => computeStreak(sessions, todayStr, profile.streakMinSec, activeElapsedSec),
    [sessions, todayStr, profile.streakMinSec, activeElapsedSec]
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

  const previousWeeks = useMemo(
    () => computePreviousWeeks(sessions, todayStr, profile.weekStart, profile.weeklyGoalSec, 4),
    [sessions, todayStr, profile.weekStart, profile.weeklyGoalSec]
  );

  const openAddGoal = (period: GoalPeriod) => {
    setEditingGoal(null);
    setFormPeriod(period);
    setFormTitle('');
    setFormDescription('');
    setFormSubjectId('');
    setFormError('');
    setGoalModalOpen(true);
  };

  const openEditGoal = (goal: WrittenGoal) => {
    setEditingGoal(goal);
    setFormPeriod(goal.period);
    setFormTitle(goal.title);
    setFormDescription(goal.description ?? '');
    setFormSubjectId(goal.subjectId ?? '');
    setFormError('');
    setGoalModalOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = formTitle.trim();
    if (!trimmed) {
      setFormError('Write a goal title.');
      return;
    }
    setFormSaving(true);
    try {
      const desc = formDescription.trim();
      if (editingGoal) {
        const nextKey =
          formPeriod === editingGoal.period
            ? editingGoal.periodKey
            : formPeriod === 'weekly'
              ? selectedWeekKey
              : selectedMonthKey;
        await updateWrittenGoal(editingGoal.id, {
          title: trimmed,
          description: desc,
          subjectId: formSubjectId || null,
          period: formPeriod,
          periodKey: nextKey,
        });
      } else {
        await addWrittenGoal({
          period: formPeriod,
          periodKey: formPeriod === 'weekly' ? selectedWeekKey : selectedMonthKey,
          title: trimmed,
          description: desc || undefined,
          subjectId: formSubjectId || null,
        });
      }
      setGoalModalOpen(false);
    } catch {
      setFormError('Could not save goal. Please try again.');
    } finally {
      setFormSaving(false);
    }
  };

  const ringCirc = 2 * Math.PI * 58;
  const ringOffset = ringCirc * (1 - weekPct / 100);

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Top 12-Col Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
        <Card
          variant="elevated"
          className="lg:col-span-7 p-gutter-lg md:p-gutter-xl flex flex-col sm:flex-row items-center gap-gutter-xl"
        >
          <div className="relative w-[144px] h-[144px] flex items-center justify-center shrink-0">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 144 144" aria-hidden="true">
              <circle
                cx="72"
                cy="72"
                r="58"
                fill="none"
                className="stroke-surface-container-low"
                strokeWidth="7"
              />
              {weekPct > 0 ? (
                <circle
                  cx="72"
                  cy="72"
                  r="58"
                  fill="none"
                  className="stroke-primary transition-all duration-state-change"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                />
              ) : null}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                Weekly
              </span>
              <span className="font-headline text-headline-lg tabular-nums">{weekPct}%</span>
            </div>
          </div>

          <div className="flex-1 flex flex-col gap-gutter-md self-stretch justify-between min-w-0">
            <div>
              <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                Target rhythm
              </span>
              <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface">
                Goals
              </h1>
              <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums mt-1">
                {formatHm(weekTotalSec)} / {formatHm(profile.weeklyGoalSec)} ·{' '}
                {weekLeftSec > 0 ? `${formatHm(weekLeftSec)} left` : 'Goal reached'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
              <span className="font-label text-label-md text-on-surface">Weekly goal</span>
              <StepperControl
                label="Weekly goal"
                unit="h"
                value={Math.round((profile.weeklyGoalSec / 3600) * 2) / 2}
                min={1}
                max={100}
                step={1}
                onChange={(h) => updateProfile({ weeklyGoalSec: Math.round(h * 3600) })}
              />
            </div>
          </div>
        </Card>

        <Card
          variant="low"
          className="lg:col-span-5 p-gutter-lg md:p-gutter-xl flex flex-col justify-between gap-gutter-lg"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
              Daily goal
            </span>
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
              {todayPct}% today
            </span>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-baseline justify-between gap-gutter-sm flex-wrap">
              <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                {formatHm(todaySec)}
              </span>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                / {formatHm(profile.dailyGoalSec)}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
              <div
                className="h-full rounded-full bg-tertiary transition-all duration-state-change"
                style={{ width: `${todayPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-md text-on-surface">Daily goal</span>
              <StepperControl
                label="Daily goal"
                unit="h"
                value={Math.round((profile.dailyGoalSec / 3600) * 2) / 2}
                min={0.5}
                max={16}
                step={0.5}
                onChange={(h) => updateProfile({ dailyGoalSec: Math.round(h * 3600) })}
              />
            </div>
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-md text-on-surface">
                Streak minimum ({streak}d)
              </span>
              <StepperControl
                label="Streak minimum"
                unit="m"
                value={Math.round(profile.streakMinSec / 60)}
                min={5}
                max={240}
                step={5}
                onChange={(m) => updateProfile({ streakMinSec: Math.round(m * 60) })}
              />
            </div>
          </div>
        </Card>
      </div>

      {/* Written Weekly & Monthly Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-stretch">
        <WrittenGoalsCard
          period="weekly"
          eyebrow={`Week of ${formatShortDate(selectedWeekKey)}`}
          isCurrentPeriod={selectedWeekKey === currentWeekKey}
          goals={weeklyGoalsList}
          subjectById={subjectById}
          onPrevPeriod={() => setSelectedWeekKey((k) => addLocalDays(k, -7))}
          onNextPeriod={() => setSelectedWeekKey((k) => addLocalDays(k, 7))}
          onResetPeriod={() => setSelectedWeekKey(currentWeekKey)}
          onOpenAdd={() => openAddGoal('weekly')}
          onToggleGoal={toggleWrittenGoal}
          onEditGoal={openEditGoal}
          onDeleteGoal={deleteWrittenGoal}
        />

        <WrittenGoalsCard
          period="monthly"
          eyebrow={formatMonthLabel(selectedMonthKey)}
          isCurrentPeriod={selectedMonthKey === currentMonthKey}
          goals={monthlyGoalsList}
          subjectById={subjectById}
          onPrevPeriod={() => setSelectedMonthKey((k) => addLocalMonths(k, -1))}
          onNextPeriod={() => setSelectedMonthKey((k) => addLocalMonths(k, 1))}
          onResetPeriod={() => setSelectedMonthKey(currentMonthKey)}
          onOpenAdd={() => openAddGoal('monthly')}
          onToggleGoal={toggleWrittenGoal}
          onEditGoal={openEditGoal}
          onDeleteGoal={deleteWrittenGoal}
        />
      </div>

      {/* Per-Subject Targets */}
      <section aria-label="Subject weekly targets" className="flex flex-col gap-gutter-sm">
        <h2 className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
          Subject targets
        </h2>
        {activeSubjects.length === 0 ? (
          <Card variant="low" className="p-gutter-lg font-body text-body-sm text-on-surface-variant">
            Add subjects to set weekly targets for each one.
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            {activeSubjects.map((subject, idx) => {
              const slot = getSlotForPosition(idx);
              const weekSec = subjectWeekSec.get(subject.id) ?? 0;
              const pct = computeGoalPercentage(weekSec, subject.weeklyTargetSec);
              return (
                <Card
                  key={subject.id}
                  variant="elevated"
                  className="p-gutter-lg flex flex-col gap-gutter-md"
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <SubjectBadge position={idx + 1} slot={slot} />
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {formatHm(weekSec)} / {formatHm(subject.weeklyTargetSec)}
                    </span>
                  </div>
                  <h3 className="font-headline text-headline-md text-on-surface truncate">
                    {subject.name}
                  </h3>
                  <div className="w-full h-1.5 rounded-full bg-surface-container-low overflow-hidden">
                    <div
                      className={`h-full rounded-full ${SLOT_BG_CLASS[slot]}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {pct}%
                    </span>
                    <StepperControl
                      label={`${subject.name} weekly target`}
                      unit="h"
                      value={Math.round((subject.weeklyTargetSec / 3600) * 2) / 2}
                      min={0.5}
                      max={100}
                      step={0.5}
                      onChange={(h) =>
                        updateSubject(subject.id, { weeklyTargetSec: Math.round(h * 3600) })
                      }
                    />
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Previous 4 Weeks */}
      <Card as="section" variant="elevated" className="p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
          <h2 className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
            Previous 4 weeks
          </h2>
          <Link
            to="/progress"
            className="font-label text-label-md text-on-surface-variant hover:text-on-surface underline-offset-4 hover:underline"
          >
            View full progress →
          </Link>
        </div>
        <div className="flex flex-col gap-gutter-md">
          {previousWeeks.map((week) => (
            <div key={week.weekStart} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-gutter-sm font-mono text-mono-sm tabular-nums">
                <span className="text-on-surface">{formatWeekRange(week.weekStart)}</span>
                <span className="text-on-surface-variant">
                  {formatHm(week.totalSec)} / {formatHm(week.goalSec)} · {week.pct}%
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-surface-container-low overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-state-change"
                  style={{ width: `${Math.round(week.ratio * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Sophisticated Add / Edit Goal Modal with Pill Subject Selection */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={editingGoal ? 'Edit goal' : formPeriod === 'weekly' ? 'Add weekly goal' : 'Add monthly goal'}
        subtitle={
          formPeriod === 'weekly'
            ? `Week of ${formatWeekRange(selectedWeekKey)}`
            : formatMonthLabel(selectedMonthKey)
        }
      >
        <form onSubmit={handleSaveGoal} className="flex flex-col gap-gutter-md">
          {/* Timeframe toggle */}
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-on-surface">Timeframe</span>
            <div
              className="inline-flex self-start items-center rounded-full bg-surface-container-low border border-outline-variant p-0.5"
              role="group"
              aria-label="Goal timeframe"
            >
              {(['weekly', 'monthly'] as GoalPeriod[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setFormPeriod(opt)}
                  className={`rounded-full px-gutter-md py-1.5 min-h-[34px] font-label text-label-md transition-colors duration-state-change ${
                    formPeriod === opt ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                  }`}
                >
                  {opt === 'weekly' ? 'Weekly' : 'Monthly'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="goal-title-input" className="font-label text-label-md text-on-surface">
              Goal
            </label>
            <input
              id="goal-title-input"
              type="text"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder={
                formPeriod === 'weekly'
                  ? 'Finish SN1 and SN2 problem set'
                  : 'Complete Chapters 1–4 of Linear Algebra'
              }
              maxLength={160}
              required
              autoFocus
              className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3.5 py-2.5 placeholder:text-on-surface-variant focus:border-primary focus:ring-0"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="goal-desc-input" className="font-label text-label-md text-on-surface">
              Details (optional)
            </label>
            <input
              id="goal-desc-input"
              type="text"
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Short note, chapter range, or drill target"
              maxLength={200}
              className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3.5 py-2.5 placeholder:text-on-surface-variant focus:border-primary focus:ring-0"
            />
          </div>

          {/* Sophisticated pill-based subject selector (no native <select>!) */}
          <div className="flex flex-col gap-2">
            <span className="font-label text-label-md text-on-surface">Subject</span>
            <div className="flex flex-wrap gap-gutter-xs" role="group" aria-label="Select subject">
              <Chip
                active={formSubjectId === ''}
                onClick={() => setFormSubjectId('')}
              >
                General
              </Chip>
              {activeSubjects.map((s, idx) => (
                <Chip
                  key={s.id}
                  slot={getSlotForPosition(idx)}
                  active={formSubjectId === s.id}
                  onClick={() => setFormSubjectId(s.id)}
                >
                  {s.name}
                </Chip>
              ))}
            </div>
          </div>

          {formError ? (
            <p role="alert" className="font-body text-body-sm text-error">
              {formError}
            </p>
          ) : null}

          <div className="flex justify-end gap-gutter-sm pt-gutter-xs border-t border-outline-variant">
            <Button type="button" variant="secondary" size="sm" onClick={() => setGoalModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={formSaving}>
              {editingGoal ? 'Save changes' : 'Add goal'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
