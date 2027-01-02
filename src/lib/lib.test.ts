import { describe, expect, it } from 'vitest';
import { addLocalDays, addLocalMonths, buildMonthGrid, diffLocalDays, getRolling7Days, getWeekStartDate } from './dates';
import { formatClock, formatHm, formatHmCompact, formatTimer } from './format';
import { advanceRevisionTopic, countDueTopics, getDaysOverdue, getStepLabel } from './revision';
import {
  computeGoalPercentage,
  computeLongestStreak,
  computeMonthStats,
  computeRhythmBars,
  computeSplitShares,
  computeStreak,
  defaultSubjectTargetSec,
  getHeatmapLevel,
} from './stats';
import { getElapsedSeconds, isBlockComplete } from './timer';
import type { ActiveSession, RevisionTopic, StudySession, Subject } from '../types';

function makeSession(localDate: string, durationSec: number, subjectId = 'a'): StudySession {
  return {
    id: `${localDate}-${durationSec}-${subjectId}`,
    subjectId,
    startedAt: `${localDate}T10:00:00.000Z`,
    endedAt: `${localDate}T11:00:00.000Z`,
    durationSec,
    localDate,
    mode: 'block',
  };
}

describe('format utilities', () => {
  it('formats clocks, timers, and hm durations', () => {
    expect(formatClock(4500)).toBe('01:15:00');
    expect(formatClock(0)).toBe('00:00:00');
    expect(formatTimer(1500)).toBe('25:00');
    expect(formatTimer(3665)).toBe('1:01:05');
    expect(formatHm(5100)).toBe('1h 25m');
    expect(formatHm(24 * 3600)).toBe('24h');
    expect(formatHm(1500)).toBe('25m');
  });
});

describe('local date and week boundaries', () => {
  it('computes calendar differences across DST spring-forward and fall-back dates', () => {
    expect(diffLocalDays('2026-03-07', '2026-03-09')).toBe(2);
    expect(diffLocalDays('2026-10-31', '2026-11-02')).toBe(2);
    expect(addLocalDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(addLocalDays('2026-11-01', 1)).toBe('2026-11-02');
  });

  it('computes Monday and Sunday week starts properly', () => {
    // 2026-12-30 is Wednesday
    expect(getWeekStartDate('2026-12-30', 'monday')).toBe('2026-12-28');
    expect(getWeekStartDate('2026-12-30', 'sunday')).toBe('2026-12-27');
    // 2026-12-27 is Sunday
    expect(getWeekStartDate('2026-12-27', 'monday')).toBe('2026-12-21');
    expect(getWeekStartDate('2026-12-27', 'sunday')).toBe('2026-12-27');
  });

  it('builds rolling 7 days oldest to newest', () => {
    const days = getRolling7Days('2026-12-30');
    expect(days).toHaveLength(7);
    expect(days[0]).toBe('2026-12-24');
    expect(days[6]).toBe('2026-12-30');
  });
});

describe('streak and rhythm bars', () => {
  const min = 25 * 60;

  it('keeps streak alive when today has not yet reached minimum', () => {
    const sessions = [
      makeSession('2026-12-29', 1800),
      makeSession('2026-12-28', 1500),
      makeSession('2026-12-27', 900), // below floor
    ];
    expect(computeStreak(sessions, '2026-12-30', min)).toBe(2);
  });

  it('counts today when today reaches the minimum', () => {
    const sessions = [
      makeSession('2026-12-30', 1500),
      makeSession('2026-12-29', 1800),
      makeSession('2026-12-28', 1500),
      makeSession('2026-12-27', 1200),
    ];
    expect(computeStreak(sessions, '2026-12-30', min)).toBe(3);
  });

  it('clamps rhythm bars and marks oldest and today', () => {
    const sessions = [makeSession('2026-12-30', 10 * 3600)];
    const bars = computeRhythmBars(sessions, '2026-12-30', 4 * 3600);
    expect(bars[0].isOldest).toBe(true);
    expect(bars[6].isToday).toBe(true);
    expect(bars[6].ratio).toBe(1);
    expect(bars[0].ratio).toBe(0);
  });

  it('computes goal percentages and split shares', () => {
    expect(computeGoalPercentage(18.333 * 3600, 24 * 3600)).toBe(76);
    expect(computeGoalPercentage(30 * 3600, 24 * 3600)).toBe(100);
    expect(defaultSubjectTargetSec(24 * 3600, 4)).toBe(6 * 3600);
    const subjects: Subject[] = [
      { id: 'a', name: 'A', order: 0, weeklyTargetSec: 3600, archived: false, createdAt: '' },
      { id: 'b', name: 'B', order: 1, weeklyTargetSec: 3600, archived: false, createdAt: '' },
    ];
    const shares = computeSplitShares(subjects, new Map([['a', 3000], ['b', 1000]]));
    expect(shares[0].pct).toBeCloseTo(75);
    expect(shares[1].pct).toBeCloseTo(25);
    expect(shares[0].slot).toBe(1);
    expect(shares[1].slot).toBe(2);
  });
});

describe('revision scheduling', () => {
  it('advances using fixed gaps from the date revised so late revisions never pile up', () => {
    const topic: RevisionTopic = {
      id: 't1',
      subjectId: 'a',
      title: 'SN1 vs SN2',
      studiedOn: '2026-12-01',
      stepIndex: 0,
      nextDueOn: '2026-12-02',
      history: [],
      createdAt: '',
    };
    expect(getStepLabel(0)).toBe('Day 1');
    expect(getDaysOverdue(topic, '2026-12-05')).toBe(3);

    // Revised late on Dec 05 -> Day 3 scheduled Dec 07 (+2 days)
    const s1 = advanceRevisionTopic(topic, '2026-12-05');
    expect(s1.stepIndex).toBe(1);
    expect(s1.nextDueOn).toBe('2026-12-07');
    expect(getStepLabel(s1.stepIndex)).toBe('Day 3');

    // Revised Dec 07 -> Day 7 scheduled Dec 11 (+4 days)
    const s2 = advanceRevisionTopic(s1, '2026-12-07');
    expect(s2.stepIndex).toBe(2);
    expect(s2.nextDueOn).toBe('2026-12-11');

    // Revised Dec 11 -> Day 21 scheduled Dec 25 (+14 days)
    const s3 = advanceRevisionTopic(s2, '2026-12-11');
    expect(s3.stepIndex).toBe(3);
    expect(s3.nextDueOn).toBe('2026-12-25');

    // Revised Dec 25 -> Done
    const s4 = advanceRevisionTopic(s3, '2026-12-25');
    expect(s4.stepIndex).toBe(4);
    expect(s4.nextDueOn).toBeNull();
    expect(getStepLabel(s4.stepIndex)).toBe('Done');
    expect(countDueTopics([{ ...topic, ...s4 }], '2026-12-30')).toBe(0);
  });
});

describe('timestamp-based timer math', () => {
  it('computes elapsed accurately through sleep and caps focus blocks at targetSec', () => {
    const start = Date.parse('2026-12-30T10:00:00.000Z');
    const active: ActiveSession = {
      subjectId: 'a',
      mode: 'block',
      targetSec: 1500,
      startedAt: new Date(start).toISOString(),
      pausedAt: null,
      pausedTotalSec: 60,
    };
    expect(getElapsedSeconds(active, start + 1000 * 600)).toBe(540);
    expect(getElapsedSeconds(active, start + 1000 * 3600)).toBe(1500);
    expect(isBlockComplete(active, start + 1000 * 1559)).toBe(false);
    expect(isBlockComplete(active, start + 1000 * 1560)).toBe(true);
  });
});

describe('calendar heatmap and progress statistics', () => {
  it('formats compact durations for narrow heatmap tiles', () => {
    expect(formatHmCompact(0)).toBe('');
    expect(formatHmCompact(1500)).toBe('25m');
    expect(formatHmCompact(3600)).toBe('1h');
    expect(formatHmCompact(4500)).toBe('1h15');
    expect(formatHmCompact(30)).toBe('<1m');
  });

  it('builds aligned month grids and navigates months safely across year boundaries', () => {
    expect(addLocalMonths('2026-12', 1)).toBe('2027-01');
    expect(addLocalMonths('2027-01', -1)).toBe('2026-12');
    const grid = buildMonthGrid('2027-01', 'monday');
    expect(grid.length % 7).toBe(0);
    expect(grid[0].date).toBe('2026-12-28'); // Monday
    const janDays = grid.filter((c) => c.inMonth);
    expect(janDays).toHaveLength(31);
  });

  it('computes heatmap levels, longest streak, and month stats', () => {
    const goal = 4 * 3600;
    expect(getHeatmapLevel(0, goal)).toBe(0);
    expect(getHeatmapLevel(3600, goal)).toBe(1);
    expect(getHeatmapLevel(2 * 3600, goal)).toBe(2);
    expect(getHeatmapLevel(3 * 3600, goal)).toBe(3);
    expect(getHeatmapLevel(4 * 3600, goal)).toBe(4);

    const sessions = [
      makeSession('2026-12-20', 2400, 'a'),
      makeSession('2026-12-21', 3600, 'a'),
      makeSession('2026-12-22', 1800, 'b'),
      makeSession('2026-12-25', 2400, 'b'),
      makeSession('2027-01-01', 4500, 'a'),
    ];
    expect(computeLongestStreak(sessions, '2027-01-02', 1500)).toBe(3);
    const dec = computeMonthStats(sessions, '2026-12', '2027-01-02');
    expect(dec.activeDays).toBe(4);
    expect(dec.sessionCount).toBe(4);
    expect(dec.totalSec).toBe(10200);
    expect(dec.bestDate).toBe('2026-12-21');
    expect(dec.subjectTotals[0].subjectId).toBe('a');
  });
});
