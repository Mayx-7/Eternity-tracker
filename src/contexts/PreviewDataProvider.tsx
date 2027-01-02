import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DataContext, type DataContextValue } from './DataContext';
import { useTheme } from './ThemeContext';
import { toLocalDateString } from '../lib/dates';
import { formatTimer } from '../lib/format';
import { advanceRevisionTopic, createRevisionTopicFields } from '../lib/revision';
import { buildSampleDataset } from '../lib/sampleData';
import {
  getBlockEndedAtIso,
  getBlockRemainingSeconds,
  getElapsedSeconds,
  isBlockComplete,
} from '../lib/timer';
import {
  DEFAULT_PROFILE,
  type ActiveSession,
  type GoalPeriod,
  type RevisionTopic,
  type SessionMode,
  type StudySession,
  type Subject,
  type UserProfile,
  type WrittenGoal,
} from '../types';

function makeId(): string {
  return `preview-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Dev-only, in-memory data provider used solely when Firebase env vars are not
 * configured during local development preview. Never persists credentials or
 * bypasses authentication in production builds.
 */
export function PreviewDataProvider({ children }: { children: React.ReactNode }) {
  const { setPreference: setThemePref } = useTheme();
  const todayStr = useMemo(() => toLocalDateString(), []);
  const initialSample = useMemo(() => buildSampleDataset(todayStr), [todayStr]);

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [subjects, setSubjects] = useState<Subject[]>(initialSample.subjects);
  const [sessions, setSessions] = useState<StudySession[]>(initialSample.sessions);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [revisionTopics, setRevisionTopics] = useState<RevisionTopic[]>(
    initialSample.revisionTopics
  );
  const [writtenGoals, setWrittenGoals] = useState<WrittenGoal[]>(
    initialSample.writtenGoals
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [announcement, setAnnouncement] = useState('');
  const notifiedBlockRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeSession || activeSession.pausedAt) {
      setNowMs(Date.now());
      return;
    }
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeSession]);

  const activeElapsedSec = useMemo(
    () => getElapsedSeconds(activeSession, nowMs),
    [activeSession, nowMs]
  );

  const activeBlockCompleted = useMemo(
    () => isBlockComplete(activeSession, nowMs),
    [activeSession, nowMs]
  );

  useEffect(() => {
    if (!activeSession) {
      document.title = 'Eternity — Study tracker';
      return;
    }
    if (activeBlockCompleted) {
      document.title = 'Block complete — Eternity';
      return;
    }
    const display =
      activeSession.mode === 'block' && activeSession.targetSec
        ? formatTimer(getBlockRemainingSeconds(activeSession, nowMs))
        : formatTimer(activeElapsedSec);
    document.title = `${display} · Eternity`;
  }, [activeSession, activeBlockCompleted, activeElapsedSec, nowMs]);

  useEffect(() => {
    if (!activeSession || !activeBlockCompleted) return;
    if (notifiedBlockRef.current === activeSession.startedAt) return;
    notifiedBlockRef.current = activeSession.startedAt;
    setAnnouncement('Focus block complete.');
  }, [activeSession, activeBlockCompleted]);

  const activeSubjects = useMemo(
    () =>
      [...subjects]
        .filter((s) => !s.archived)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [subjects]
  );
  const archivedSubjects = useMemo(() => subjects.filter((s) => s.archived), [subjects]);
  const isEmptyAccount =
    subjects.length === 0 &&
    sessions.length === 0 &&
    revisionTopics.length === 0 &&
    writtenGoals.length === 0;

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      setProfile((prev) => ({ ...prev, ...patch }));
      if (patch.theme) setThemePref(patch.theme);
    },
    [setThemePref]
  );

  const addSubject = useCallback(
    async (name: string, weeklyTargetSec: number) => {
      const id = makeId();
      const maxOrder = subjects.reduce((m, s) => Math.max(m, s.order ?? 0), -1);
      setSubjects((prev) => [
        ...prev,
        {
          id,
          name: name.trim(),
          order: maxOrder + 1,
          weeklyTargetSec: Math.max(1800, Math.round(weeklyTargetSec)),
          archived: false,
          createdAt: new Date().toISOString(),
        },
      ]);
      return id;
    },
    [subjects]
  );

  const updateSubject = useCallback(
    async (
      id: string,
      patch: Partial<Pick<Subject, 'name' | 'weeklyTargetSec' | 'archived' | 'order'>>
    ) => {
      setSubjects((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    },
    []
  );

  const reorderSubjects = useCallback(async (orderedActiveIds: string[]) => {
    const orderMap = new Map(orderedActiveIds.map((id, idx) => [id, idx]));
    setSubjects((prev) =>
      prev.map((s) => (orderMap.has(s.id) ? { ...s, order: orderMap.get(s.id)! } : s))
    );
  }, []);

  const deleteSubjectCascade = useCallback(
    async (id: string) => {
      setSubjects((prev) => prev.filter((s) => s.id !== id));
      setSessions((prev) => prev.filter((s) => s.subjectId !== id));
      setRevisionTopics((prev) => prev.filter((t) => t.subjectId !== id));
      setWrittenGoals((prev) =>
        prev.map((g) => (g.subjectId === id ? { ...g, subjectId: null } : g))
      );
      setActiveSession((prev) => (prev?.subjectId === id ? null : prev));
    },
    []
  );

  const addSession = useCallback(
    async (input: {
      subjectId: string;
      startedAt: string;
      endedAt: string;
      durationSec: number;
      localDate: string;
      mode: SessionMode;
      note?: string;
    }) => {
      setSessions((prev) => [
        {
          id: makeId(),
          subjectId: input.subjectId,
          startedAt: input.startedAt,
          endedAt: input.endedAt,
          durationSec: Math.max(0, Math.round(input.durationSec)),
          localDate: input.localDate,
          mode: input.mode,
          ...(input.note?.trim() ? { note: input.note.trim() } : {}),
        },
        ...prev,
      ]);
    },
    []
  );

  const updateSession = useCallback(
    async (id: string, patch: Partial<Omit<StudySession, 'id'>>) => {
      setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    },
    []
  );

  const deleteSession = useCallback(async (id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const startActiveSession = useCallback(
    async (input: { subjectId: string; mode: 'block' | 'stopwatch'; targetSec: number | null }) => {
      notifiedBlockRef.current = null;
      setActiveSession({
        subjectId: input.subjectId,
        mode: input.mode,
        targetSec: input.mode === 'block' ? input.targetSec ?? 25 * 60 : null,
        startedAt: new Date().toISOString(),
        pausedAt: null,
        pausedTotalSec: 0,
      });
    },
    []
  );

  const pauseActiveSession = useCallback(async () => {
    setActiveSession((prev) =>
      prev && !prev.pausedAt ? { ...prev, pausedAt: new Date().toISOString() } : prev
    );
  }, []);

  const resumeActiveSession = useCallback(async () => {
    setActiveSession((prev) => {
      if (!prev || !prev.pausedAt) return prev;
      const pausedMs = Date.parse(prev.pausedAt);
      const addSec = Number.isNaN(pausedMs) ? 0 : Math.max(0, (Date.now() - pausedMs) / 1000);
      return { ...prev, pausedAt: null, pausedTotalSec: prev.pausedTotalSec + addSec };
    });
  }, []);

  const discardActiveSession = useCallback(async () => {
    notifiedBlockRef.current = null;
    setActiveSession(null);
  }, []);

  const finishActiveSession = useCallback(
    async (options?: { note?: string; createRevisionTopic?: boolean; topicTitle?: string }) => {
      if (!activeSession) return;
      const finishNow = Date.now();
      const durationSec = Math.max(0, Math.round(getElapsedSeconds(activeSession, finishNow)));
      const endedAt = getBlockEndedAtIso(activeSession, finishNow);
      const localDate = toLocalDateString(new Date(activeSession.startedAt));
      const noteText = options?.note?.trim() || options?.topicTitle?.trim() || '';

      setSessions((prev) => [
        {
          id: makeId(),
          subjectId: activeSession.subjectId,
          startedAt: activeSession.startedAt,
          endedAt,
          durationSec,
          localDate,
          mode: activeSession.mode,
          ...(noteText ? { note: noteText } : {}),
        },
        ...prev,
      ]);

      if (options?.createRevisionTopic && noteText) {
        const fields = createRevisionTopicFields(localDate);
        setRevisionTopics((prev) => [
          {
            id: makeId(),
            subjectId: activeSession.subjectId,
            title: noteText,
            studiedOn: localDate,
            stepIndex: fields.stepIndex,
            nextDueOn: fields.nextDueOn,
            history: [],
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }

      notifiedBlockRef.current = null;
      setActiveSession(null);
      setAnnouncement('Session logged.');
    },
    [activeSession]
  );

  const addRevisionTopic = useCallback(
    async (input: { subjectId: string; title: string; studiedOn: string }) => {
      const fields = createRevisionTopicFields(input.studiedOn);
      setRevisionTopics((prev) => [
        {
          id: makeId(),
          subjectId: input.subjectId,
          title: input.title.trim(),
          studiedOn: input.studiedOn,
          stepIndex: fields.stepIndex,
          nextDueOn: fields.nextDueOn,
          history: [],
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    },
    []
  );

  const updateRevisionTopic = useCallback(
    async (
      id: string,
      patch: Partial<
        Pick<RevisionTopic, 'title' | 'subjectId' | 'studiedOn' | 'nextDueOn' | 'stepIndex' | 'history'>
      >
    ) => {
      setRevisionTopics((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    },
    []
  );

  const markTopicRevised = useCallback(
    async (id: string) => {
      setRevisionTopics((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...advanceRevisionTopic(t, todayStr) } : t))
      );
      setAnnouncement('Marked revised.');
    },
    [todayStr]
  );

  const deleteRevisionTopic = useCallback(async (id: string) => {
    setRevisionTopics((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addWrittenGoal = useCallback(
    async (input: { period: GoalPeriod; periodKey: string; title: string; description?: string; subjectId: string | null }) => {
      const desc = input.description?.trim();
      setWrittenGoals((prev) => [
        ...prev,
        {
          id: makeId(),
          period: input.period,
          periodKey: input.periodKey,
          title: input.title.trim(),
          ...(desc ? { description: desc } : {}),
          subjectId: input.subjectId || null,
          completed: false,
          completedAt: null,
          createdAt: new Date().toISOString(),
        },
      ]);
    },
    []
  );

  const updateWrittenGoal = useCallback(
    async (
      id: string,
      patch: Partial<
        Pick<WrittenGoal, 'title' | 'description' | 'subjectId' | 'period' | 'periodKey' | 'completed' | 'completedAt'>
      >
    ) => {
      setWrittenGoals((prev) => prev.map((g) => (g.id === id ? { ...g, ...patch } : g)));
    },
    []
  );

  const toggleWrittenGoal = useCallback(async (id: string) => {
    setWrittenGoals((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        const nextCompleted = !g.completed;
        setAnnouncement(nextCompleted ? `Completed "${g.title}".` : `Reopened "${g.title}".`);
        return {
          ...g,
          completed: nextCompleted,
          completedAt: nextCompleted ? new Date().toISOString() : null,
        };
      })
    );
  }, []);

  const deleteWrittenGoal = useCallback(async (id: string) => {
    setWrittenGoals((prev) => prev.filter((g) => g.id !== id));
  }, []);

  const loadSampleData = useCallback(async () => {
    const sample = buildSampleDataset(todayStr);
    setSubjects(sample.subjects);
    setSessions(sample.sessions);
    setRevisionTopics(sample.revisionTopics);
    setWrittenGoals(sample.writtenGoals);
    setAnnouncement('Sample study data loaded.');
  }, [todayStr]);

  const exportAllData = useCallback(
    () =>
      JSON.stringify(
        {
          app: 'Eternity',
          mode: 'preview',
          exportedAt: new Date().toISOString(),
          profile,
          subjects,
          sessions,
          revisionTopics,
          writtenGoals,
        },
        null,
        2
      ),
    [profile, subjects, sessions, revisionTopics, writtenGoals]
  );

  const deleteAllUserData = useCallback(async () => {
    setSubjects([]);
    setSessions([]);
    setActiveSession(null);
    setRevisionTopics([]);
    setWrittenGoals([]);
  }, []);

  const value: DataContextValue = {
    profile,
    subjects,
    activeSubjects,
    archivedSubjects,
    sessions,
    activeSession,
    revisionTopics,
    writtenGoals,
    loading: false,
    error: null,
    isOffline: false,
    todayStr,
    nowMs,
    activeElapsedSec,
    activeBlockCompleted,
    isEmptyAccount,
    announcement,
    clearAnnouncement: () => setAnnouncement(''),
    updateProfile,
    addSubject,
    updateSubject,
    reorderSubjects,
    deleteSubjectCascade,
    addSession,
    updateSession,
    deleteSession,
    startActiveSession,
    pauseActiveSession,
    resumeActiveSession,
    discardActiveSession,
    finishActiveSession,
    addRevisionTopic,
    updateRevisionTopic,
    markTopicRevised,
    deleteRevisionTopic,
    addWrittenGoal,
    updateWrittenGoal,
    toggleWrittenGoal,
    deleteWrittenGoal,
    loadSampleData,
    exportAllData,
    deleteAllUserData,
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
