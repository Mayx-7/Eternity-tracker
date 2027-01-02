import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
  getDocs,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './AuthContext';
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

export interface DataContextValue {
  profile: UserProfile;
  subjects: Subject[];
  activeSubjects: Subject[];
  archivedSubjects: Subject[];
  sessions: StudySession[];
  activeSession: ActiveSession | null;
  revisionTopics: RevisionTopic[];
  writtenGoals: WrittenGoal[];
  loading: boolean;
  error: string | null;
  isOffline: boolean;
  todayStr: string;
  nowMs: number;
  activeElapsedSec: number;
  activeBlockCompleted: boolean;
  isEmptyAccount: boolean;
  announcement: string;
  clearAnnouncement: () => void;

  // Actions
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  addSubject: (name: string, weeklyTargetSec: number) => Promise<string>;
  updateSubject: (id: string, patch: Partial<Pick<Subject, 'name' | 'weeklyTargetSec' | 'archived' | 'order'>>) => Promise<void>;
  reorderSubjects: (orderedActiveIds: string[]) => Promise<void>;
  deleteSubjectCascade: (id: string) => Promise<void>;

  addSession: (input: {
    subjectId: string;
    startedAt: string;
    endedAt: string;
    durationSec: number;
    localDate: string;
    mode: SessionMode;
    note?: string;
  }) => Promise<void>;
  updateSession: (id: string, patch: Partial<Omit<StudySession, 'id'>>) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;

  startActiveSession: (input: { subjectId: string; mode: 'block' | 'stopwatch'; targetSec: number | null }) => Promise<void>;
  pauseActiveSession: () => Promise<void>;
  resumeActiveSession: () => Promise<void>;
  discardActiveSession: () => Promise<void>;
  finishActiveSession: (options?: { note?: string; createRevisionTopic?: boolean; topicTitle?: string }) => Promise<void>;

  addRevisionTopic: (input: { subjectId: string; title: string; studiedOn: string }) => Promise<void>;
  updateRevisionTopic: (id: string, patch: Partial<Pick<RevisionTopic, 'title' | 'subjectId' | 'studiedOn' | 'nextDueOn' | 'stepIndex' | 'history'>>) => Promise<void>;
  markTopicRevised: (id: string) => Promise<void>;
  deleteRevisionTopic: (id: string) => Promise<void>;

  addWrittenGoal: (input: { period: GoalPeriod; periodKey: string; title: string; description?: string; subjectId: string | null }) => Promise<void>;
  updateWrittenGoal: (id: string, patch: Partial<Pick<WrittenGoal, 'title' | 'description' | 'subjectId' | 'period' | 'periodKey' | 'completed' | 'completedAt'>>) => Promise<void>;
  toggleWrittenGoal: (id: string) => Promise<void>;
  deleteWrittenGoal: (id: string) => Promise<void>;

  loadSampleData: () => Promise<void>;
  exportAllData: () => string;
  deleteAllUserData: () => Promise<void>;
}

export const DataContext = createContext<DataContextValue | null>(null);

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { setPreference: setThemePref } = useTheme();

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [revisionTopics, setRevisionTopics] = useState<RevisionTopic[]>([]);
  const [writtenGoals, setWrittenGoals] = useState<WrittenGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [todayStr, setTodayStr] = useState(() => toLocalDateString());
  const [announcement, setAnnouncement] = useState('');

  const notifiedBlockRef = useRef<string | null>(null);
  const themeSyncedRef = useRef<string | null>(null);

  // Track online/offline state
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Refresh local date across midnight or tab visibility change
  useEffect(() => {
    const checkDate = () => {
      const next = toLocalDateString();
      setTodayStr((prev) => (prev === next ? prev : next));
      setNowMs(Date.now());
    };
    const timer = window.setInterval(checkDate, 30_000);
    document.addEventListener('visibilitychange', checkDate);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', checkDate);
    };
  }, []);

  // Subscribe to Firestore user collections
  useEffect(() => {
    if (!user || !db) {
      setProfile(DEFAULT_PROFILE);
      setSubjects([]);
      setSessions([]);
      setActiveSession(null);
      setRevisionTopics([]);
      setWrittenGoals([]);
      setLoading(false);
      setError(null);
      themeSyncedRef.current = null;
      return;
    }

    const uid = user.uid;
    setLoading(true);
    setError(null);
    let readyCount = 0;
    const markReady = () => {
      readyCount += 1;
      if (readyCount >= 6) setLoading(false);
    };

    const userDocRef = doc(db, 'users', uid);
    const unsubProfile = onSnapshot(
      userDocRef,
      (snap) => {
        const providerName = user.displayName?.trim() ?? '';
        if (snap.exists()) {
          const data = snap.data() as Partial<UserProfile>;
          const storedName = typeof data.displayName === 'string' ? data.displayName.trim() : '';
          const effectiveName = storedName || providerName;
          const merged: UserProfile = {
            displayName: effectiveName,
            theme: data.theme ?? DEFAULT_PROFILE.theme,
            dailyGoalSec: typeof data.dailyGoalSec === 'number' ? data.dailyGoalSec : DEFAULT_PROFILE.dailyGoalSec,
            weeklyGoalSec: typeof data.weeklyGoalSec === 'number' ? data.weeklyGoalSec : DEFAULT_PROFILE.weeklyGoalSec,
            streakMinSec: typeof data.streakMinSec === 'number' ? data.streakMinSec : DEFAULT_PROFILE.streakMinSec,
            weekStart: data.weekStart ?? DEFAULT_PROFILE.weekStart,
            notifyOnBlockEnd: Boolean(data.notifyOnBlockEnd),
            createdAt: data.createdAt,
          };
          setProfile(merged);
          // Persist OAuth provider display name when no custom name is saved yet
          if (!storedName && providerName) {
            setDoc(userDocRef, { displayName: providerName }, { merge: true }).catch(() => {});
          }
          if (themeSyncedRef.current !== uid) {
            themeSyncedRef.current = uid;
            setThemePref(merged.theme);
          }
        } else {
          const initial: UserProfile = {
            ...DEFAULT_PROFILE,
            ...(providerName ? { displayName: providerName } : {}),
            createdAt: new Date().toISOString(),
          };
          setDoc(userDocRef, initial, { merge: true }).catch(() => {});
          setProfile(initial);
        }
        markReady();
      },
      (err) => {
        setError(err.message || 'Could not load your profile.');
        setLoading(false);
      }
    );

    const unsubSubjects = onSnapshot(
      collection(db, 'users', uid, 'subjects'),
      (snap) => {
        const list: Subject[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Subject, 'id'>),
        }));
        list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt.localeCompare(b.createdAt));
        setSubjects(list);
        markReady();
      },
      (err) => {
        setError(err.message || 'Could not load subjects.');
        setLoading(false);
      }
    );

    const unsubSessions = onSnapshot(
      collection(db, 'users', uid, 'sessions'),
      (snap) => {
        const list: StudySession[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StudySession, 'id'>),
        }));
        list.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
        setSessions(list);
        markReady();
      },
      (err) => {
        setError(err.message || 'Could not load sessions.');
        setLoading(false);
      }
    );

    const unsubActive = onSnapshot(
      doc(db, 'users', uid, 'activeSession', 'current'),
      (snap) => {
        if (snap.exists()) {
          setActiveSession(snap.data() as ActiveSession);
        } else {
          setActiveSession(null);
        }
        markReady();
      },
      (err) => {
        setError(err.message || 'Could not load active session.');
        setLoading(false);
      }
    );

    const unsubRevision = onSnapshot(
      collection(db, 'users', uid, 'revisionTopics'),
      (snap) => {
        const list: RevisionTopic[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RevisionTopic, 'id'>),
        }));
        list.sort((a, b) => (a.nextDueOn ?? '9999-12-31').localeCompare(b.nextDueOn ?? '9999-12-31'));
        setRevisionTopics(list);
        markReady();
      },
      (err) => {
        setError(err.message || 'Could not load revision topics.');
        setLoading(false);
      }
    );

    const unsubGoals = onSnapshot(
      collection(db, 'users', uid, 'writtenGoals'),
      (snap) => {
        const list: WrittenGoal[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WrittenGoal, 'id'>),
        }));
        list.sort((a, b) => Number(a.completed) - Number(b.completed) || a.createdAt.localeCompare(b.createdAt));
        setWrittenGoals(list);
        markReady();
      },
      (err) => {
        setError(err.message || 'Could not load goals.');
        setLoading(false);
      }
    );

    return () => {
      unsubProfile();
      unsubSubjects();
      unsubSessions();
      unsubActive();
      unsubRevision();
      unsubGoals();
    };
  }, [user, setThemePref]);

  // Tick every second while active session is running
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

  // Screen Wake Lock while timer is actively running (fails silently)
  useEffect(() => {
    const running = Boolean(activeSession && !activeSession.pausedAt && !activeBlockCompleted);
    if (!running || !('wakeLock' in navigator)) return;

    let wakeLock: WakeLockSentinel | null = null;
    let cancelled = false;

    const requestLock = async () => {
      try {
        const wl = await navigator.wakeLock.request('screen');
        if (cancelled) {
          wl.release().catch(() => {});
        } else {
          wakeLock = wl;
        }
      } catch {
        // fail silently
      }
    };

    requestLock();
    const onVis = () => {
      if (document.visibilityState === 'visible') requestLock();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      wakeLock?.release().catch(() => {});
    };
  }, [activeSession, activeBlockCompleted]);

  // Update document.title with live timer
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

  // Announce focus block completion (aria-live + optional browser notification)
  useEffect(() => {
    if (!activeSession || !activeBlockCompleted) return;
    if (notifiedBlockRef.current === activeSession.startedAt) return;
    notifiedBlockRef.current = activeSession.startedAt;
    setAnnouncement('Focus block complete.');

    if (
      profile.notifyOnBlockEnd &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification('Eternity', {
          body: 'Focus block complete. Ready to log your session.',
        });
      } catch {
        // fail silently
      }
    }
  }, [activeSession, activeBlockCompleted, profile.notifyOnBlockEnd]);

  const activeSubjects = useMemo(
    () => subjects.filter((s) => !s.archived),
    [subjects]
  );
  const archivedSubjects = useMemo(
    () => subjects.filter((s) => s.archived),
    [subjects]
  );
  const isEmptyAccount = useMemo(
    () =>
      subjects.length === 0 &&
      sessions.length === 0 &&
      revisionTopics.length === 0 &&
      writtenGoals.length === 0,
    [subjects.length, sessions.length, revisionTopics.length, writtenGoals.length]
  );

  // Actions
  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!user || !db) return;
      setProfile((prev) => ({ ...prev, ...patch }));
      if (patch.theme) setThemePref(patch.theme);
      await setDoc(doc(db, 'users', user.uid), patch, { merge: true });
    },
    [user, setThemePref]
  );

  const addSubject = useCallback(
    async (name: string, weeklyTargetSec: number) => {
      if (!user || !db) throw new Error('Not signed in');
      const id = makeId();
      const maxOrder = subjects.reduce((m, s) => Math.max(m, s.order ?? 0), -1);
      const data: Omit<Subject, 'id'> = {
        name: name.trim(),
        order: maxOrder + 1,
        weeklyTargetSec: Math.max(1800, Math.round(weeklyTargetSec)),
        archived: false,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'users', user.uid, 'subjects', id), data);
      return id;
    },
    [user, subjects]
  );

  const updateSubject = useCallback(
    async (id: string, patch: Partial<Pick<Subject, 'name' | 'weeklyTargetSec' | 'archived' | 'order'>>) => {
      if (!user || !db) return;
      await updateDoc(doc(db, 'users', user.uid, 'subjects', id), patch);
    },
    [user]
  );

  const reorderSubjects = useCallback(
    async (orderedActiveIds: string[]) => {
      if (!user || !db) return;
      const batch = writeBatch(db);
      orderedActiveIds.forEach((id, index) => {
        batch.update(doc(db!, 'users', user.uid, 'subjects', id), { order: index });
      });
      await batch.commit();
    },
    [user]
  );

  const deleteSubjectCascade = useCallback(
    async (id: string) => {
      if (!user || !db) return;
      const batch = writeBatch(db);
      batch.delete(doc(db, 'users', user.uid, 'subjects', id));
      for (const s of sessions) {
        if (s.subjectId === id) {
          batch.delete(doc(db, 'users', user.uid, 'sessions', s.id));
        }
      }
      for (const t of revisionTopics) {
        if (t.subjectId === id) {
          batch.delete(doc(db, 'users', user.uid, 'revisionTopics', t.id));
        }
      }
      for (const g of writtenGoals) {
        if (g.subjectId === id) {
          batch.update(doc(db, 'users', user.uid, 'writtenGoals', g.id), { subjectId: null });
        }
      }
      if (activeSession?.subjectId === id) {
        batch.delete(doc(db, 'users', user.uid, 'activeSession', 'current'));
      }
      await batch.commit();
    },
    [user, sessions, revisionTopics, writtenGoals, activeSession]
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
      if (!user || !db) return;
      const id = makeId();
      const payload: Omit<StudySession, 'id'> = {
        subjectId: input.subjectId,
        startedAt: input.startedAt,
        endedAt: input.endedAt,
        durationSec: Math.max(0, Math.round(input.durationSec)),
        localDate: input.localDate,
        mode: input.mode,
        ...(input.note?.trim() ? { note: input.note.trim() } : {}),
      };
      await setDoc(doc(db, 'users', user.uid, 'sessions', id), payload);
    },
    [user]
  );

  const updateSession = useCallback(
    async (id: string, patch: Partial<Omit<StudySession, 'id'>>) => {
      if (!user || !db) return;
      await updateDoc(doc(db, 'users', user.uid, 'sessions', id), patch);
    },
    [user]
  );

  const deleteSession = useCallback(
    async (id: string) => {
      if (!user || !db) return;
      await deleteDoc(doc(db, 'users', user.uid, 'sessions', id));
    },
    [user]
  );

  const startActiveSession = useCallback(
    async (input: { subjectId: string; mode: 'block' | 'stopwatch'; targetSec: number | null }) => {
      if (!user || !db) return;
      notifiedBlockRef.current = null;
      const payload: ActiveSession = {
        subjectId: input.subjectId,
        mode: input.mode,
        targetSec: input.mode === 'block' ? input.targetSec ?? 25 * 60 : null,
        startedAt: new Date().toISOString(),
        pausedAt: null,
        pausedTotalSec: 0,
      };
      setActiveSession(payload);
      await setDoc(doc(db, 'users', user.uid, 'activeSession', 'current'), payload);
    },
    [user]
  );

  const pauseActiveSession = useCallback(async () => {
    if (!user || !db || !activeSession || activeSession.pausedAt) return;
    const pausedAt = new Date().toISOString();
    setActiveSession({ ...activeSession, pausedAt });
    await updateDoc(doc(db, 'users', user.uid, 'activeSession', 'current'), { pausedAt });
  }, [user, activeSession]);

  const resumeActiveSession = useCallback(async () => {
    if (!user || !db || !activeSession || !activeSession.pausedAt) return;
    const pausedMs = Date.parse(activeSession.pausedAt);
    const addSec = Number.isNaN(pausedMs) ? 0 : Math.max(0, (Date.now() - pausedMs) / 1000);
    const pausedTotalSec = activeSession.pausedTotalSec + addSec;
    setActiveSession({ ...activeSession, pausedAt: null, pausedTotalSec });
    await updateDoc(doc(db, 'users', user.uid, 'activeSession', 'current'), {
      pausedAt: null,
      pausedTotalSec,
    });
  }, [user, activeSession]);

  const discardActiveSession = useCallback(async () => {
    if (!user || !db) return;
    setActiveSession(null);
    notifiedBlockRef.current = null;
    await deleteDoc(doc(db, 'users', user.uid, 'activeSession', 'current'));
  }, [user]);

  const finishActiveSession = useCallback(
    async (options?: { note?: string; createRevisionTopic?: boolean; topicTitle?: string }) => {
      if (!user || !db || !activeSession) return;
      const finishNow = Date.now();
      const durationSec = Math.max(0, Math.round(getElapsedSeconds(activeSession, finishNow)));
      const endedAt = getBlockEndedAtIso(activeSession, finishNow);
      const localDate = toLocalDateString(new Date(activeSession.startedAt));
      const sessionId = makeId();

      const batch = writeBatch(db);
      const noteText = options?.note?.trim() || options?.topicTitle?.trim() || '';
      const sessionPayload: Omit<StudySession, 'id'> = {
        subjectId: activeSession.subjectId,
        startedAt: activeSession.startedAt,
        endedAt,
        durationSec,
        localDate,
        mode: activeSession.mode,
        ...(noteText ? { note: noteText } : {}),
      };
      batch.set(doc(db, 'users', user.uid, 'sessions', sessionId), sessionPayload);

      if (options?.createRevisionTopic && (options.topicTitle?.trim() || options.note?.trim())) {
        const title = (options.topicTitle || options.note || '').trim();
        const topicId = makeId();
        const fields = createRevisionTopicFields(localDate);
        batch.set(doc(db, 'users', user.uid, 'revisionTopics', topicId), {
          subjectId: activeSession.subjectId,
          title,
          studiedOn: localDate,
          stepIndex: fields.stepIndex,
          nextDueOn: fields.nextDueOn,
          history: [],
          createdAt: new Date().toISOString(),
        });
      }

      batch.delete(doc(db, 'users', user.uid, 'activeSession', 'current'));
      setActiveSession(null);
      notifiedBlockRef.current = null;
      await batch.commit();
      setAnnouncement('Session logged.');
    },
    [user, activeSession]
  );

  const addRevisionTopic = useCallback(
    async (input: { subjectId: string; title: string; studiedOn: string }) => {
      if (!user || !db) return;
      const id = makeId();
      const fields = createRevisionTopicFields(input.studiedOn);
      await setDoc(doc(db, 'users', user.uid, 'revisionTopics', id), {
        subjectId: input.subjectId,
        title: input.title.trim(),
        studiedOn: input.studiedOn,
        stepIndex: fields.stepIndex,
        nextDueOn: fields.nextDueOn,
        history: [],
        createdAt: new Date().toISOString(),
      });
    },
    [user]
  );

  const updateRevisionTopic = useCallback(
    async (
      id: string,
      patch: Partial<Pick<RevisionTopic, 'title' | 'subjectId' | 'studiedOn' | 'nextDueOn' | 'stepIndex' | 'history'>>
    ) => {
      if (!user || !db) return;
      await updateDoc(doc(db, 'users', user.uid, 'revisionTopics', id), patch);
    },
    [user]
  );

  const markTopicRevised = useCallback(
    async (id: string) => {
      if (!user || !db) return;
      const topic = revisionTopics.find((t) => t.id === id);
      if (!topic) return;
      const updated = advanceRevisionTopic(topic, todayStr);
      await updateDoc(doc(db, 'users', user.uid, 'revisionTopics', id), updated);
      setAnnouncement(`Marked "${topic.title}" revised.`);
    },
    [user, revisionTopics, todayStr]
  );

  const deleteRevisionTopic = useCallback(
    async (id: string) => {
      if (!user || !db) return;
      await deleteDoc(doc(db, 'users', user.uid, 'revisionTopics', id));
    },
    [user]
  );

  const addWrittenGoal = useCallback(
    async (input: { period: GoalPeriod; periodKey: string; title: string; description?: string; subjectId: string | null }) => {
      if (!user || !db) return;
      const id = makeId();
      const desc = input.description?.trim();
      await setDoc(doc(db, 'users', user.uid, 'writtenGoals', id), {
        period: input.period,
        periodKey: input.periodKey,
        title: input.title.trim(),
        ...(desc ? { description: desc } : {}),
        subjectId: input.subjectId || null,
        completed: false,
        completedAt: null,
        createdAt: new Date().toISOString(),
      });
    },
    [user]
  );

  const updateWrittenGoal = useCallback(
    async (
      id: string,
      patch: Partial<Pick<WrittenGoal, 'title' | 'description' | 'subjectId' | 'period' | 'periodKey' | 'completed' | 'completedAt'>>
    ) => {
      if (!user || !db) return;
      await updateDoc(doc(db, 'users', user.uid, 'writtenGoals', id), patch);
    },
    [user]
  );

  const toggleWrittenGoal = useCallback(
    async (id: string) => {
      if (!user || !db) return;
      const goal = writtenGoals.find((g) => g.id === id);
      if (!goal) return;
      const nextCompleted = !goal.completed;
      await updateDoc(doc(db, 'users', user.uid, 'writtenGoals', id), {
        completed: nextCompleted,
        completedAt: nextCompleted ? new Date().toISOString() : null,
      });
      setAnnouncement(nextCompleted ? `Completed "${goal.title}".` : `Reopened "${goal.title}".`);
    },
    [user, writtenGoals]
  );

  const deleteWrittenGoal = useCallback(
    async (id: string) => {
      if (!user || !db) return;
      await deleteDoc(doc(db, 'users', user.uid, 'writtenGoals', id));
    },
    [user]
  );

  const loadSampleData = useCallback(async () => {
    if (!user || !db || !isEmptyAccount) return;
    const sample = buildSampleDataset(todayStr);
    const batch = writeBatch(db);
    for (const subj of sample.subjects) {
      const { id, ...rest } = subj;
      batch.set(doc(db, 'users', user.uid, 'subjects', id), rest);
    }
    for (const sess of sample.sessions) {
      const { id, ...rest } = sess;
      batch.set(doc(db, 'users', user.uid, 'sessions', id), rest);
    }
    for (const topic of sample.revisionTopics) {
      const { id, ...rest } = topic;
      batch.set(doc(db, 'users', user.uid, 'revisionTopics', id), rest);
    }
    for (const goal of sample.writtenGoals) {
      const { id, ...rest } = goal;
      batch.set(doc(db, 'users', user.uid, 'writtenGoals', id), rest);
    }
    await batch.commit();
    setAnnouncement('Sample study data loaded.');
  }, [user, isEmptyAccount, todayStr]);

  const exportAllData = useCallback(() => {
    return JSON.stringify(
      {
        app: 'Eternity',
        exportedAt: new Date().toISOString(),
        profile,
        subjects,
        sessions,
        revisionTopics,
        writtenGoals,
      },
      null,
      2
    );
  }, [profile, subjects, sessions, revisionTopics, writtenGoals]);

  const deleteAllUserData = useCallback(async () => {
    if (!user || !db) return;
    const uid = user.uid;
    const subcols = ['subjects', 'sessions', 'activeSession', 'revisionTopics', 'writtenGoals'] as const;
    const batch = writeBatch(db);
    for (const colName of subcols) {
      const snap = await getDocs(collection(db, 'users', uid, colName));
      snap.forEach((d) => batch.delete(d.ref));
    }
    batch.delete(doc(db, 'users', uid));
    await batch.commit();
  }, [user]);

  const value: DataContextValue = {
    profile,
    subjects,
    activeSubjects,
    archivedSubjects,
    sessions,
    activeSession,
    revisionTopics,
    writtenGoals,
    loading,
    error,
    isOffline,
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

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
