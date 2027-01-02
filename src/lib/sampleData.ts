import type { RevisionTopic, StudySession, Subject, WrittenGoal } from '../types';
import { addLocalDays, combineLocalDateAndTime, getWeekStartDate, toMonthKey } from './dates';

export interface SampleDataset {
  subjects: Subject[];
  sessions: StudySession[];
  revisionTopics: RevisionTopic[];
  writtenGoals: WrittenGoal[];
}

/**
 * Generates sample data matching the reference screens relative to `todayStr`:
 * - 4 subjects: Organic Chemistry (8h), Linear Algebra (6h), Systems Design (5h), Constitutional Law (5h)
 * - Today totals exactly 1h 15m (4500s)
 * - Each of the previous 5 days >= 25m; day -6 is 20m (< 25m) so streak reads 6d
 * - 6 revision topics, 3 due today (including 1 overdue)
 */
export function buildSampleDataset(todayStr: string): SampleDataset {
  const nowIso = new Date().toISOString();

  const subjects: Subject[] = [
    {
      id: 'sample-org-chem',
      name: 'Organic Chemistry',
      order: 0,
      weeklyTargetSec: 8 * 3600,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'sample-lin-alg',
      name: 'Linear Algebra',
      order: 1,
      weeklyTargetSec: 6 * 3600,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'sample-sys-design',
      name: 'Systems Design',
      order: 2,
      weeklyTargetSec: 5 * 3600,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'sample-const-law',
      name: 'Constitutional Law',
      order: 3,
      weeklyTargetSec: 5 * 3600,
      archived: false,
      createdAt: nowIso,
    },
  ];

  const makeSession = (
    id: string,
    subjectId: string,
    daysAgo: number,
    startTime: string,
    durationMin: number,
    note?: string
  ): StudySession => {
    const localDate = addLocalDays(todayStr, -daysAgo);
    const start = combineLocalDateAndTime(localDate, startTime);
    const end = new Date(start.getTime() + durationMin * 60 * 1000);
    return {
      id,
      subjectId,
      startedAt: start.toISOString(),
      endedAt: end.toISOString(),
      durationSec: durationMin * 60,
      localDate,
      mode: durationMin === 25 || durationMin === 50 ? 'block' : 'stopwatch',
      note,
    };
  };

  // Today: exactly 75m (1h 15m). Previous 5 days: >= 25m each. Day -6: 20m (<25m => streak = 6d).
  const sessions: StudySession[] = [
    // Today (75m = 1h 15m)
    makeSession('s-0-1', 'sample-org-chem', 0, '09:15', 50, 'Carbonyl reactions and mechanisms'),
    makeSession('s-0-2', 'sample-lin-alg', 0, '11:00', 25, 'Spectral theorem notes'),

    // Day -1 (220m = 3h 40m)
    makeSession('s-1-1', 'sample-org-chem', 1, '09:00', 100, 'Stereochemistry practice set'),
    makeSession('s-1-2', 'sample-const-law', 1, '13:30', 70, 'Federalism case briefs'),
    makeSession('s-1-3', 'sample-sys-design', 1, '16:00', 50, 'Raft consensus walkthrough'),

    // Day -2 (180m = 3h)
    makeSession('s-2-1', 'sample-lin-alg', 2, '10:00', 90, 'Eigenvalues and diagonalization'),
    makeSession('s-2-2', 'sample-const-law', 2, '14:00', 90, 'First Amendment doctrine'),

    // Day -3 (200m = 3h 20m)
    makeSession('s-3-1', 'sample-org-chem', 3, '08:45', 110, 'SN1 vs SN2 kinetics'),
    makeSession('s-3-2', 'sample-sys-design', 3, '15:00', 90, 'Sharding and replication'),

    // Day -4 (150m = 2h 30m)
    makeSession('s-4-1', 'sample-lin-alg', 4, '09:30', 95, 'Orthogonal projections'),
    makeSession('s-4-2', 'sample-const-law', 4, '14:15', 55, 'Due process review'),

    // Day -5 (195m = 3h 15m)
    makeSession('s-5-1', 'sample-org-chem', 5, '09:00', 140, 'Alkenes synthesis problems'),
    makeSession('s-5-2', 'sample-sys-design', 5, '16:30', 55, 'Consistent hashing'),

    // Day -6 (20m — intentionally under 25m streak floor so streak reads 6d!)
    makeSession('s-6-1', 'sample-lin-alg', 6, '18:00', 20, 'Quick vector spaces warm-up'),

    // Earlier week (days -7..-13) for the Goals previous-weeks bars
    makeSession('s-7-1', 'sample-org-chem', 7, '09:00', 120),
    makeSession('s-8-1', 'sample-lin-alg', 8, '10:00', 150),
    makeSession('s-9-1', 'sample-sys-design', 9, '11:00', 180),
    makeSession('s-10-1', 'sample-const-law', 10, '14:00', 140),
    makeSession('s-11-1', 'sample-org-chem', 11, '09:30', 160),
    makeSession('s-12-1', 'sample-lin-alg', 12, '13:00', 130),
    makeSession('s-13-1', 'sample-sys-design', 13, '15:00', 110),
  ];

  // 6 revision topics: 3 due today (1 overdue), 2 upcoming, 1 done
  const revisionTopics: RevisionTopic[] = [
    {
      id: 'rev-1',
      subjectId: 'sample-lin-alg',
      title: 'Eigenvalues & diagonalization',
      studiedOn: addLocalDays(todayStr, -9),
      stepIndex: 2, // Day 7
      nextDueOn: addLocalDays(todayStr, -2), // 2 days late
      history: [
        { stepIndex: 0, scheduledFor: addLocalDays(todayStr, -8), revisedOn: addLocalDays(todayStr, -8) },
        { stepIndex: 1, scheduledFor: addLocalDays(todayStr, -6), revisedOn: addLocalDays(todayStr, -6) },
      ],
      createdAt: nowIso,
    },
    {
      id: 'rev-2',
      subjectId: 'sample-org-chem',
      title: 'SN1 vs SN2 stereochemistry',
      studiedOn: addLocalDays(todayStr, -3),
      stepIndex: 1, // Day 3
      nextDueOn: todayStr,
      history: [
        { stepIndex: 0, scheduledFor: addLocalDays(todayStr, -2), revisedOn: addLocalDays(todayStr, -2) },
      ],
      createdAt: nowIso,
    },
    {
      id: 'rev-3',
      subjectId: 'sample-sys-design',
      title: 'Raft consensus & leader election',
      studiedOn: addLocalDays(todayStr, -1),
      stepIndex: 0, // Day 1
      nextDueOn: todayStr,
      history: [],
      createdAt: nowIso,
    },
    {
      id: 'rev-4',
      subjectId: 'sample-const-law',
      title: 'Commerce clause jurisprudence',
      studiedOn: todayStr,
      stepIndex: 0, // Day 1
      nextDueOn: addLocalDays(todayStr, 1),
      history: [],
      createdAt: nowIso,
    },
    {
      id: 'rev-5',
      subjectId: 'sample-org-chem',
      title: 'Nucleophilic addition to carbonyls',
      studiedOn: addLocalDays(todayStr, -2),
      stepIndex: 1, // Day 3
      nextDueOn: addLocalDays(todayStr, 3),
      history: [
        { stepIndex: 0, scheduledFor: addLocalDays(todayStr, -1), revisedOn: addLocalDays(todayStr, -1) },
      ],
      createdAt: nowIso,
    },
    {
      id: 'rev-6',
      subjectId: 'sample-lin-alg',
      title: 'Inner products & Gram-Schmidt',
      studiedOn: addLocalDays(todayStr, -24),
      stepIndex: 4, // Done
      nextDueOn: null,
      history: [
        { stepIndex: 0, scheduledFor: addLocalDays(todayStr, -23), revisedOn: addLocalDays(todayStr, -23) },
        { stepIndex: 1, scheduledFor: addLocalDays(todayStr, -21), revisedOn: addLocalDays(todayStr, -21) },
        { stepIndex: 2, scheduledFor: addLocalDays(todayStr, -17), revisedOn: addLocalDays(todayStr, -17) },
        { stepIndex: 3, scheduledFor: addLocalDays(todayStr, -3), revisedOn: addLocalDays(todayStr, -3) },
      ],
      createdAt: nowIso,
    },
  ];

  const weekKey = getWeekStartDate(todayStr, 'monday');
  const monthKey = toMonthKey(todayStr);

  const writtenGoals: WrittenGoal[] = [
    {
      id: 'goal-w-1',
      period: 'weekly',
      periodKey: weekKey,
      title: 'Complete SN1 and SN2 stereochemistry problem set',
      description: 'Focus on solvent effects and inversion cases',
      subjectId: 'sample-org-chem',
      completed: false,
      completedAt: null,
      createdAt: nowIso,
    },
    {
      id: 'goal-w-2',
      period: 'weekly',
      periodKey: weekKey,
      title: 'Summarize Raft leader election notes',
      description: 'Diagram split-vote and term transition edge cases',
      subjectId: 'sample-sys-design',
      completed: true,
      completedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'goal-w-3',
      period: 'weekly',
      periodKey: weekKey,
      title: 'Work through eigenvalues practice worksheet',
      description: 'Timed 45-minute problem drill',
      subjectId: 'sample-lin-alg',
      completed: false,
      completedAt: null,
      createdAt: nowIso,
    },
    {
      id: 'goal-m-1',
      period: 'monthly',
      periodKey: monthKey,
      title: 'Finish Chapters 1–4 of Linear Algebra',
      description: 'All proofs and end-of-chapter exercises',
      subjectId: 'sample-lin-alg',
      completed: false,
      completedAt: null,
      createdAt: nowIso,
    },
    {
      id: 'goal-m-2',
      period: 'monthly',
      periodKey: monthKey,
      title: 'Outline core federalism and commerce clause cases',
      description: 'Key holdings and dissenting principles',
      subjectId: 'sample-const-law',
      completed: false,
      completedAt: null,
      createdAt: nowIso,
    },
    {
      id: 'goal-m-3',
      period: 'monthly',
      periodKey: monthKey,
      title: 'Keep a steady daily focus streak all month',
      description: 'At least 25m logged every single day',
      subjectId: null,
      completed: false,
      completedAt: null,
      createdAt: nowIso,
    },
  ];

  return { subjects, sessions, revisionTopics, writtenGoals };
}
