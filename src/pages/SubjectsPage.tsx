import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../contexts/DataContext';
import { Card } from '../components/ui/Card';
import { Button, Icon } from '../components/ui/Button';
import { SubjectBadge } from '../components/ui/Chip';
import { Modal } from '../components/ui/Modal';
import { formatHm, formatTimeOfDay } from '../lib/format';
import { formatShortDate } from '../lib/dates';
import { getStepLabel, getTopicStatus } from '../lib/revision';
import {
  computeGoalPercentage,
  computeSubjectWeekSeconds,
  defaultSubjectTargetSec,
  getSlotForPosition,
} from '../lib/stats';
import { SLOT_BG_CLASS } from '../lib/slots';
import type { Subject } from '../types';

export function SubjectsPage() {
  const {
    profile,
    activeSubjects,
    archivedSubjects,
    sessions,
    revisionTopics,
    todayStr,
    activeSession,
    activeElapsedSec,
    addSubject,
    updateSubject,
    reorderSubjects,
    deleteSubjectCascade,
  } = useData();
  const [searchParams, setSearchParams] = useSearchParams();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [targetHoursInput, setTargetHoursInput] = useState('6');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [detailSubject, setDetailSubject] = useState<Subject | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Subject | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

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

  const openAddModal = () => {
    setEditing(null);
    setNameInput('');
    const suggested = defaultSubjectTargetSec(profile.weeklyGoalSec, activeSubjects.length + 1);
    setTargetHoursInput(String(suggested / 3600));
    setFormError('');
    setFormOpen(true);
  };

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      openAddModal();
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openEditModal = (subj: Subject) => {
    setEditing(subj);
    setNameInput(subj.name);
    setTargetHoursInput(String(Math.round((subj.weeklyTargetSec / 3600) * 10) / 10));
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setFormError('Enter a subject name.');
      return;
    }
    const hrs = Number(targetHoursInput);
    if (Number.isNaN(hrs) || hrs < 0.5 || hrs > 100) {
      setFormError('Enter a weekly target between 0.5 and 100 hours.');
      return;
    }
    setSaving(true);
    try {
      const targetSec = Math.round(hrs * 3600);
      if (editing) {
        await updateSubject(editing.id, { name: trimmed, weeklyTargetSec: targetSec });
      } else {
        await addSubject(trimmed, targetSec);
      }
      setFormOpen(false);
    } catch {
      setFormError('Could not save subject. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const next = [...activeSubjects];
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= next.length) return;
    [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
    await reorderSubjects(next.map((s) => s.id));
  };

  const handleArchiveToggle = async (subj: Subject) => {
    await updateSubject(subj.id, { archived: !subj.archived });
    if (detailSubject?.id === subj.id) setDetailSubject(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSubjectCascade(deleteTarget.id);
      if (detailSubject?.id === deleteTarget.id) setDetailSubject(null);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const totalWeekSec = useMemo(
    () => activeSubjects.reduce((acc, s) => acc + (subjectWeekSec.get(s.id) ?? 0), 0),
    [activeSubjects, subjectWeekSec]
  );

  const deleteCounts = useMemo(() => {
    if (!deleteTarget) return { sessions: 0, topics: 0 };
    return {
      sessions: sessions.filter((s) => s.subjectId === deleteTarget.id).length,
      topics: revisionTopics.filter((t) => t.subjectId === deleteTarget.id).length,
    };
  }, [deleteTarget, sessions, revisionTopics]);

  const detailStats = useMemo(() => {
    if (!detailSubject) return null;
    const subjSessions = sessions.filter((s) => s.subjectId === detailSubject.id);
    const totalSec = subjSessions.reduce((a, s) => a + s.durationSec, 0);
    const weekSec = subjectWeekSec.get(detailSubject.id) ?? 0;
    const topics = revisionTopics.filter((t) => t.subjectId === detailSubject.id);
    return { totalSec, weekSec, recentSessions: subjSessions.slice(0, 6), topics };
  }, [detailSubject, sessions, subjectWeekSec, revisionTopics]);

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header Card */}
      <Card as="section" variant="elevated" className="p-gutter-lg md:p-gutter-xl flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant tabular-nums">
            {activeSubjects.length} active · {formatHm(totalWeekSec)}
          </span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface">
            Subjects
          </h1>
        </div>
        <Button icon="add" onClick={openAddModal}>
          Add subject
        </Button>
      </Card>

      {/* Active Subjects */}
      {activeSubjects.length === 0 ? (
        <Card variant="low" className="p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
          <p className="font-body text-body-md text-on-surface-variant">
            No active subjects yet. Add one to begin logging focused blocks.
          </p>
          <Button icon="add" onClick={openAddModal}>
            Add your first subject
          </Button>
        </Card>
      ) : (
        <section aria-label="Active subjects" className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {activeSubjects.map((subject, idx) => {
            const slot = getSlotForPosition(idx);
            const weekSec = subjectWeekSec.get(subject.id) ?? 0;
            const pct = computeGoalPercentage(weekSec, subject.weeklyTargetSec);
            const subjSessionsCount = sessions.filter((s) => s.subjectId === subject.id).length;
            const dueCount = revisionTopics.filter(
              (t) => t.subjectId === subject.id && getTopicStatus(t, todayStr) === 'due'
            ).length;

            return (
              <Card
                key={subject.id}
                variant="elevated"
                className="p-gutter-lg flex flex-col justify-between gap-gutter-md"
              >
                <div className="flex items-center justify-between gap-gutter-sm">
                  <SubjectBadge position={idx + 1} slot={slot} />
                  <div className="flex items-center gap-gutter-xs">
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums mr-1">
                      {subjSessionsCount} {subjSessionsCount === 1 ? 'session' : 'sessions'}
                      {dueCount > 0 ? ` · ${dueCount} due` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0}
                      aria-label={`Move ${subject.name} up`}
                      className="tap-target w-7 h-7 rounded-full bg-surface-container-low border border-outline-variant text-on-surface-variant hover:border-primary disabled:opacity-30 flex items-center justify-center transition-colors duration-state-change"
                    >
                      <Icon name="arrow_upward" size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === activeSubjects.length - 1}
                      aria-label={`Move ${subject.name} down`}
                      className="tap-target w-7 h-7 rounded-full bg-surface-container-low border border-outline-variant text-on-surface-variant hover:border-primary disabled:opacity-30 flex items-center justify-center transition-colors duration-state-change"
                    >
                      <Icon name="arrow_downward" size={14} />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-gutter-md">
                  <button
                    type="button"
                    onClick={() => setDetailSubject(subject)}
                    className="text-left min-w-0 flex-1 group"
                  >
                    <h2 className="font-headline text-headline-md text-on-surface truncate group-hover:underline underline-offset-4">
                      {subject.name}
                    </h2>
                  </button>
                  <span className="font-mono text-mono-md text-on-surface tabular-nums shrink-0">
                    {formatHm(weekSec)}
                  </span>
                </div>

                <div className="w-full h-1 rounded-full bg-surface-container-low overflow-hidden">
                  <div
                    className={`h-full rounded-full ${SLOT_BG_CLASS[slot]}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {pct}% of {formatHm(subject.weeklyTargetSec)}
                  </span>
                  <div className="flex items-center gap-gutter-xs">
                    <button
                      type="button"
                      onClick={() => openEditModal(subject)}
                      aria-label={`Edit ${subject.name}`}
                      className="tap-target w-8 h-8 rounded-full bg-surface-container-low border border-outline-variant text-on-surface-variant hover:border-primary hover:text-on-surface flex items-center justify-center transition-colors duration-state-change"
                    >
                      <Icon name="edit" size={15} />
                    </button>
                    <Link
                      to={`/focus?subject=${encodeURIComponent(subject.id)}`}
                      className="inline-flex items-center gap-1 rounded-full bg-surface-container-low border border-outline-variant px-gutter-md py-1.5 min-h-[34px] font-label text-label-md text-on-surface hover:border-primary transition-colors duration-state-change"
                    >
                      <span>Focus</span>
                      <Icon name="arrow_forward" size={14} />
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </section>
      )}

      {/* Archived Subjects */}
      {archivedSubjects.length > 0 ? (
        <section aria-label="Archived subjects" className="flex flex-col gap-gutter-sm">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="self-start inline-flex items-center gap-gutter-xs font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant hover:text-on-surface min-h-[36px]"
          >
            <Icon name={showArchived ? 'expand_less' : 'expand_more'} size={16} />
            <span>Archived ({archivedSubjects.length})</span>
          </button>

          {showArchived ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
              {archivedSubjects.map((subj) => (
                <Card
                  key={subj.id}
                  variant="low"
                  className="p-gutter-md flex items-center justify-between gap-gutter-md"
                >
                  <button
                    type="button"
                    onClick={() => setDetailSubject(subj)}
                    className="font-headline text-title-lg text-on-surface-variant truncate text-left hover:underline"
                  >
                    {subj.name}
                  </button>
                  <div className="flex items-center gap-gutter-xs shrink-0">
                    <Button variant="secondary" size="sm" onClick={() => handleArchiveToggle(subj)}>
                      Restore
                    </Button>
                    <Button
                      variant="icon"
                      size="sm"
                      icon="delete"
                      aria-label={`Delete ${subj.name}`}
                      onClick={() => setDeleteTarget(subj)}
                    />
                  </div>
                </Card>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit subject' : 'Add subject'}
      >
        <form onSubmit={handleSave} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="subject-name" className="font-label text-label-md text-on-surface">
              Name
            </label>
            <input
              id="subject-name"
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Organic Chemistry"
              maxLength={80}
              required
              className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3 py-2.5 focus:border-primary focus:ring-0"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="subject-target" className="font-label text-label-md text-on-surface">
              Weekly target (hours)
            </label>
            <input
              id="subject-target"
              type="number"
              min="0.5"
              max="100"
              step="0.5"
              value={targetHoursInput}
              onChange={(e) => setTargetHoursInput(e.target.value)}
              className="w-full rounded bg-surface border border-outline-variant text-on-surface font-mono text-mono-md px-3 py-2.5 tabular-nums focus:border-primary focus:ring-0"
            />
          </div>

          {formError ? (
            <p role="alert" className="font-body text-body-sm text-error">
              {formError}
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-gutter-sm pt-gutter-sm">
            {editing ? (
              <div className="flex items-center gap-gutter-xs">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFormOpen(false);
                    handleArchiveToggle(editing);
                  }}
                >
                  {editing.archived ? 'Restore' : 'Archive'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-error"
                  onClick={() => {
                    setFormOpen(false);
                    setDeleteTarget(editing);
                  }}
                >
                  Delete
                </Button>
              </div>
            ) : (
              <div />
            )}
            <div className="flex items-center gap-gutter-sm">
              <Button type="button" variant="secondary" size="sm" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={saving}>
                {editing ? 'Save' : 'Add subject'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Subject Detail Drawer */}
      <Modal
        open={Boolean(detailSubject)}
        onClose={() => setDetailSubject(null)}
        title={detailSubject?.name ?? ''}
        subtitle={
          detailSubject
            ? `Weekly target: ${formatHm(detailSubject.weeklyTargetSec)}`
            : undefined
        }
      >
        {detailSubject && detailStats ? (
          <div className="flex flex-col gap-gutter-lg">
            <div className="grid grid-cols-2 gap-gutter-sm">
              <Card variant="low" className="p-gutter-md flex flex-col gap-1">
                <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                  This week
                </span>
                <span className="font-headline text-headline-md tabular-nums">
                  {formatHm(detailStats.weekSec)}
                </span>
              </Card>
              <Card variant="low" className="p-gutter-md flex flex-col gap-1">
                <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                  All time
                </span>
                <span className="font-headline text-headline-md tabular-nums">
                  {formatHm(detailStats.totalSec)}
                </span>
              </Card>
            </div>

            <section className="flex flex-col gap-gutter-sm">
              <h3 className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                Recent sessions
              </h3>
              {detailStats.recentSessions.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  No sessions logged yet.
                </p>
              ) : (
                <div className="flex flex-col gap-gutter-xs">
                  {detailStats.recentSessions.map((s) => (
                    <div
                      key={s.id}
                      className="rounded bg-surface-container-low px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                          {formatShortDate(s.localDate)} · {formatTimeOfDay(s.startedAt)}–{formatTimeOfDay(s.endedAt)}
                        </p>
                        {s.note ? (
                          <p className="font-body text-body-sm text-on-surface truncate">
                            {s.note}
                          </p>
                        ) : null}
                      </div>
                      <span className="font-mono text-mono-sm text-on-surface tabular-nums shrink-0">
                        {formatHm(s.durationSec)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="flex flex-col gap-gutter-sm">
              <h3 className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
                Revision topics
              </h3>
              {detailStats.topics.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  No revision topics yet.
                </p>
              ) : (
                <div className="flex flex-col gap-gutter-xs">
                  {detailStats.topics.map((t) => (
                    <div
                      key={t.id}
                      className="rounded bg-surface-container-low px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
                    >
                      <span className="font-body text-body-sm text-on-surface truncate">
                        {t.title}
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface-variant shrink-0">
                        {getStepLabel(t.stepIndex)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
              <div className="flex items-center gap-gutter-xs">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const target = detailSubject;
                    setDetailSubject(null);
                    openEditModal(target);
                  }}
                >
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleArchiveToggle(detailSubject)}
                >
                  {detailSubject.archived ? 'Restore' : 'Archive'}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-error"
                  onClick={() => {
                    const target = detailSubject;
                    setDetailSubject(null);
                    setDeleteTarget(target);
                  }}
                >
                  Delete
                </Button>
              </div>
              {!detailSubject.archived ? (
                <Link to={`/focus?subject=${encodeURIComponent(detailSubject.id)}`}>
                  <Button size="sm" icon="timer">
                    Start focus
                  </Button>
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.name ?? 'subject'}?`}
      >
        {deleteTarget ? (
          <div className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-md text-on-surface-variant">
              This will permanently remove{' '}
              <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                {deleteCounts.sessions}
              </span>{' '}
              {deleteCounts.sessions === 1 ? 'session' : 'sessions'} and{' '}
              <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                {deleteCounts.topics}
              </span>{' '}
              revision {deleteCounts.topics === 1 ? 'topic' : 'topics'}. Consider archiving instead to
              keep your history intact.
            </p>
            <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-gutter-xs">
              {!deleteTarget.archived ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const target = deleteTarget;
                    setDeleteTarget(null);
                    handleArchiveToggle(target);
                  }}
                >
                  Archive instead
                </Button>
              ) : null}
              <Button variant="danger" size="sm" loading={deleting} onClick={handleConfirmDelete}>
                Delete permanently
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
