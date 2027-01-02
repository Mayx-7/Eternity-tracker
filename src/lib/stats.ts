import type { StudySession, Subject, WeekStart } from '../types';
import { addLocalDays, getRolling7Days, getWeekDates, getWeekStartDate } from './dates';

export interface RhythmBar {
  date: string;
  seconds: number;
  ratio: number; // 0..1 clamped against daily goal
  initial: string;
  isToday: boolean;
  isOldest: boolean;
}

export interface SplitSegment {
  subjectId: string;
  subjectName: string;
  slot: 1 | 2 | 3 | 4;
  seconds: number;
  pct: number; // percentage of total logged time this week
}

export interface WeekHistoryRow {
  weekStart: string;
  weekEnd: string;
  totalSec: number;
  goalSec: number;
  ratio: number; // 0..1
  pct: number;
}

export function sumSecondsByDate(sessions: StudySession[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const s of sessions) {
    map.set(s.localDate, (map.get(s.localDate) ?? 0) + Math.max(0, s.durationSec));
  }
  return map;
}

export function computeTodaySeconds(sessions: StudySession[], todayStr: string, activeElapsedSec = 0): number {
  let total = Math.max(0, Math.floor(activeElapsedSec));
  for (const s of sessions) {
    if (s.localDate === todayStr) total += Math.max(0, s.durationSec);
  }
  return total;
}

export function computeStreak(
  sessions: StudySession[],
  todayStr: string,
  streakMinSec: number,
  activeElapsedSec = 0
): number {
  if (streakMinSec <= 0) return 0;
  const byDate = sumSecondsByDate(sessions);
  const todayTotal = (byDate.get(todayStr) ?? 0) + Math.max(0, Math.floor(activeElapsedSec));

  let cursor = todayTotal >= streakMinSec ? todayStr : addLocalDays(todayStr, -1);
  let streak = 0;

  while (true) {
    const sec = cursor === todayStr ? todayTotal : byDate.get(cursor) ?? 0;
    if (sec >= streakMinSec) {
      streak += 1;
      cursor = addLocalDays(cursor, -1);
    } else {
      break;
    }
  }
  return streak;
}

export function computeRhythmBars(
  sessions: StudySession[],
  todayStr: string,
  dailyGoalSec: number,
  activeElapsedSec = 0
): RhythmBar[] {
  const byDate = sumSecondsByDate(sessions);
  const dates = getRolling7Days(todayStr);
  const initials = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  return dates.map((date, idx) => {
    const isToday = idx === 6;
    const base = byDate.get(date) ?? 0;
    const seconds = isToday ? base + Math.max(0, Math.floor(activeElapsedSec)) : base;
    const ratio = dailyGoalSec > 0 ? Math.min(1, seconds / dailyGoalSec) : 0;
    const [y, m, d] = date.split('-').map(Number);
    const dayIdx = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0).getDay();
    return {
      date,
      seconds,
      ratio,
      initial: initials[dayIdx],
      isToday,
      isOldest: idx === 0,
    };
  });
}

export function computeWeekTotalSeconds(
  sessions: StudySession[],
  todayStr: string,
  weekStart: WeekStart,
  activeElapsedSec = 0
): number {
  const weekSet = new Set(getWeekDates(todayStr, weekStart));
  let total = Math.max(0, Math.floor(activeElapsedSec));
  for (const s of sessions) {
    if (weekSet.has(s.localDate)) total += Math.max(0, s.durationSec);
  }
  return total;
}

export function computeSubjectWeekSeconds(
  sessions: StudySession[],
  todayStr: string,
  weekStart: WeekStart,
  activeSubjectId?: string | null,
  activeElapsedSec = 0
): Map<string, number> {
  const weekSet = new Set(getWeekDates(todayStr, weekStart));
  const map = new Map<string, number>();
  for (const s of sessions) {
    if (weekSet.has(s.localDate)) {
      map.set(s.subjectId, (map.get(s.subjectId) ?? 0) + Math.max(0, s.durationSec));
    }
  }
  if (activeSubjectId && activeElapsedSec > 0) {
    map.set(activeSubjectId, (map.get(activeSubjectId) ?? 0) + Math.floor(activeElapsedSec));
  }
  return map;
}

export function computeGoalPercentage(currentSec: number, goalSec: number): number {
  if (goalSec <= 0) return 0;
  return Math.min(100, Math.round((Math.max(0, currentSec) / goalSec) * 100));
}

export function computeRemainingSeconds(currentSec: number, goalSec: number): number {
  return Math.max(0, goalSec - Math.max(0, currentSec));
}

export function getSlotForPosition(indexZeroBased: number): 1 | 2 | 3 | 4 {
  return (((indexZeroBased % 4) + 4) % 4 + 1) as 1 | 2 | 3 | 4;
}

export function computeSplitShares(
  activeSubjects: Subject[],
  subjectWeekSec: Map<string, number>
): SplitSegment[] {
  const segments: SplitSegment[] = [];
  let sum = 0;

  activeSubjects.forEach((subject, idx) => {
    const seconds = subjectWeekSec.get(subject.id) ?? 0;
    if (seconds > 0) {
      sum += seconds;
      segments.push({
        subjectId: subject.id,
        subjectName: subject.name,
        slot: getSlotForPosition(idx),
        seconds,
        pct: 0,
      });
    }
  });

  if (sum <= 0) return [];
  return segments.map((seg) => ({
    ...seg,
    pct: (seg.seconds / sum) * 100,
  }));
}

export function computePreviousWeeks(
  sessions: StudySession[],
  todayStr: string,
  weekStart: WeekStart,
  weeklyGoalSec: number,
  count = 4
): WeekHistoryRow[] {
  const currentStart = getWeekStartDate(todayStr, weekStart);
  const rows: WeekHistoryRow[] = [];

  for (let i = 1; i <= count; i += 1) {
    const start = addLocalDays(currentStart, -7 * i);
    const end = addLocalDays(start, 6);
    const dates = new Set(getWeekDates(start, weekStart));
    let totalSec = 0;
    for (const s of sessions) {
      if (dates.has(s.localDate)) totalSec += Math.max(0, s.durationSec);
    }
    rows.push({
      weekStart: start,
      weekEnd: end,
      totalSec,
      goalSec: weeklyGoalSec,
      ratio: weeklyGoalSec > 0 ? Math.min(1, totalSec / weeklyGoalSec) : 0,
      pct: computeGoalPercentage(totalSec, weeklyGoalSec),
    });
  }

  return rows;
}

/**
 * Evenly divides weeklyGoalSec across count subjects, rounded to nearest 30 minutes.
 */
export function defaultSubjectTargetSec(weeklyGoalSec: number, activeCount: number): number {
  const divisor = Math.max(1, activeCount);
  const halfHour = 1800;
  return Math.max(halfHour, Math.round(weeklyGoalSec / divisor / halfHour) * halfHour);
}

export type HeatmapLevel = 0 | 1 | 2 | 3 | 4;

export function getHeatmapLevel(seconds: number, dailyGoalSec: number): HeatmapLevel {
  if (seconds <= 0) return 0;
  const target = dailyGoalSec > 0 ? dailyGoalSec : 4 * 3600;
  const ratio = seconds / target;
  if (ratio >= 1) return 4;
  if (ratio >= 0.7) return 3;
  if (ratio >= 0.35) return 2;
  return 1;
}

export function computeLongestStreak(
  sessions: StudySession[],
  todayStr: string,
  streakMinSec: number,
  activeElapsedSec = 0
): number {
  if (streakMinSec <= 0) return 0;
  const byDate = sumSecondsByDate(sessions);
  if (activeElapsedSec > 0) {
    byDate.set(todayStr, (byDate.get(todayStr) ?? 0) + Math.floor(activeElapsedSec));
  }
  const qualifyingDates = Array.from(byDate.entries())
    .filter(([, sec]) => sec >= streakMinSec)
    .map(([date]) => date)
    .sort();

  if (qualifyingDates.length === 0) return 0;
  let longest = 1;
  let current = 1;
  for (let i = 1; i < qualifyingDates.length; i += 1) {
    const expectedNext = addLocalDays(qualifyingDates[i - 1], 1);
    if (qualifyingDates[i] === expectedNext) {
      current += 1;
      if (current > longest) longest = current;
    } else {
      current = 1;
    }
  }
  return longest;
}

export interface MonthSummaryStats {
  totalSec: number;
  activeDays: number;
  sessionCount: number;
  avgActiveDaySec: number;
  bestDate: string | null;
  bestDaySec: number;
  subjectTotals: Array<{ subjectId: string; seconds: number }>;
}

export function computeMonthStats(
  sessions: StudySession[],
  monthKey: string,
  todayStr: string,
  activeSubjectId?: string | null,
  activeElapsedSec = 0
): MonthSummaryStats {
  const byDate = new Map<string, number>();
  const bySubject = new Map<string, number>();
  let totalSec = 0;
  let sessionCount = 0;

  for (const s of sessions) {
    if (s.localDate.slice(0, 7) !== monthKey) continue;
    const sec = Math.max(0, s.durationSec);
    totalSec += sec;
    sessionCount += 1;
    byDate.set(s.localDate, (byDate.get(s.localDate) ?? 0) + sec);
    bySubject.set(s.subjectId, (bySubject.get(s.subjectId) ?? 0) + sec);
  }

  if (activeSubjectId && activeElapsedSec > 0 && todayStr.slice(0, 7) === monthKey) {
    const add = Math.floor(activeElapsedSec);
    totalSec += add;
    byDate.set(todayStr, (byDate.get(todayStr) ?? 0) + add);
    bySubject.set(activeSubjectId, (bySubject.get(activeSubjectId) ?? 0) + add);
  }

  let bestDate: string | null = null;
  let bestDaySec = 0;
  let activeDays = 0;
  for (const [date, sec] of byDate.entries()) {
    if (sec > 0) activeDays += 1;
    if (sec > bestDaySec) {
      bestDaySec = sec;
      bestDate = date;
    }
  }

  const subjectTotals = Array.from(bySubject.entries())
    .filter(([, sec]) => sec > 0)
    .map(([subjectId, seconds]) => ({ subjectId, seconds }))
    .sort((a, b) => b.seconds - a.seconds);

  return {
    totalSec,
    activeDays,
    sessionCount,
    avgActiveDaySec: activeDays > 0 ? Math.round(totalSec / activeDays) : 0,
    bestDate,
    bestDaySec,
    subjectTotals,
  };
}
