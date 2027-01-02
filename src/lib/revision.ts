import type { RevisionTopic } from '../types';
import { addLocalDays, diffLocalDays } from './dates';

export const REVISION_INTERVALS = [1, 3, 7, 21] as const;
export const REVISION_GAPS = [2, 4, 14] as const; // gap after completing step 0, 1, 2
export const REVISION_DONE_STEP = 4;

export function getStepLabel(stepIndex: number): string {
  if (stepIndex >= REVISION_DONE_STEP) return 'Done';
  const day = REVISION_INTERVALS[Math.max(0, Math.min(3, stepIndex))];
  return `Day ${day}`;
}

export function createRevisionTopicFields(studiedOn: string): {
  stepIndex: number;
  nextDueOn: string;
} {
  return {
    stepIndex: 0,
    nextDueOn: addLocalDays(studiedOn, REVISION_INTERVALS[0]),
  };
}

/**
 * Marks the current step complete on `revisedOn` and schedules the next step
 * relative to `revisedOn` (+2, +4, or +14 days) so late revisions never pile up.
 */
export function advanceRevisionTopic(
  topic: Pick<RevisionTopic, 'stepIndex' | 'nextDueOn' | 'history'>,
  revisedOn: string
): Pick<RevisionTopic, 'stepIndex' | 'nextDueOn' | 'history'> {
  if (topic.stepIndex >= REVISION_DONE_STEP) {
    return {
      stepIndex: REVISION_DONE_STEP,
      nextDueOn: null,
      history: topic.history,
    };
  }

  const nextHistory = [
    ...(topic.history ?? []),
    {
      stepIndex: topic.stepIndex,
      scheduledFor: topic.nextDueOn ?? revisedOn,
      revisedOn,
    },
  ];

  const nextStep = topic.stepIndex + 1;
  if (nextStep >= REVISION_DONE_STEP) {
    return {
      stepIndex: REVISION_DONE_STEP,
      nextDueOn: null,
      history: nextHistory,
    };
  }

  const gap = REVISION_GAPS[topic.stepIndex];
  return {
    stepIndex: nextStep,
    nextDueOn: addLocalDays(revisedOn, gap),
    history: nextHistory,
  };
}

export function getTopicStatus(topic: RevisionTopic, todayStr: string): 'due' | 'upcoming' | 'done' {
  if (topic.stepIndex >= REVISION_DONE_STEP || !topic.nextDueOn) return 'done';
  if (topic.nextDueOn <= todayStr) return 'due';
  return 'upcoming';
}

export function getDaysOverdue(topic: RevisionTopic, todayStr: string): number {
  if (topic.stepIndex >= REVISION_DONE_STEP || !topic.nextDueOn) return 0;
  return Math.max(0, diffLocalDays(topic.nextDueOn, todayStr));
}

export function countDueTopics(topics: RevisionTopic[], todayStr: string): number {
  return topics.filter((t) => getTopicStatus(t, todayStr) === 'due').length;
}
