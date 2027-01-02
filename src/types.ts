export type ThemePreference = 'system' | 'light' | 'dark';
export type WeekStart = 'monday' | 'sunday';
export type SessionMode = 'block' | 'stopwatch' | 'manual';
export type GoalPeriod = 'weekly' | 'monthly';

export interface WrittenGoal {
  id: string;
  period: GoalPeriod;
  periodKey: string; // weekly: weekStart YYYY-MM-DD; monthly: YYYY-MM
  title: string;
  description?: string;
  subjectId: string | null;
  completed: boolean;
  completedAt: string | null; // UTC ISO string when checked off
  createdAt: string; // UTC ISO string
}

export interface UserProfile {
  displayName?: string;
  theme: ThemePreference;
  dailyGoalSec: number;
  weeklyGoalSec: number;
  streakMinSec: number;
  weekStart: WeekStart;
  notifyOnBlockEnd: boolean;
  createdAt?: string;
}

export interface Subject {
  id: string;
  name: string;
  order: number;
  weeklyTargetSec: number;
  archived: boolean;
  createdAt: string;
}

export interface StudySession {
  id: string;
  subjectId: string;
  startedAt: string; // UTC ISO string
  endedAt: string; // UTC ISO string
  durationSec: number; // integer seconds
  localDate: string; // YYYY-MM-DD in device tz
  mode: SessionMode;
  note?: string;
}

export interface ActiveSession {
  subjectId: string;
  mode: 'block' | 'stopwatch';
  targetSec: number | null; // null for stopwatch
  startedAt: string; // UTC ISO string
  pausedAt: string | null; // UTC ISO string or null if running
  pausedTotalSec: number; // accumulated paused seconds
}

export interface RevisionHistoryEntry {
  stepIndex: number;
  scheduledFor: string; // YYYY-MM-DD
  revisedOn: string; // YYYY-MM-DD
}

export interface RevisionTopic {
  id: string;
  subjectId: string;
  title: string;
  studiedOn: string; // YYYY-MM-DD
  stepIndex: number; // 0..3 for Day 1/3/7/21, 4 means done
  nextDueOn: string | null; // YYYY-MM-DD or null when done
  history: RevisionHistoryEntry[];
  createdAt: string;
}

export const DEFAULT_PROFILE: UserProfile = {
  theme: 'system',
  dailyGoalSec: 4 * 3600,
  weeklyGoalSec: 24 * 3600,
  streakMinSec: 25 * 60,
  weekStart: 'monday',
  notifyOnBlockEnd: false,
};
