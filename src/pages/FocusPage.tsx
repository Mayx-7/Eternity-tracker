import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../contexts/DataContext';
import { Card } from '../components/ui/Card';
import { Button, Icon } from '../components/ui/Button';
import { Chip, DueChip } from '../components/ui/Chip';
import { Modal } from '../components/ui/Modal';
import { WeekCard } from '../components/layout/WeekCard';
import { formatHm, formatTimeOfDay, formatTimer } from '../lib/format';
import { combineLocalDateAndTime } from '../lib/dates';
import { countDueTopics, getDaysOverdue, getStepLabel, getTopicStatus } from '../lib/revision';
import {
  computeSplitShares,
  computeSubjectWeekSeconds,
  computeTodaySeconds,
  computeWeekTotalSeconds,
  getSlotForPosition,
} from '../lib/stats';
import { getBlockRemainingSeconds, getTimerRingProgress } from '../lib/timer';
import { SLOT_BG_CLASS } from '../lib/slots';
import type { StudySession } from '../types';

export function FocusPage() {
  const {
    profile,
    activeSubjects,
    subjects,
    sessions,
    activeSession,
    revisionTopics,
    todayStr,
    nowMs,
    activeElapsedSec,
    activeBlockCompleted,
    startActiveSession,
    pauseActiveSession,
    resumeActiveSession,
    discardActiveSession,
    finishActiveSession,
    addSession,
    updateSession,
    deleteSession,
    markTopicRevised,
  } = useData();
  const [searchParams, setSearchParams] = useSearchParams();

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [mode, setMode] = useState<'block' | 'stopwatch'>('block');
  const [presetMin, setPresetMin] = useState<number>(25);
  const [customOpen, setCustomOpen] = useState(false);
  const [customMinInput, setCustomMinInput] = useState('45');

  const [finishOpen, setFinishOpen] = useState(false);
  const [finishNote, setFinishNote] = useState('');
  const [finishSaving, setFinishSaving] = useState(false);
  const [confirmShortOpen, setConfirmShortOpen] = useState(false);

  const [manualOpen, setManualOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<StudySession | null>(null);
  const [mSubjectId, setMSubjectId] = useState('');
  const [mDate, setMDate] = useState(todayStr);
  const [mStart, setMStart] = useState('09:00');
  const [mDurationMin, setMDurationMin] = useState('25');
  const [mNote, setMNote] = useState('');
  const [mError, setMError] = useState('');
  const [mSaving, setMSaving] = useState(false);

  // Sync subject selection with query param or active session
  useEffect(() => {
    if (activeSession) {
      setSelectedSubjectId(activeSession.subjectId);
      setMode(activeSession.mode);
      if (activeSession.mode === 'block' && activeSession.targetSec) {
        setPresetMin(Math.round(activeSession.targetSec / 60));
      }
      return;
    }
    const qp = searchParams.get('subject');
    if (qp && activeSubjects.some((s) => s.id === qp)) {
      setSelectedSubjectId(qp);
    } else if (activeSubjects.length > 0) {
      setSelectedSubjectId((prev) =>
        prev && activeSubjects.some((s) => s.id === prev) ? prev : activeSubjects[0].id
      );
    }
  }, [activeSession, activeSubjects, searchParams]);

  const handleSelectSubject = (subjectId: string) => {
    if (activeSession) return;
    setSelectedSubjectId(subjectId);
    const next = new URLSearchParams(searchParams);
    next.set('subject', subjectId);
    setSearchParams(next, { replace: true });
  };

  const subjectById = useMemo(() => {
    const map = new Map<string, { name: string; slot: 1 | 2 | 3 | 4; index: number }>();
    activeSubjects.forEach((s, idx) => map.set(s.id, { name: s.name, slot: getSlotForPosition(idx), index: idx }));
    subjects.forEach((s) => {
      if (!map.has(s.id)) map.set(s.id, { name: s.name, slot: 1, index: 0 });
    });
    return map;
  }, [activeSubjects, subjects]);

  const todaySeconds = useMemo(
    () => computeTodaySeconds(sessions, todayStr, activeElapsedSec),
    [sessions, todayStr, activeElapsedSec]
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

  const dueTopics = useMemo(
    () => revisionTopics.filter((t) => getTopicStatus(t, todayStr) === 'due'),
    [revisionTopics, todayStr]
  );

  const dueCount = useMemo(() => countDueTopics(revisionTopics, todayStr), [revisionTopics, todayStr]);

  const todaySessions = useMemo(
    () => sessions.filter((s) => s.localDate === todayStr),
    [sessions, todayStr]
  );

  const currentSubjectMeta = subjectById.get(activeSession?.subjectId ?? selectedSubjectId);

  const displayTime = useMemo(() => {
    if (!activeSession) {
      return mode === 'block' ? formatTimer(presetMin * 60) : '00:00';
    }
    if (activeSession.mode === 'block' && activeSession.targetSec) {
      return formatTimer(getBlockRemainingSeconds(activeSession, nowMs));
    }
    return formatTimer(activeElapsedSec);
  }, [activeSession, mode, presetMin, nowMs, activeElapsedSec]);

  const ringProgress = useMemo(() => {
    if (!activeSession) return 0;
    return getTimerRingProgress(activeSession, nowMs);
  }, [activeSession, nowMs]);

  const handleStart = async () => {
    if (!selectedSubjectId) return;
    await startActiveSession({
      subjectId: selectedSubjectId,
      mode,
      targetSec: mode === 'block' ? presetMin * 60 : null,
    });
  };

  const handleFinishClick = () => {
    if (!activeSession) return;
    if (activeElapsedSec < 60) {
      setConfirmShortOpen(true);
      return;
    }
    setFinishNote('');
    setFinishOpen(true);
  };

  const handleSaveFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFinishSaving(true);
    try {
      const trimmed = finishNote.trim();
      await finishActiveSession({
        note: trimmed,
        createRevisionTopic: Boolean(trimmed),
        topicTitle: trimmed,
      });
      setFinishOpen(false);
      setFinishNote('');
    } finally {
      setFinishSaving(false);
    }
  };

  const handleLogAndStartAnother = async (logOnly: boolean) => {
    if (!activeSession) return;
    const prevSubj = activeSession.subjectId;
    const prevTarget = activeSession.targetSec ?? 25 * 60;
    await finishActiveSession();
    if (!logOnly) {
      await startActiveSession({
        subjectId: prevSubj,
        mode: 'block',
        targetSec: prevTarget,
      });
    }
  };

  const openManualAdd = () => {
    setEditingSession(null);
    setMSubjectId(selectedSubjectId || activeSubjects[0]?.id || '');
    setMDate(todayStr);
    setMStart('09:00');
    setMDurationMin('25');
    setMNote('');
    setMError('');
    setManualOpen(true);
  };

  const openEditSession = (sess: StudySession) => {
    setEditingSession(sess);
    setMSubjectId(sess.subjectId);
    setMDate(sess.localDate);
    setMStart(formatTimeOfDay(sess.startedAt));
    setMDurationMin(String(Math.max(1, Math.round(sess.durationSec / 60))));
    setMNote(sess.note ?? '');
    setMError('');
    setManualOpen(true);
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setMError('');
    if (!mSubjectId) {
      setMError('Select a subject.');
      return;
    }
    const mins = Number(mDurationMin);
    if (Number.isNaN(mins) || mins < 1 || mins > 1440) {
      setMError('Enter a duration between 1 and 1440 minutes.');
      return;
    }
    const startDt = combineLocalDateAndTime(mDate, mStart);
    if (Number.isNaN(startDt.getTime())) {
      setMError('Enter a valid date and start time.');
      return;
    }
    const endDt = new Date(startDt.getTime() + mins * 60 * 1000);
    setMSaving(true);
    try {
      if (editingSession) {
        await updateSession(editingSession.id, {
          subjectId: mSubjectId,
          localDate: mDate,
          startedAt: startDt.toISOString(),
          endedAt: endDt.toISOString(),
          durationSec: Math.round(mins * 60),
          note: mNote.trim() || undefined,
        });
      } else {
        await addSession({
          subjectId: mSubjectId,
          localDate: mDate,
          startedAt: startDt.toISOString(),
          endedAt: endDt.toISOString(),
          durationSec: Math.round(mins * 60),
          mode: 'manual',
          note: mNote.trim() || undefined,
        });
      }
      setManualOpen(false);
    } catch {
      setMError('Could not save session.');
    } finally {
      setMSaving(false);
    }
  };

  const ringCircumference = 2 * Math.PI * 108;
  const ringOffset = ringCircumference * (1 - ringProgress);
  const dotAngle = ringProgress * Math.PI * 2;
  const dotX = 124 + 108 * Math.cos(dotAngle);
  const dotY = 124 + 108 * Math.sin(dotAngle);

  const timerStatusLabel = activeBlockCompleted
    ? 'Complete'
    : activeSession
      ? activeSession.pausedAt
        ? 'Paused'
        : 'Running'
      : 'Ready';

  const blockLabelMin = Math.round((activeSession?.targetSec ?? presetMin * 60) / 60);

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Top Subject Strip */}
      <Card as="section" variant="elevated" className="p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
        <div className="flex items-start justify-between gap-gutter-md flex-wrap">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
              Active session
            </span>
            <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface">
              Focus
            </h1>
          </div>
          <span className="rounded-full bg-surface-container-low border border-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-sm text-on-surface-variant tabular-nums">
            Today: {formatHm(todaySeconds)}
          </span>
        </div>

        {activeSubjects.length === 0 ? (
          <div className="rounded bg-surface-container-low p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
            <p className="font-body text-body-md text-on-surface-variant">
              Add a subject before starting a focus block.
            </p>
            <Link to="/subjects?add=1">
              <Button size="sm" icon="add">
                Add subject
              </Button>
            </Link>
          </div>
        ) : (
          <div className="flex flex-wrap gap-gutter-xs" role="group" aria-label="Select subject">
            {activeSubjects.map((subj, idx) => (
              <Chip
                key={subj.id}
                slot={getSlotForPosition(idx)}
                active={(activeSession?.subjectId ?? selectedSubjectId) === subj.id}
                disabled={Boolean(activeSession)}
                onClick={() => handleSelectSubject(subj.id)}
              >
                <span className="font-mono text-mono-sm tabular-nums opacity-75">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span>{subj.name}</span>
              </Chip>
            ))}
          </div>
        )}
      </Card>

      {/* Main 12-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left (7 cols): Timer + Today's Sessions */}
        <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
          <Card variant="elevated" className="p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
            {/* Subject Header + Mode Toggle Pills */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="min-w-0">
                <div className="flex items-center gap-gutter-xs">
                  {currentSubjectMeta ? (
                    <span
                      className={`w-2 h-2 rounded-full ${SLOT_BG_CLASS[currentSubjectMeta.slot]}`}
                      aria-hidden="true"
                    />
                  ) : null}
                  <h2 className="font-title text-title-lg text-on-surface truncate">
                    {currentSubjectMeta?.name ?? 'No subject selected'}
                  </h2>
                </div>
                {currentSubjectMeta ? (
                  <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    {formatHm(subjectWeekSec.get(activeSession?.subjectId ?? selectedSubjectId) ?? 0)} logged this week
                  </p>
                ) : null}
              </div>

              <div
                className="inline-flex items-center rounded-full bg-surface-container-low border border-outline-variant p-0.5"
                role="group"
                aria-label="Timer mode"
              >
                <button
                  type="button"
                  disabled={Boolean(activeSession)}
                  onClick={() => setMode('block')}
                  className={`rounded-full px-gutter-md py-1.5 min-h-[34px] font-label text-label-md transition-colors duration-state-change disabled:opacity-60 ${
                    mode === 'block' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                  }`}
                >
                  Focus block
                </button>
                <button
                  type="button"
                  disabled={Boolean(activeSession)}
                  onClick={() => setMode('stopwatch')}
                  className={`rounded-full px-gutter-md py-1.5 min-h-[34px] font-label text-label-md transition-colors duration-state-change disabled:opacity-60 ${
                    mode === 'stopwatch' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                  }`}
                >
                  Stopwatch
                </button>
              </div>
            </div>

            {/* Focus Block Presets */}
            {mode === 'block' && !activeSession ? (
              <div className="flex flex-wrap items-center gap-gutter-xs" aria-label="Block length presets">
                {[25, 50].map((m) => (
                  <Chip key={m} active={presetMin === m} onClick={() => setPresetMin(m)}>
                    {m}m
                  </Chip>
                ))}
                <Chip
                  active={presetMin !== 25 && presetMin !== 50}
                  onClick={() => {
                    setCustomMinInput(String(presetMin));
                    setCustomOpen(true);
                  }}
                >
                  {presetMin !== 25 && presetMin !== 50 ? `${presetMin}m` : 'Custom'}
                </Chip>
              </div>
            ) : null}

            {/* Timer Stage */}
            <div className="rounded-md bg-surface-container-low border border-outline-variant py-gutter-xl px-gutter-md flex flex-col items-center justify-center gap-gutter-md">
              <div className="relative w-[224px] h-[224px] md:w-[248px] md:h-[248px] flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 248 248" aria-hidden="true">
                  <circle
                    cx="124"
                    cy="124"
                    r="108"
                    fill="none"
                    className="stroke-outline-variant"
                    strokeWidth="4"
                  />
                  {ringProgress > 0 ? (
                    <circle
                      cx="124"
                      cy="124"
                      r="108"
                      fill="none"
                      className="stroke-primary transition-all duration-state-change"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                    />
                  ) : null}
                  {ringProgress > 0 ? (
                    <circle cx={dotX} cy={dotY} r="4.5" className="fill-secondary" />
                  ) : null}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center">
                  <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                    {mode === 'block' ? 'Focus block' : 'Stopwatch'}
                  </span>
                  <span className="font-mono text-mono-timer-mobile md:text-mono-timer text-on-surface tabular-nums">
                    {displayTime}
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    {timerStatusLabel}
                  </span>
                </div>
              </div>

              {activeBlockCompleted ? (
                <div className="rounded bg-surface-container-lowest border border-outline-variant p-gutter-md w-full max-w-[360px] flex flex-col items-center text-center gap-gutter-sm">
                  <p className="font-title text-title-md text-on-surface">Focus block complete</p>
                  <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
                    <Button size="sm" onClick={() => handleLogAndStartAnother(true)}>
                      Log {blockLabelMin}m
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleLogAndStartAnother(false)}
                    >
                      Start another
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Timer Controls */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                {!activeSession ? (
                  <Button
                    icon="play_arrow"
                    disabled={!selectedSubjectId || activeSubjects.length === 0}
                    onClick={handleStart}
                  >
                    Start focus
                  </Button>
                ) : activeBlockCompleted ? (
                  <Button icon="check" onClick={handleFinishClick}>
                    Finish & add note
                  </Button>
                ) : activeSession.pausedAt ? (
                  <>
                    <Button icon="play_arrow" onClick={resumeActiveSession}>
                      Resume
                    </Button>
                    <Button variant="secondary" icon="stop" onClick={handleFinishClick}>
                      Finish
                    </Button>
                  </>
                ) : (
                  <>
                    <Button icon="pause" onClick={pauseActiveSession}>
                      Pause
                    </Button>
                    <Button variant="secondary" icon="stop" onClick={handleFinishClick}>
                      Finish
                    </Button>
                  </>
                )}
              </div>

              {activeSession ? (
                <Button variant="ghost" size="sm" onClick={discardActiveSession}>
                  Discard
                </Button>
              ) : null}
            </div>
          </Card>

          {/* Today's Logged Sessions */}
          <Card variant="elevated" className="p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
              <div className="flex items-center gap-gutter-xs">
                <Icon name="history" size={18} className="text-on-surface-variant" />
                <h2 className="font-title text-title-md text-on-surface">Today's sessions</h2>
              </div>
              <Button variant="secondary" size="sm" icon="add" onClick={openManualAdd}>
                Add time manually
              </Button>
            </div>

            {todaySessions.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant py-gutter-sm">
                Ready for a 25m block. Logged sessions will appear here.
              </p>
            ) : (
              <div className="flex flex-col gap-gutter-xs">
                {todaySessions.map((sess) => {
                  const meta = subjectById.get(sess.subjectId);
                  return (
                    <div
                      key={sess.id}
                      className="rounded bg-surface-container-low border border-outline-variant px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${SLOT_BG_CLASS[meta?.slot ?? 1]}`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="font-body text-body-md text-on-surface truncate">
                            {meta?.name ?? 'Subject'}
                            {sess.note ? ` — ${sess.note}` : ''}
                          </p>
                          <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {formatTimeOfDay(sess.startedAt)}–{formatTimeOfDay(sess.endedAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-gutter-xs shrink-0">
                        <span className="rounded-full bg-surface-container-lowest border border-outline-variant px-gutter-sm py-0.5 font-mono text-mono-sm text-on-surface tabular-nums">
                          {formatHm(sess.durationSec)}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditSession(sess)}
                          aria-label="Edit session"
                          className="tap-target w-7 h-7 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container flex items-center justify-center"
                        >
                          <Icon name="edit" size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSession(sess.id)}
                          aria-label="Delete session"
                          className="tap-target w-7 h-7 rounded-full text-on-surface-variant hover:text-error hover:bg-surface-container flex items-center justify-center"
                        >
                          <Icon name="delete" size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Right (5 cols): Weekly Goal Card + Revision Queue */}
        <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
          <div className="min-h-[220px]">
            <WeekCard
              weekTotalSec={weekTotalSec}
              weeklyGoalSec={profile.weeklyGoalSec}
              dueCount={dueCount}
              splitSegments={splitSegments}
              showViewGoalsLink
            />
          </div>

          <Card variant="elevated" className="p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-title text-title-lg text-on-surface">Revision queue</h2>
                <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                  {dueCount === 0
                    ? 'Nothing due today'
                    : `${dueCount} ${dueCount === 1 ? 'revision' : 'revisions'} due today`}
                </p>
              </div>
              <DueChip count={dueCount} />
            </div>

            {dueTopics.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant py-gutter-sm">
                All caught up for today.
              </p>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                {dueTopics.slice(0, 5).map((topic) => {
                  const meta = subjectById.get(topic.subjectId);
                  const overdue = getDaysOverdue(topic, todayStr);
                  return (
                    <div
                      key={topic.id}
                      className="rounded bg-surface-container-low border border-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-title text-title-md text-on-surface truncate">
                          {topic.title}
                        </p>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {meta?.name ?? 'Subject'} · {getStepLabel(topic.stepIndex)}
                          {overdue > 0 ? (
                            <span className="text-secondary whitespace-nowrap"> · {overdue}d late</span>
                          ) : null}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon="check"
                        onClick={() => markTopicRevised(topic.id)}
                      >
                        Mark revised
                      </Button>
                    </div>
                  );
                })}
                {dueTopics.length > 5 ? (
                  <Link
                    to="/revision"
                    className="font-label text-label-md text-on-surface-variant hover:text-on-surface text-center pt-1"
                  >
                    View all {dueTopics.length} due →
                  </Link>
                ) : null}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Custom Duration Modal */}
      <Modal open={customOpen} onClose={() => setCustomOpen(false)} title="Custom focus block">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const v = Math.max(1, Math.min(240, Math.round(Number(customMinInput) || 25)));
            setPresetMin(v);
            setCustomOpen(false);
          }}
          className="flex flex-col gap-gutter-md"
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="custom-min" className="font-label text-label-md text-on-surface">
              Minutes (1–240)
            </label>
            <input
              id="custom-min"
              type="number"
              min="1"
              max="240"
              value={customMinInput}
              onChange={(e) => setCustomMinInput(e.target.value)}
              className="w-full rounded bg-surface border border-outline-variant text-on-surface font-mono text-mono-md px-3 py-2.5 tabular-nums focus:border-primary focus:ring-0"
            />
          </div>
          <div className="flex justify-end gap-gutter-sm">
            <Button type="button" variant="secondary" size="sm" onClick={() => setCustomOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Set length
            </Button>
          </div>
        </form>
      </Modal>

      {/* Under-1-Minute Confirm Modal */}
      <Modal
        open={confirmShortOpen}
        onClose={() => setConfirmShortOpen(false)}
        title="Session under 1 minute"
      >
        <div className="flex flex-col gap-gutter-md">
          <p className="font-body text-body-md text-on-surface-variant">
            This session is under a minute long. Do you want to keep it or discard it?
          </p>
          <div className="flex justify-end gap-gutter-sm">
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                setConfirmShortOpen(false);
                await discardActiveSession();
              }}
            >
              Discard
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setConfirmShortOpen(false);
                setFinishNote('');
                setFinishOpen(true);
              }}
            >
              Keep session
            </Button>
          </div>
        </div>
      </Modal>

      {/* Finish Session Modal */}
      <Modal
        open={finishOpen}
        onClose={() => setFinishOpen(false)}
        title="Log session"
        subtitle={`Saving ${formatHm(activeElapsedSec)} to ${currentSubjectMeta?.name ?? 'subject'}.`}
      >
        <form onSubmit={handleSaveFinish} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="finish-note" className="font-label text-label-md text-on-surface">
              What did you cover? (optional)
            </label>
            <input
              id="finish-note"
              type="text"
              value={finishNote}
              onChange={(e) => setFinishNote(e.target.value)}
              placeholder="If filled, schedules a revision topic for Day 1, 3, 7, 21"
              maxLength={140}
              className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3 py-2.5 focus:border-primary focus:ring-0"
            />
          </div>
          <div className="flex justify-end gap-gutter-sm">
            <Button type="button" variant="secondary" size="sm" onClick={() => setFinishOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={finishSaving}>
              Save session
            </Button>
          </div>
        </form>
      </Modal>

      {/* Manual / Edit Session Modal */}
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title={editingSession ? 'Edit session' : 'Add time manually'}
      >
        <form onSubmit={handleSaveManual} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="manual-subject" className="font-label text-label-md text-on-surface">
              Subject
            </label>
            <select
              id="manual-subject"
              value={mSubjectId}
              onChange={(e) => setMSubjectId(e.target.value)}
              className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3 py-2.5 focus:border-primary focus:ring-0"
            >
              {activeSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="manual-date" className="font-label text-label-md text-on-surface">
                Date
              </label>
              <input
                id="manual-date"
                type="date"
                value={mDate}
                onChange={(e) => setMDate(e.target.value)}
                required
                className="w-full rounded bg-surface border border-outline-variant text-on-surface font-mono text-mono-sm px-3 py-2.5 focus:border-primary focus:ring-0"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="manual-start" className="font-label text-label-md text-on-surface">
                Start time
              </label>
              <input
                id="manual-start"
                type="time"
                value={mStart}
                onChange={(e) => setMStart(e.target.value)}
                required
                className="w-full rounded bg-surface border border-outline-variant text-on-surface font-mono text-mono-sm px-3 py-2.5 focus:border-primary focus:ring-0"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="manual-duration" className="font-label text-label-md text-on-surface">
              Duration (minutes)
            </label>
            <input
              id="manual-duration"
              type="number"
              min="1"
              max="1440"
              value={mDurationMin}
              onChange={(e) => setMDurationMin(e.target.value)}
              required
              className="w-full rounded bg-surface border border-outline-variant text-on-surface font-mono text-mono-md px-3 py-2.5 tabular-nums focus:border-primary focus:ring-0"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="manual-note" className="font-label text-label-md text-on-surface">
              Note (optional)
            </label>
            <input
              id="manual-note"
              type="text"
              value={mNote}
              onChange={(e) => setMNote(e.target.value)}
              maxLength={140}
              className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3 py-2.5 focus:border-primary focus:ring-0"
            />
          </div>

          {mError ? (
            <p role="alert" className="font-body text-body-sm text-error">
              {mError}
            </p>
          ) : null}

          <div className="flex justify-end gap-gutter-sm pt-gutter-xs">
            <Button type="button" variant="secondary" size="sm" onClick={() => setManualOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={mSaving}>
              {editingSession ? 'Save changes' : 'Add session'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
