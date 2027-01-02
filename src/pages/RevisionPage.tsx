import { useMemo, useState } from 'react';
import { useData } from '../contexts/DataContext';
import { Card } from '../components/ui/Card';
import { Button, Icon } from '../components/ui/Button';
import { Chip, DueChip } from '../components/ui/Chip';
import { Tabs } from '../components/ui/Tabs';
import { Modal } from '../components/ui/Modal';
import { formatShortDate } from '../lib/dates';
import {
  countDueTopics,
  createRevisionTopicFields,
  getDaysOverdue,
  getStepLabel,
  getTopicStatus,
} from '../lib/revision';
import { getSlotForPosition } from '../lib/stats';
import { SLOT_BG_CLASS } from '../lib/slots';
import type { RevisionTopic } from '../types';

type RevisionTab = 'due' | 'upcoming' | 'done';

export function RevisionPage() {
  const {
    activeSubjects,
    subjects,
    revisionTopics,
    todayStr,
    addRevisionTopic,
    updateRevisionTopic,
    markTopicRevised,
    deleteRevisionTopic,
  } = useData();

  const [tab, setTab] = useState<RevisionTab>('due');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RevisionTopic | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [subjectInput, setSubjectInput] = useState('');
  const [studiedOnInput, setStudiedOnInput] = useState(todayStr);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const subjectById = useMemo(() => {
    const map = new Map<string, { name: string; slot: 1 | 2 | 3 | 4 }>();
    activeSubjects.forEach((s, idx) => map.set(s.id, { name: s.name, slot: getSlotForPosition(idx) }));
    subjects.forEach((s) => {
      if (!map.has(s.id)) map.set(s.id, { name: s.name, slot: 1 });
    });
    return map;
  }, [activeSubjects, subjects]);

  const counts = useMemo(() => {
    let due = 0;
    let upcoming = 0;
    let done = 0;
    for (const t of revisionTopics) {
      if (subjectFilter !== 'all' && t.subjectId !== subjectFilter) continue;
      const st = getTopicStatus(t, todayStr);
      if (st === 'due') due += 1;
      else if (st === 'upcoming') upcoming += 1;
      else done += 1;
    }
    return { due, upcoming, done };
  }, [revisionTopics, subjectFilter, todayStr]);

  const totalDue = useMemo(
    () => countDueTopics(revisionTopics, todayStr),
    [revisionTopics, todayStr]
  );

  const filtered = useMemo(() => {
    return revisionTopics.filter((t) => {
      if (subjectFilter !== 'all' && t.subjectId !== subjectFilter) return false;
      return getTopicStatus(t, todayStr) === tab;
    });
  }, [revisionTopics, subjectFilter, tab, todayStr]);

  const openAdd = () => {
    setEditing(null);
    setTitleInput('');
    setSubjectInput(subjectFilter !== 'all' ? subjectFilter : activeSubjects[0]?.id || '');
    setStudiedOnInput(todayStr);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (t: RevisionTopic) => {
    setEditing(t);
    setTitleInput(t.title);
    setSubjectInput(t.subjectId);
    setStudiedOnInput(t.studiedOn);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!titleInput.trim()) {
      setFormError('Enter a topic title.');
      return;
    }
    if (!subjectInput) {
      setFormError('Select a subject.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const patch: Parameters<typeof updateRevisionTopic>[1] = {
          title: titleInput.trim(),
          subjectId: subjectInput,
          studiedOn: studiedOnInput,
        };
        if (editing.studiedOn !== studiedOnInput && editing.history.length === 0) {
          const reset = createRevisionTopicFields(studiedOnInput);
          patch.nextDueOn = reset.nextDueOn;
        }
        await updateRevisionTopic(editing.id, patch);
      } else {
        await addRevisionTopic({
          title: titleInput.trim(),
          subjectId: subjectInput,
          studiedOn: studiedOnInput,
        });
      }
      setModalOpen(false);
    } catch {
      setFormError('Could not save topic.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header Card */}
      <Card as="section" variant="elevated" className="p-gutter-lg md:p-gutter-xl flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
            Spaced queue · Day 1, 3, 7, 21
          </span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface">
            Revision
          </h1>
        </div>
        <div className="flex items-center gap-gutter-sm flex-wrap">
          <DueChip count={totalDue} />
          <Button icon="add" disabled={activeSubjects.length === 0} onClick={openAdd}>
            Add topic
          </Button>
        </div>
      </Card>

      {/* Filters & Tabs */}
      <div className="flex flex-col gap-gutter-md">
        {activeSubjects.length > 0 ? (
          <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Filter by subject">
            <Chip active={subjectFilter === 'all'} onClick={() => setSubjectFilter('all')}>
              All subjects
            </Chip>
            {activeSubjects.map((s, idx) => (
              <Chip
                key={s.id}
                slot={getSlotForPosition(idx)}
                active={subjectFilter === s.id}
                onClick={() => setSubjectFilter(s.id)}
              >
                {s.name}
              </Chip>
            ))}
          </div>
        ) : null}

        <Tabs<RevisionTab>
          ariaLabel="Revision queue views"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'due', label: 'Due', count: counts.due },
            { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
            { id: 'done', label: 'Done', count: counts.done },
          ]}
        />
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <Card variant="low" className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
          {tab === 'due'
            ? 'All caught up. No revisions due right now.'
            : tab === 'upcoming'
              ? 'No upcoming revisions scheduled.'
              : 'No completed topics yet.'}
        </Card>
      ) : (
        <div className="flex flex-col gap-gutter-sm">
          {filtered.map((topic) => {
            const meta = subjectById.get(topic.subjectId);
            const overdue = tab === 'due' ? getDaysOverdue(topic, todayStr) : 0;
            const stepLabel = getStepLabel(topic.stepIndex);
            return (
              <Card
                key={topic.id}
                variant={tab === 'due' ? 'low' : 'elevated'}
                className="p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
              >
                <div className="flex items-start gap-gutter-md min-w-0">
                  <span
                    className={`rounded-full px-gutter-sm py-1 font-mono text-mono-sm tabular-nums shrink-0 ${
                      tab === 'due'
                        ? 'bg-secondary-container text-on-secondary-container'
                        : 'bg-surface-container-low text-on-surface-variant'
                    }`}
                  >
                    {stepLabel}
                  </span>

                  <div className="min-w-0 flex flex-col gap-1">
                    <h2 className="font-headline text-headline-md text-on-surface truncate">
                      {topic.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-body text-body-sm text-on-surface-variant">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${SLOT_BG_CLASS[meta?.slot ?? 1]}`}
                          aria-hidden="true"
                        />
                        <span>{meta?.name ?? 'Subject'}</span>
                      </span>
                      {overdue > 0 ? (
                        <span className="font-mono text-mono-sm text-secondary tabular-nums">
                          · {overdue} {overdue === 1 ? 'day' : 'days'} late
                        </span>
                      ) : topic.nextDueOn ? (
                        <span className="font-mono text-mono-sm tabular-nums">
                          · {tab === 'due' ? 'Due today' : `Due ${formatShortDate(topic.nextDueOn)}`}
                        </span>
                      ) : (
                        <span>· Completed</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-gutter-xs shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => openEdit(topic)}
                    aria-label={`Edit ${topic.title}`}
                    className="tap-target w-8 h-8 rounded-full bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:border-primary hover:text-on-surface flex items-center justify-center"
                  >
                    <Icon name="edit" size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteRevisionTopic(topic.id)}
                    aria-label={`Delete ${topic.title}`}
                    className="tap-target w-8 h-8 rounded-full bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:border-error hover:text-error flex items-center justify-center"
                  >
                    <Icon name="delete" size={15} />
                  </button>
                  {tab === 'due' ? (
                    <Button size="sm" icon="check" onClick={() => markTopicRevised(topic.id)}>
                      Mark revised
                    </Button>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Topic Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit topic' : 'Add revision topic'}
      >
        <form onSubmit={handleSave} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="topic-title" className="font-label text-label-md text-on-surface">
              Title
            </label>
            <input
              id="topic-title"
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="Eigenvalues & diagonalization"
              maxLength={140}
              required
              className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3 py-2.5 focus:border-primary focus:ring-0"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="topic-subject" className="font-label text-label-md text-on-surface">
              Subject
            </label>
            <select
              id="topic-subject"
              value={subjectInput}
              onChange={(e) => setSubjectInput(e.target.value)}
              className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3 py-2.5 focus:border-primary focus:ring-0"
            >
              {activeSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="topic-date" className="font-label text-label-md text-on-surface">
              Date studied
            </label>
            <input
              id="topic-date"
              type="date"
              value={studiedOnInput}
              onChange={(e) => setStudiedOnInput(e.target.value)}
              required
              className="w-full rounded bg-surface border border-outline-variant text-on-surface font-mono text-mono-sm px-3 py-2.5 focus:border-primary focus:ring-0"
            />
          </div>

          {formError ? (
            <p role="alert" className="font-body text-body-sm text-error">
              {formError}
            </p>
          ) : null}

          <div className="flex justify-end gap-gutter-sm pt-gutter-xs">
            <Button type="button" variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {editing ? 'Save' : 'Add topic'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
