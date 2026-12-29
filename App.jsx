import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Check, Plus, Trash2, Archive, RotateCcw, Calendar, Clock, Target,
  BarChart3, Settings, Sun, Moon, ChevronLeft, ChevronRight, Play, Pause,
  Square, Flame, Download, Upload, LogOut, Keyboard, X, ArrowUp, ArrowDown,
  Coffee, CheckCircle2, Circle, Edit3, Save, PanelLeftClose, PanelLeftOpen
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  Tooltip, CartesianGrid, Legend
} from 'recharts';
import {
  isFirebaseConfigured, auth, db, googleProvider,
  signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, onAuthStateChanged, doc, getDoc, setDoc, collection, getDocs
} from './firebase';

const pad = (n) => String(n).padStart(2, '0');
const toDateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toMonthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const parseDateKey = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const daysInMonth = (year, monthIndex) => new Date(year, monthIndex + 1, 0).getDate();
const uidGen = () => Math.random().toString(36).slice(2, 10);

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS_TIMELINE = Array.from({ length: 19 }, (_, i) => i + 5);
const FLEX_BUCKETS = ['Morning', 'Afternoon', 'Evening', 'Anytime'];

const DEFAULT_HABITS = [
  {
    id: 'h_deepwork',
    name: 'Deep Work',
    mode: 'hours',
    targetHours: 2,
    scheduleType: 'daily',
    daysOfWeek: [1, 2, 3, 4, 5],
    flexDaysPerWeek: 5,
    category: 'Focus',
    priority: 'High',
    archived: false,
    createdAt: toDateKey(new Date()),
  },
  {
    id: 'h_exercise',
    name: 'Strength / Movement',
    mode: 'binary',
    targetHours: 1,
    scheduleType: 'days',
    daysOfWeek: [1, 2, 3, 4, 5, 6],
    flexDaysPerWeek: 5,
    category: 'Health',
    priority: 'High',
    archived: false,
    createdAt: toDateKey(new Date()),
  },
  {
    id: 'h_reading',
    name: 'Reading',
    mode: 'hours',
    targetHours: 0.5,
    scheduleType: 'daily',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    flexDaysPerWeek: 7,
    category: 'Mind',
    priority: 'Medium',
    archived: false,
    createdAt: toDateKey(new Date()),
  },
];

const DEFAULT_SETTINGS = {
  theme: 'dark',
  defaultScheduleMode: 'blocked',
  weekStart: 'monday',
};

const isHabitScheduledOnDate = (habit, dateKey) => {
  if (habit.archived) return false;
  if (habit.scheduleType === 'days') {
    const dow = parseDateKey(dateKey).getDay();
    return (habit.daysOfWeek || []).includes(dow);
  }
  return true;
};

const isHabitDoneForDay = (habit, logEntry) => {
  if (!logEntry || logEntry.rest) return false;
  if (habit.mode === 'hours') {
    return (Number(logEntry.hours) || 0) >= (Number(habit.targetHours) || 0.25);
  }
  return Boolean(logEntry.completed);
};

const computeDayStats = (habits, dayData = {}, dateKey) => {
  const activeHabits = habits.filter((h) => !h.archived && isHabitScheduledOnDate(h, dateKey));
  if (dayData.globalRest) {
    return { pct: 100, hours: 0, completed: 0, total: 0, rest: true, notePreview: (dayData.note || '').slice(0, 80), habitHours: {} };
  }
  let total = 0;
  let completed = 0;
  let hours = 0;
  const habitHours = {};

  activeHabits.forEach((h) => {
    const entry = dayData.habits?.[h.id];
    if (entry?.rest) return;
    total += 1;
    if (isHabitDoneForDay(h, entry)) completed += 1;
    if (h.mode === 'hours' && entry?.hours) {
      const val = Number(entry.hours) || 0;
      hours += val;
      habitHours[h.id] = val;
    }
  });

  Object.entries(dayData.habits || {}).forEach(([hid, entry]) => {
    if (!habitHours[hid] && entry?.hours) {
      const val = Number(entry.hours) || 0;
      hours += val;
      habitHours[hid] = val;
    }
  });

  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
  return {
    pct,
    hours: Math.round(hours * 100) / 100,
    completed,
    total,
    rest: false,
    notePreview: (dayData.note || '').slice(0, 80),
    habitHours,
  };
};

const localStore = {
  get: (key, fallback = null) => {
    try {
      const raw = localStorage.getItem(`eternity_${key}`);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  set: (key, value) => {
    try {
      localStorage.setItem(`eternity_${key}`, JSON.stringify(value));
    } catch (e) {
      console.error('LocalStorage write failed:', e);
    }
  },
};

function AuthScreen({ onDemoLogin }) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isFirebaseConfigured) return onDemoLogin();
    setError('');
    setLoading(true);
    try {
      if (isSignUp) {
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err) {
      setError(err.message.replace('Firebase: ', ''));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    if (!isFirebaseConfigured) return onDemoLogin();
    setError('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(err.message.replace('Firebase: ', ''));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#000000] text-white flex items-center justify-center p-6">
      <div className="w-full max-w-sm border border-zinc-800 bg-[#0A0A0A] p-8">
        <div className="mb-8">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-zinc-400">
            <span className="w-2 h-2 bg-white inline-block" />
            ETERNITY OS
          </div>
          <h1 className="text-2xl font-semibold tracking-tight mt-3">
            {isSignUp ? 'Create your archive' : 'Sign in to continue'}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Multi-year habit, goal, and schedule tracking on Firebase Spark.
          </p>
        </div>

        {!isFirebaseConfigured && (
          <div className="mb-5 p-3 border border-amber-500/40 bg-amber-500/10 text-amber-200 text-xs">
            Firebase env vars not detected. You can run in full <strong>Local Mode</strong> right now, or add <code className="font-mono">.env</code> keys for cloud sync.
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 border border-red-500/40 bg-red-500/10 text-red-300 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Email</label>
            <input
              type="email"
              required={isFirebaseConfigured}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="w-full bg-[#121212] border border-zinc-800 px-3 py-2 text-sm focus:outline-none focus:border-white"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Password</label>
            <input
              type="password"
              required={isFirebaseConfigured}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-[#121212] border border-zinc-800 px-3 py-2 text-sm focus:outline-none focus:border-white"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-white text-black font-medium text-sm py-2.5 hover:bg-zinc-200 transition disabled:opacity-50"
          >
            {loading ? 'Authenticating...' : isSignUp ? 'Create Account' : 'Sign In'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px bg-zinc-800 flex-1" />
          <span className="text-[11px] font-mono text-zinc-500 uppercase">or</span>
          <div className="h-px bg-zinc-800 flex-1" />
        </div>

        <button
          onClick={handleGoogle}
          disabled={loading}
          className="w-full border border-zinc-800 bg-[#121212] hover:border-zinc-500 text-sm py-2.5 transition"
        >
          Continue with Google
        </button>

        {!isFirebaseConfigured && (
          <button
            onClick={onDemoLogin}
            className="w-full mt-3 border border-zinc-700 text-zinc-300 hover:text-white text-xs py-2 font-mono transition"
          >
            Enter Local Offline Mode →
          </button>
        )}

        <p className="text-xs text-zinc-500 mt-6 text-center">
          {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
          <button
            type="button"
            onClick={() => setIsSignUp(!isSignUp)}
            className="text-white underline underline-offset-4"
          >
            {isSignUp ? 'Sign in' : 'Sign up'}
          </button>
        </p>
      </div>
    </div>
  );
}

function FocusTimer({ habits, onLogTime, timerExternalToggle }) {
  const hourHabits = habits.filter((h) => !h.archived && h.mode === 'hours');
  const [preset, setPreset] = useState('25');
  const [seconds, setSeconds] = useState(25 * 60);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [targetHabitId, setTargetHabitId] = useState(hourHabits[0]?.id || '');

  useEffect(() => {
    if (!targetHabitId && hourHabits[0]) setTargetHabitId(hourHabits[0].id);
  }, [hourHabits, targetHabitId]);

  useEffect(() => {
    if (timerExternalToggle > 0) setRunning((r) => !r);
  }, [timerExternalToggle]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setElapsed((e) => e + 1);
      if (preset !== 'stopwatch') {
        setSeconds((s) => {
          if (s <= 1) {
            setRunning(false);
            return 0;
          }
          return s - 1;
        });
      }
    }, 1000);
    return () => clearInterval(id);
  }, [running, preset]);

  const switchPreset = (p) => {
    setRunning(false);
    setPreset(p);
    setElapsed(0);
    setSeconds(p === '25' ? 25 * 60 : p === '50' ? 50 * 60 : 0);
  };

  const displaySec = preset === 'stopwatch' ? elapsed : seconds;
  const mins = Math.floor(displaySec / 60);
  const secs = displaySec % 60;

  const handleLog = () => {
    if (!targetHabitId || elapsed < 60) return;
    const addedHours = Math.round((elapsed / 3600) * 100) / 100;
    onLogTime(targetHabitId, addedHours);
    setElapsed(0);
    setRunning(false);
    setSeconds(preset === '25' ? 25 * 60 : preset === '50' ? 50 * 60 : 0);
  };

  return (
    <div className="border bg-zinc-50 dark:bg-[#0A0A0A] p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-mono uppercase tracking-wider text-zinc-500">Focus Timer</span>
        <div className="flex gap-1">
          {[
            { id: '25', label: '25/5' },
            { id: '50', label: '50/10' },
            { id: 'stopwatch', label: '∞' },
          ].map((p) => (
            <button
              key={p.id}
              onClick={() => switchPreset(p.id)}
              className={`px-2 py-0.5 text-[11px] font-mono border transition ${
                preset === p.id
                  ? 'bg-black text-white dark:bg-white dark:text-black border-transparent'
                  : 'text-zinc-500 hover:text-black dark:hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="text-4xl font-mono font-semibold tracking-tight text-center py-3">
        {pad(mins)}:{pad(secs)}
      </div>

      <div className="flex items-center justify-center gap-2 mb-3">
        <button
          onClick={() => setRunning(!running)}
          className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-black text-white dark:bg-white dark:text-black hover:opacity-85 transition"
        >
          {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {running ? 'Pause' : 'Start'}
        </button>
        <button
          onClick={() => switchPreset(preset)}
          className="p-1.5 border text-zinc-500 hover:text-black dark:hover:text-white transition"
          title="Reset"
        >
          <Square className="w-3.5 h-3.5" />
        </button>
      </div>

      {hourHabits.length > 0 && (
        <div className="pt-3 border-t flex items-center gap-2">
          <select
            value={targetHabitId}
            onChange={(e) => setTargetHabitId(e.target.value)}
            className="flex-1 bg-transparent border px-2 py-1 text-xs focus:outline-none"
          >
            {hourHabits.map((h) => (
              <option key={h.id} value={h.id} className="bg-white dark:bg-[#121212]">
                {h.name}
              </option>
            ))}
          </select>
          <button
            onClick={handleLog}
            disabled={elapsed < 60}
            className="px-2.5 py-1 text-xs font-mono border hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition disabled:opacity-30"
          >
            +Log ({Math.floor(elapsed / 60)}m)
          </button>
        </div>
      )}
    </div>
  );
}

function HabitModal({ habit, onSave, onClose }) {
  const [form, setForm] = useState(
    habit || {
      id: `h_${uidGen()}`,
      name: '',
      mode: 'binary',
      targetHours: 1,
      scheduleType: 'daily',
      daysOfWeek: [1, 2, 3, 4, 5],
      flexDaysPerWeek: 5,
      category: 'General',
      priority: 'Medium',
      archived: false,
      createdAt: toDateKey(new Date()),
    }
  );

  const toggleDay = (d) => {
    const exists = form.daysOfWeek.includes(d);
    setForm({
      ...form,
      daysOfWeek: exists ? form.daysOfWeek.filter((x) => x !== d) : [...form.daysOfWeek, d],
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    onSave({ ...form, name: form.name.trim(), targetHours: Number(form.targetHours) || 1 });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#0A0A0A] border p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold">{habit ? 'Edit Habit' : 'New Habit'}</h2>
          <button onClick={onClose} className="text-zinc-500 hover:text-black dark:hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs text-zinc-500 mb-1">Habit Name</label>
            <input
              autoFocus
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., Deep Work, Meditation, Coding"
              className="w-full bg-transparent border px-3 py-2 focus:outline-none focus:border-black dark:focus:border-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Tracking Mode</label>
              <select
                value={form.mode}
                onChange={(e) => setForm({ ...form, mode: e.target.value })}
                className="w-full bg-white dark:bg-[#121212] border px-2.5 py-2 text-xs"
              >
                <option value="binary">Binary Checkbox</option>
                <option value="hours">Duration / Hours</option>
              </select>
            </div>
            {form.mode === 'hours' && (
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Daily Target (hrs)</label>
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  max="24"
                  value={form.targetHours}
                  onChange={(e) => setForm({ ...form, targetHours: e.target.value })}
                  className="w-full bg-transparent border px-3 py-1.5 font-mono text-xs"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs text-zinc-500 mb-1">Frequency</label>
            <div className="grid grid-cols-3 gap-2 mb-2">
              {[
                { id: 'daily', label: 'Daily' },
                { id: 'days', label: 'Specific Days' },
                { id: 'flexible', label: 'X Days / Wk' },
              ].map((s) => (
                <button
                  type="button"
                  key={s.id}
                  onClick={() => setForm({ ...form, scheduleType: s.id })}
                  className={`py-1.5 text-xs border ${
                    form.scheduleType === s.id
                      ? 'bg-black text-white dark:bg-white dark:text-black border-transparent'
                      : 'text-zinc-500'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {form.scheduleType === 'days' && (
              <div className="flex gap-1 mt-2">
                {WEEKDAYS.map((day, idx) => (
                  <button
                    type="button"
                    key={day}
                    onClick={() => toggleDay(idx)}
                    className={`flex-1 py-1 text-[11px] font-mono border ${
                      form.daysOfWeek.includes(idx)
                        ? 'bg-black text-white dark:bg-white dark:text-black border-transparent'
                        : 'text-zinc-500'
                    }`}
                  >
                    {day[0]}
                  </button>
                ))}
              </div>
            )}

            {form.scheduleType === 'flexible' && (
              <div className="flex items-center gap-2 mt-2">
                <input
                  type="number"
                  min="1"
                  max="7"
                  value={form.flexDaysPerWeek}
                  onChange={(e) => setForm({ ...form, flexDaysPerWeek: Number(e.target.value) })}
                  className="w-16 bg-transparent border px-2 py-1 font-mono text-xs"
                />
                <span className="text-xs text-zinc-500">days per week</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Category</label>
              <input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="Focus, Health..."
                className="w-full bg-transparent border px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full bg-white dark:bg-[#121212] border px-2.5 py-1.5 text-xs"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs border">
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-black text-white dark:bg-white dark:text-black"
            >
              Save Habit
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function TodayView({
  selectedDate, setSelectedDate, habits, dayData, updateDayData,
  monthGoals, onOpenNewHabit, onScheduleHabit, timerExternalToggle,
}) {
  const activeHabits = habits.filter((h) => !h.archived && isHabitScheduledOnDate(h, selectedDate));
  const stats = useMemo(() => computeDayStats(habits, dayData, selectedDate), [habits, dayData, selectedDate]);

  const shiftDate = (delta) => {
    const d = parseDateKey(selectedDate);
    d.setDate(d.getDate() + delta);
    setSelectedDate(toDateKey(d));
  };

  const toggleBinary = (habitId) => {
    const curr = dayData.habits?.[habitId] || {};
    updateDayData(selectedDate, {
      ...dayData,
      habits: { ...(dayData.habits || {}), [habitId]: { ...curr, completed: !curr.completed, rest: false } },
    });
  };

  const setHabitHours = (habitId, hours) => {
    const val = Math.max(0, Math.min(24, Number(hours) || 0));
    const curr = dayData.habits?.[habitId] || {};
    updateDayData(selectedDate, {
      ...dayData,
      habits: { ...(dayData.habits || {}), [habitId]: { ...curr, hours: val, completed: val > 0, rest: false } },
    });
  };

  const addFocusHours = (habitId, addedHours) => {
    const currHours = Number(dayData.habits?.[habitId]?.hours) || 0;
    setHabitHours(habitId, Math.round((currHours + addedHours) * 100) / 100);
  };

  const toggleRest = (habitId) => {
    const curr = dayData.habits?.[habitId] || {};
    updateDayData(selectedDate, {
      ...dayData,
      habits: { ...(dayData.habits || {}), [habitId]: { ...curr, rest: !curr.rest } },
    });
  };

  const toggleGlobalRest = () => {
    updateDayData(selectedDate, { ...dayData, globalRest: !dayData.globalRest });
  };

  const activeGoals = [
    ...(monthGoals?.monthly || []).filter((g) => g.status === 'Active').slice(0, 3),
    ...Object.values(monthGoals?.weekly || {}).flat().filter((g) => g.status === 'Active').slice(0, 2),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b">
        <div className="flex items-center gap-2">
          <button onClick={() => shiftDate(-1)} className="p-1.5 border hover:bg-zinc-100 dark:hover:bg-zinc-900">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="bg-transparent border px-3 py-1 font-mono text-sm focus:outline-none"
          />
          <button onClick={() => shiftDate(1)} className="p-1.5 border hover:bg-zinc-100 dark:hover:bg-zinc-900">
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => setSelectedDate(toDateKey(new Date()))}
            className="px-3 py-1 text-xs font-mono border hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
          >
            Today
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={toggleGlobalRest}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs border transition ${
              dayData.globalRest
                ? 'bg-amber-500/20 border-amber-500 text-amber-400'
                : 'text-zinc-500 hover:text-black dark:hover:text-white'
            }`}
          >
            <Coffee className="w-3.5 h-3.5" />
            {dayData.globalRest ? 'Rest Day Active' : 'Mark Rest Day'}
          </button>
          <button
            onClick={onOpenNewHabit}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-black text-white dark:bg-white dark:text-black"
          >
            <Plus className="w-3.5 h-3.5" /> New Habit
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="border p-4 bg-zinc-50 dark:bg-[#0A0A0A]">
          <div className="text-[11px] font-mono uppercase text-zinc-500">Completion</div>
          <div className="text-2xl font-mono font-semibold mt-1">{stats.pct}%</div>
        </div>
        <div className="border p-4 bg-zinc-50 dark:bg-[#0A0A0A]">
          <div className="text-[11px] font-mono uppercase text-zinc-500">Habits Done</div>
          <div className="text-2xl font-mono font-semibold mt-1">
            {stats.completed}<span className="text-zinc-500 text-base">/{stats.total}</span>
          </div>
        </div>
        <div className="border p-4 bg-zinc-50 dark:bg-[#0A0A0A]">
          <div className="text-[11px] font-mono uppercase text-zinc-500">Hours Logged</div>
          <div className="text-2xl font-mono font-semibold mt-1">{stats.hours}h</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="border bg-white dark:bg-[#0A0A0A]">
            <div className="px-4 py-3 border-b flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider text-zinc-500">
                Scheduled Habits ({activeHabits.length})
              </span>
              {dayData.globalRest && <span className="text-xs font-mono text-amber-400">Streak-safe global rest</span>}
            </div>

            {activeHabits.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500">
                No habits scheduled for this day. Click <strong>New Habit</strong> to begin.
              </div>
            ) : (
              <div className="divide-y">
                {activeHabits.map((h) => {
                  const entry = dayData.habits?.[h.id] || {};
                  const done = isHabitDoneForDay(h, entry);
                  const hours = Number(entry.hours) || 0;
                  const maxSlider = Math.max(h.targetHours * 2, 4);

                  return (
                    <div
                      key={h.id}
                      className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                        entry.rest || dayData.globalRest ? 'opacity-50' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {h.mode === 'binary' ? (
                          <button
                            onClick={() => toggleBinary(h.id)}
                            className={`mt-0.5 w-5 h-5 border flex items-center justify-center transition ${
                              done
                                ? 'bg-black text-white dark:bg-white dark:text-black border-transparent'
                                : 'hover:border-black dark:hover:border-white'
                            }`}
                          >
                            {done && <Check className="w-3.5 h-3.5" />}
                          </button>
                        ) : (
                          <div
                            className={`mt-0.5 w-5 h-5 border flex items-center justify-center font-mono text-[10px] ${
                              done ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'text-zinc-500'
                            }`}
                          >
                            {done ? '✓' : 'h'}
                          </div>
                        )}
                        <div>
                          <div className={`text-sm font-medium ${done ? 'line-through text-zinc-500' : ''}`}>
                            {h.name}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] font-mono text-zinc-500">
                            <span>{h.category}</span>
                            <span>•</span>
                            <span className={h.priority === 'High' ? 'text-red-400' : h.priority === 'Medium' ? 'text-amber-400' : ''}>
                              {h.priority}
                            </span>
                            {h.mode === 'hours' && <span>• Target {h.targetHours}h</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {h.mode === 'hours' && (
                          <div className="flex items-center gap-2">
                            <input
                              type="range"
                              min="0"
                              max={maxSlider}
                              step="0.25"
                              value={hours}
                              onChange={(e) => setHabitHours(h.id, e.target.value)}
                              className="w-24 sm:w-28"
                            />
                            <input
                              type="number"
                              step="0.25"
                              min="0"
                              max="24"
                              value={hours}
                              onChange={(e) => setHabitHours(h.id, e.target.value)}
                              className="w-16 bg-transparent border px-1.5 py-0.5 font-mono text-xs text-right"
                            />
                            <span className="text-xs font-mono text-zinc-500">h</span>
                          </div>
                        )}

                        <button
                          onClick={() => toggleRest(h.id)}
                          title="Streak-safe Rest / Skip"
                          className={`p-1.5 border text-xs transition ${
                            entry.rest ? 'border-amber-500 text-amber-400 bg-amber-500/10' : 'text-zinc-500 hover:text-black dark:hover:text-white'
                          }`}
                        >
                          <Coffee className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onScheduleHabit(h)}
                          title="Add to Daily Schedule"
                          className="p-1.5 border text-zinc-500 hover:text-black dark:hover:text-white transition"
                        >
                          <Clock className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border bg-white dark:bg-[#0A0A0A] p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono uppercase tracking-wider text-zinc-500">Daily Reflection</span>
              <span className="text-[11px] font-mono text-zinc-500">Auto-saved</span>
            </div>
            <textarea
              rows={4}
              value={dayData.note || ''}
              onChange={(e) => updateDayData(selectedDate, { ...dayData, note: e.target.value })}
              placeholder="Write your wins, friction points, or thoughts for today..."
              className="w-full bg-transparent text-sm focus:outline-none resize-y placeholder:text-zinc-500"
            />
          </div>
        </div>

        <div className="space-y-6">
          <FocusTimer habits={habits} onLogTime={addFocusHours} timerExternalToggle={timerExternalToggle} />

          <div className="border bg-zinc-50 dark:bg-[#0A0A0A] p-4">
            <div className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-3">Active Goals Glance</div>
            {activeGoals.length === 0 ? (
              <p className="text-xs text-zinc-500">No active monthly/weekly goals yet.</p>
            ) : (
              <div className="space-y-3">
                {activeGoals.map((g) => (
                  <div key={g.id} className="text-xs">
                    <div className="flex justify-between mb-1">
                      <span className="font-medium truncate pr-2">{g.title}</span>
                      <span className="font-mono text-zinc-500">{g.progress || 0}%</span>
                    </div>
                    <div className="h-1 bg-zinc-200 dark:bg-zinc-800 w-full">
                      <div className="h-full bg-black dark:bg-white transition-all" style={{ width: `${Math.min(100, g.progress || 0)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ScheduleView({
  selectedDate, setSelectedDate, dayData, updateDayData, defaultMode, templates, onSaveTemplate,
}) {
  const [mode, setMode] = useState(defaultMode || 'blocked');
  const [title, setTitle] = useState('');
  const [hour, setHour] = useState(9);
  const [duration, setDuration] = useState(1);
  const [bucket, setBucket] = useState('Morning');

  const schedule = dayData.schedule || { blocked: [], flexible: [] };
  const saveSchedule = (nextSchedule) => updateDayData(selectedDate, { ...dayData, schedule: nextSchedule });

  const addBlock = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (mode === 'blocked') {
      saveSchedule({
        ...schedule,
        blocked: [...(schedule.blocked || []), { id: uidGen(), title: title.trim(), startHour: Number(hour), duration: Number(duration), done: false }],
      });
    } else {
      saveSchedule({
        ...schedule,
        flexible: [...(schedule.flexible || []), { id: uidGen(), title: title.trim(), bucket, done: false }],
      });
    }
    setTitle('');
  };

  const toggleItem = (listKey, id) => {
    saveSchedule({
      ...schedule,
      [listKey]: (schedule[listKey] || []).map((item) => (item.id === id ? { ...item, done: !item.done } : item)),
    });
  };

  const deleteItem = (listKey, id) => {
    saveSchedule({ ...schedule, [listKey]: (schedule[listKey] || []).filter((item) => item.id !== id) });
  };

  const moveFlexItem = (id, dir) => {
    const list = [...(schedule.flexible || [])];
    const idx = list.findIndex((x) => x.id === id);
    const swap = idx + dir;
    if (idx < 0 || swap < 0 || swap >= list.length) return;
    [list[idx], list[swap]] = [list[swap], list[idx]];
    saveSchedule({ ...schedule, flexible: list });
  };

  const applyTemplate = (key) => {
    const tpl = templates?.[key];
    if (!tpl) return;
    saveSchedule({
      blocked: (tpl.blocked || []).map((b) => ({ ...b, id: uidGen(), done: false })),
      flexible: (tpl.flexible || []).map((f) => ({ ...f, id: uidGen(), done: false })),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-semibold">Daily Schedule</h1>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="bg-transparent border px-2.5 py-1 font-mono text-xs"
          />
        </div>

        <div className="flex border">
          <button
            onClick={() => setMode('blocked')}
            className={`px-3 py-1.5 text-xs font-mono ${mode === 'blocked' ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-zinc-500'}`}
          >
            Time-Blocked
          </button>
          <button
            onClick={() => setMode('flexible')}
            className={`px-3 py-1.5 text-xs font-mono ${mode === 'flexible' ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-zinc-500'}`}
          >
            Flexible
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-mono text-zinc-500">Templates:</span>
        {['weekday', 'weekend'].map((tpl) => (
          <div key={tpl} className="inline-flex border">
            <button onClick={() => applyTemplate(tpl)} className="px-2.5 py-1 capitalize hover:bg-zinc-100 dark:hover:bg-zinc-900">
              Load {tpl}
            </button>
            <button onClick={() => onSaveTemplate(tpl, schedule)} title={`Save as ${tpl}`} className="px-2 py-1 border-l text-zinc-500 hover:text-black dark:hover:text-white">
              <Save className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      <form onSubmit={addBlock} className="flex flex-wrap gap-2 border p-3 bg-zinc-50 dark:bg-[#0A0A0A]">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={mode === 'blocked' ? 'Add time block...' : 'Add flexible task...'}
          className="flex-1 min-w-[200px] bg-transparent border px-3 py-1.5 text-sm focus:outline-none"
        />
        {mode === 'blocked' ? (
          <>
            <select value={hour} onChange={(e) => setHour(Number(e.target.value))} className="bg-white dark:bg-[#121212] border px-2.5 py-1.5 font-mono text-xs">
              {HOURS_TIMELINE.map((h) => <option key={h} value={h}>{pad(h)}:00</option>)}
            </select>
            <select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="bg-white dark:bg-[#121212] border px-2.5 py-1.5 font-mono text-xs">
              {[0.5, 1, 1.5, 2, 3, 4].map((d) => <option key={d} value={d}>{d}h</option>)}
            </select>
          </>
        ) : (
          <select value={bucket} onChange={(e) => setBucket(e.target.value)} className="bg-white dark:bg-[#121212] border px-2.5 py-1.5 text-xs">
            {FLEX_BUCKETS.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        )}
        <button type="submit" className="px-4 py-1.5 text-xs font-medium bg-black text-white dark:bg-white dark:text-black">Add</button>
      </form>

      {mode === 'blocked' ? (
        <div className="border divide-y bg-white dark:bg-[#0A0A0A]">
          {HOURS_TIMELINE.map((h) => {
            const blocks = (schedule.blocked || []).filter((b) => b.startHour === h);
            return (
              <div key={h} className="flex min-h-[48px]">
                <div className="w-20 shrink-0 px-3 py-2 font-mono text-xs text-zinc-500 border-r">{pad(h)}:00</div>
                <div className="flex-1 p-1.5 space-y-1.5">
                  {blocks.map((b) => (
                    <div key={b.id} className="flex items-center justify-between border px-3 py-1.5 bg-zinc-50 dark:bg-[#121212]">
                      <div className="flex items-center gap-2.5">
                        <button onClick={() => toggleItem('blocked', b.id)}>
                          {b.done ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Circle className="w-4 h-4 text-zinc-500" />}
                        </button>
                        <span className={`text-sm ${b.done ? 'line-through text-zinc-500' : ''}`}>{b.title}</span>
                        <span className="font-mono text-[11px] text-zinc-500">({b.duration}h)</span>
                      </div>
                      <button onClick={() => deleteItem('blocked', b.id)} className="text-zinc-500 hover:text-red-400">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {FLEX_BUCKETS.map((b) => {
            const items = (schedule.flexible || []).filter((x) => x.bucket === b);
            return (
              <div key={b} className="border bg-white dark:bg-[#0A0A0A]">
                <div className="px-4 py-2.5 border-b font-mono text-xs uppercase text-zinc-500 flex justify-between">
                  <span>{b}</span><span>{items.length}</span>
                </div>
                <div className="divide-y">
                  {items.length === 0 ? (
                    <div className="p-4 text-xs text-zinc-500">No tasks in {b.toLowerCase()}.</div>
                  ) : (
                    items.map((item) => (
                      <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <button onClick={() => toggleItem('flexible', item.id)}>
                            {item.done ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Circle className="w-4 h-4 text-zinc-500" />}
                          </button>
                          <span className={`text-sm ${item.done ? 'line-through text-zinc-500' : ''}`}>{item.title}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button onClick={() => moveFlexItem(item.id, -1)} className="p-1 text-zinc-500 hover:text-white"><ArrowUp className="w-3 h-3" /></button>
                          <button onClick={() => moveFlexItem(item.id, 1)} className="p-1 text-zinc-500 hover:text-white"><ArrowDown className="w-3 h-3" /></button>
                          <button onClick={() => deleteItem('flexible', item.id)} className="p-1 text-zinc-500 hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MonthView({ viewMonth, setViewMonth, habits, monthLogs, updateDayData, monthGoals }) {
  const [year, month] = viewMonth.split('-').map(Number);
  const totalDays = daysInMonth(year, month - 1);
  const dayNumbers = Array.from({ length: totalDays }, (_, i) => i + 1);
  const visibleHabits = habits.filter((h) => !h.archived);
  const [editingCell, setEditingCell] = useState(null);

  const shiftMonth = (delta) => setViewMonth(toMonthKey(new Date(year, month - 1 + delta, 1)));

  const handleCellClick = (habit, dayNum) => {
    const dayStr = pad(dayNum);
    const dateKey = `${viewMonth}-${dayStr}`;
    const dayData = monthLogs?.days?.[dayStr] || {};
    const entry = dayData.habits?.[habit.id] || {};
    if (habit.mode === 'binary') {
      updateDayData(dateKey, {
        ...dayData,
        habits: { ...(dayData.habits || {}), [habit.id]: { ...entry, completed: !entry.completed, rest: false } },
      });
    } else {
      setEditingCell({ habitId: habit.id, dayStr, dateKey, value: entry.hours || 0 });
    }
  };

  const saveHourCell = () => {
    if (!editingCell) return;
    const { habitId, dayStr, dateKey, value } = editingCell;
    const dayData = monthLogs?.days?.[dayStr] || {};
    const entry = dayData.habits?.[habitId] || {};
    const num = Math.max(0, Math.min(24, Number(value) || 0));
    updateDayData(dateKey, {
      ...dayData,
      habits: { ...(dayData.habits || {}), [habitId]: { ...entry, hours: num, completed: num > 0, rest: false } },
    });
    setEditingCell(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between pb-4 border-b">
        <div className="flex items-center gap-3">
          <button onClick={() => shiftMonth(-1)} className="p-1.5 border hover:bg-zinc-100 dark:hover:bg-zinc-900"><ChevronLeft className="w-4 h-4" /></button>
          <h1 className="text-lg font-semibold font-mono">{MONTH_NAMES[month - 1]} {year}</h1>
          <button onClick={() => shiftMonth(1)} className="p-1.5 border hover:bg-zinc-100 dark:hover:bg-zinc-900"><ChevronRight className="w-4 h-4" /></button>
        </div>
        <span className="text-xs font-mono text-zinc-500">Click cells to toggle / edit hours</span>
      </div>

      <div className="border overflow-x-auto bg-white dark:bg-[#0A0A0A]">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b bg-zinc-50 dark:bg-[#121212]">
              <th className="text-left p-3 font-mono font-medium sticky left-0 bg-zinc-50 dark:bg-[#121212] min-w-[160px] border-r">Habit</th>
              {dayNumbers.map((d) => <th key={d} className="p-1.5 font-mono font-normal text-zinc-500 min-w-[28px] text-center">{d}</th>)}
              <th className="p-2 font-mono font-medium text-right min-w-[60px] border-l">Rate</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {visibleHabits.map((h) => {
              let doneCount = 0;
              let totalHours = 0;
              return (
                <tr key={h.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/40">
                  <td className="p-3 font-medium sticky left-0 bg-white dark:bg-[#0A0A0A] border-r truncate max-w-[180px]">
                    {h.name}
                    <span className="ml-1.5 text-[10px] font-mono text-zinc-500">{h.mode === 'hours' ? `${h.targetHours}h` : '✓'}</span>
                  </td>
                  {dayNumbers.map((d) => {
                    const dayStr = pad(d);
                    const dayData = monthLogs?.days?.[dayStr] || {};
                    const entry = dayData.habits?.[h.id];
                    const done = isHabitDoneForDay(h, entry);
                    const rest = entry?.rest || dayData.globalRest;
                    if (done) doneCount++;
                    if (entry?.hours) totalHours += Number(entry.hours);
                    return (
                      <td key={d} className="p-1 text-center">
                        <button
                          onClick={() => handleCellClick(h, d)}
                          className={`w-6 h-6 text-[10px] font-mono flex items-center justify-center border transition ${
                            rest
                              ? 'border-amber-500/40 text-amber-400 bg-amber-500/10'
                              : done
                              ? 'bg-black text-white dark:bg-white dark:text-black border-transparent'
                              : entry?.hours > 0
                              ? 'bg-zinc-200 dark:bg-zinc-800 border-zinc-400 dark:border-zinc-600'
                              : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-500'
                          }`}
                        >
                          {rest ? 'R' : h.mode === 'hours' ? (entry?.hours ? entry.hours : '') : done ? '✓' : ''}
                        </button>
                      </td>
                    );
                  })}
                  <td className="p-2 font-mono text-right border-l text-zinc-400">
                    {h.mode === 'hours' ? `${Math.round(totalHours * 10) / 10}h` : `${Math.round((doneCount / totalDays) * 100)}%`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editingCell && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0A0A0A] border p-5 w-72 space-y-3">
            <div className="text-xs font-mono text-zinc-500">Log hours for {editingCell.dateKey}</div>
            <input
              type="number"
              step="0.25"
              min="0"
              max="24"
              autoFocus
              value={editingCell.value}
              onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
              className="w-full bg-transparent border px-3 py-2 font-mono text-sm"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setEditingCell(null)} className="px-3 py-1 text-xs border">Cancel</button>
              <button onClick={saveHourCell} className="px-3 py-1 text-xs bg-black text-white dark:bg-white dark:text-black">Save</button>
            </div>
          </div>
        </div>
      )}

      <div className="border bg-zinc-50 dark:bg-[#0A0A0A] p-4">
        <h2 className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-3">{MONTH_NAMES[month - 1]} Goals Summary</h2>
        {(monthGoals?.monthly || []).length === 0 ? (
          <p className="text-xs text-zinc-500">No monthly goals set for this month. Add them in the Goals tab.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(monthGoals?.monthly || []).map((g) => (
              <div key={g.id} className="border bg-white dark:bg-[#121212] p-3 text-xs">
                <div className="flex justify-between font-medium mb-1.5">
                  <span>{g.title}</span><span className="font-mono">{g.progress || 0}%</span>
                </div>
                <div className="h-1 bg-zinc-200 dark:bg-zinc-800">
                  <div className="h-full bg-black dark:bg-white" style={{ width: `${g.progress || 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function GoalsView({ viewMonth, setViewMonth, habits, monthLogs, monthGoals, saveMonthGoals }) {
  const [scope, setScope] = useState('monthly');
  const [statusFilter, setStatusFilter] = useState('Active');
  const [title, setTitle] = useState('');
  const [type, setType] = useState('milestone');
  const [linkedHabitId, setLinkedHabitId] = useState(habits[0]?.id || '');
  const [targetVal, setTargetVal] = useState(20);
  const [priority, setPriority] = useState('Medium');

  const computeLinkedProgress = useCallback(
    (goal) => {
      if (goal.type === 'milestone') {
        const subs = goal.subtasks || [];
        if (subs.length === 0) return goal.progress || 0;
        return Math.round((subs.filter((s) => s.done).length / subs.length) * 100);
      }
      const days = Object.entries(monthLogs?.days || {});
      const scopedDays =
        scope === 'monthly'
          ? days
          : days.filter(([dStr]) => `W${Math.ceil(Number(dStr) / 7)}` === scope);

      if (goal.type === 'habit_hours') {
        const totalHrs = scopedDays.reduce((acc, [, data]) => acc + (Number(data.habits?.[goal.linkedHabitId]?.hours) || 0), 0);
        return Math.min(100, Math.round((totalHrs / (Number(goal.targetVal) || 1)) * 100));
      }
      if (goal.type === 'habit_consistency') {
        if (scopedDays.length === 0) return 0;
        const avgPct = scopedDays.reduce((acc, [dStr, data]) => acc + computeDayStats(habits, data, `${viewMonth}-${dStr}`).pct, 0) / scopedDays.length;
        return Math.min(100, Math.round((avgPct / (Number(goal.targetVal) || 100)) * 100));
      }
      return 0;
    },
    [monthLogs, habits, scope, viewMonth]
  );

  const currentList = scope === 'monthly' ? monthGoals?.monthly || [] : monthGoals?.weekly?.[scope] || [];

  const updateList = (nextList) => {
    const next = { monthly: monthGoals?.monthly || [], weekly: { ...(monthGoals?.weekly || {}) } };
    if (scope === 'monthly') next.monthly = nextList;
    else next.weekly[scope] = nextList;
    saveMonthGoals(next);
  };

  const addGoal = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    updateList([
      ...currentList,
      { id: uidGen(), title: title.trim(), type, linkedHabitId: type === 'habit_hours' ? linkedHabitId : null, targetVal: Number(targetVal) || 10, priority, status: 'Active', progress: 0, subtasks: [] },
    ]);
    setTitle('');
  };

  const addSubtask = (goalId, text) => {
    if (!text.trim()) return;
    updateList(currentList.map((g) => (g.id === goalId ? { ...g, subtasks: [...(g.subtasks || []), { id: uidGen(), text: text.trim(), done: false }] } : g)));
  };

  const toggleSubtask = (goalId, subId) => {
    updateList(
      currentList.map((g) => {
        if (g.id !== goalId) return g;
        const subs = (g.subtasks || []).map((s) => (s.id === subId ? { ...s, done: !s.done } : s));
        return { ...g, subtasks: subs, progress: subs.length ? Math.round((subs.filter((s) => s.done).length / subs.length) * 100) : 0 };
      })
    );
  };

  const setGoalStatus = (goalId, status) => updateList(currentList.map((g) => (g.id === goalId ? { ...g, status } : g)));
  const deleteGoal = (goalId) => updateList(currentList.filter((g) => g.id !== goalId));
  const filtered = currentList.filter((g) => statusFilter === 'All' || g.status === statusFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-semibold">Goals</h1>
          <input type="month" value={viewMonth} onChange={(e) => e.target.value && setViewMonth(e.target.value)} className="bg-transparent border px-2.5 py-1 font-mono text-xs" />
        </div>
        <div className="flex gap-1">
          {['Active', 'Completed', 'Archived'].map((st) => (
            <button key={st} onClick={() => setStatusFilter(st)} className={`px-3 py-1 text-xs border ${statusFilter === st ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-zinc-500'}`}>
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {['monthly', 'W1', 'W2', 'W3', 'W4', 'W5'].map((s) => (
          <button key={s} onClick={() => setScope(s)} className={`px-3 py-1.5 text-xs font-mono border uppercase ${scope === s ? 'bg-black text-white dark:bg-white dark:text-black border-transparent' : 'text-zinc-500'}`}>
            {s === 'monthly' ? 'Monthly Goals' : s}
          </button>
        ))}
      </div>

      <form onSubmit={addGoal} className="border p-4 bg-zinc-50 dark:bg-[#0A0A0A] grid grid-cols-1 md:grid-cols-6 gap-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Goal title (e.g., Log 40h Deep Work)" className="md:col-span-2 bg-transparent border px-3 py-1.5 text-sm focus:outline-none" />
        <select value={type} onChange={(e) => setType(e.target.value)} className="bg-white dark:bg-[#121212] border px-2 py-1.5 text-xs">
          <option value="milestone">Milestone Checklist</option>
          <option value="habit_hours">Habit-Linked (Hours)</option>
          <option value="habit_consistency">Habit-Linked (% Consistency)</option>
        </select>

        {type === 'habit_hours' ? (
          <select value={linkedHabitId} onChange={(e) => setLinkedHabitId(e.target.value)} className="bg-white dark:bg-[#121212] border px-2 py-1.5 text-xs">
            {habits.filter((h) => h.mode === 'hours').map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
        ) : (
          <select value={priority} onChange={(e) => setPriority(e.target.value)} className="bg-white dark:bg-[#121212] border px-2 py-1.5 text-xs">
            <option value="Low">Low Priority</option>
            <option value="Medium">Medium Priority</option>
            <option value="High">High Priority</option>
          </select>
        )}

        {type !== 'milestone' && (
          <input type="number" value={targetVal} onChange={(e) => setTargetVal(e.target.value)} placeholder={type === 'habit_hours' ? 'Target hrs' : 'Target %'} className="bg-transparent border px-2.5 py-1.5 font-mono text-xs" />
        )}

        <button type="submit" className="px-4 py-1.5 text-xs font-medium bg-black text-white dark:bg-white dark:text-black">Add Goal</button>
      </form>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="border p-8 text-center text-xs text-zinc-500">No {statusFilter.toLowerCase()} goals in {scope}.</div>
        ) : (
          filtered.map((g) => (
            <GoalCard key={g.id} goal={g} pct={computeLinkedProgress(g)} onAddSubtask={addSubtask} onToggleSubtask={toggleSubtask} onSetStatus={setGoalStatus} onDelete={deleteGoal} />
          ))
        )}
      </div>
    </div>
  );
}

function GoalCard({ goal, pct, onAddSubtask, onToggleSubtask, onSetStatus, onDelete }) {
  const [subText, setSubText] = useState('');
  return (
    <div className="border bg-white dark:bg-[#0A0A0A] p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm">{goal.title}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 border text-zinc-500">{goal.type === 'milestone' ? 'Checklist' : 'Auto-Linked'}</span>
          <span className={`text-[10px] font-mono ${goal.priority === 'High' ? 'text-red-400' : goal.priority === 'Medium' ? 'text-amber-400' : 'text-zinc-500'}`}>{goal.priority}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-semibold">{pct}%</span>
          <select value={goal.status} onChange={(e) => onSetStatus(goal.id, e.target.value)} className="bg-white dark:bg-[#121212] border px-2 py-0.5 text-[11px]">
            <option value="Active">Active</option>
            <option value="Completed">Completed</option>
            <option value="Archived">Archived</option>
          </select>
          <button onClick={() => onDelete(goal.id)} className="text-zinc-500 hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      <div className="h-1.5 bg-zinc-200 dark:bg-zinc-800 w-full">
        <div className="h-full bg-black dark:bg-white transition-all" style={{ width: `${pct}%` }} />
      </div>

      {goal.type === 'milestone' && (
        <div className="pt-2 space-y-2">
          {(goal.subtasks || []).map((s) => (
            <div key={s.id} className="flex items-center gap-2 text-xs">
              <button onClick={() => onToggleSubtask(goal.id, s.id)}>
                {s.done ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Circle className="w-3.5 h-3.5 text-zinc-500" />}
              </button>
              <span className={s.done ? 'line-through text-zinc-500' : ''}>{s.text}</span>
            </div>
          ))}
          <div className="flex gap-2 pt-1">
            <input
              value={subText}
              onChange={(e) => setSubText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onAddSubtask(goal.id, subText);
                  setSubText('');
                }
              }}
              placeholder="+ Add milestone step..."
              className="flex-1 bg-transparent border-b text-xs py-1 focus:outline-none"
            />
            <button onClick={() => { onAddSubtask(goal.id, subText); setSubText(''); }} className="text-xs font-mono text-zinc-500 hover:text-white">Add</button>
          </div>
        </div>
      )}
    </div>
  );
}

function ProgressView({ yearlyStatsMap, selectedYear, setSelectedYear, onInspectDate }) {
  const [range, setRange] = useState('year');
  const [hoveredDay, setHoveredDay] = useState(null);
  const currentYearData = yearlyStatsMap[selectedYear]?.days || {};

  const allDaysEntries = useMemo(() => {
    const entries = [];
    Object.values(yearlyStatsMap).forEach((yDoc) => {
      Object.entries(yDoc?.days || {}).forEach(([dateKey, stat]) => entries.push({ dateKey, ...stat }));
    });
    return entries.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [yearlyStatsMap]);

  const lifetimeStats = useMemo(() => {
    let totalHours = 0, totalCompletions = 0, longestStreak = 0, run = 0;
    allDaysEntries.forEach((d) => {
      totalHours += Number(d.hours) || 0;
      totalCompletions += Number(d.completed) || 0;
      if (d.pct >= 50 || d.rest) {
        run += 1;
        if (run > longestStreak) longestStreak = run;
      } else run = 0;
    });
    return { totalHours: Math.round(totalHours * 10) / 10, totalCompletions, longestStreak, currentStreak: run };
  }, [allDaysEntries]);

  const trendData = useMemo(() => {
    const today = parseDateKey(toDateKey(new Date()));
    return allDaysEntries
      .filter((d) => {
        if (range === 'all') return true;
        if (range === 'year') return d.dateKey.startsWith(String(selectedYear));
        if (range === 'month') return d.dateKey.startsWith(toMonthKey(today));
        const diff = (today - parseDateKey(d.dateKey)) / (1000 * 60 * 60 * 24);
        if (range === '7d') return diff >= 0 && diff < 7;
        if (range === '30d') return diff >= 0 && diff < 30;
        return true;
      })
      .map((d) => ({ date: d.dateKey.slice(5), fullDate: d.dateKey, pct: d.pct || 0, hours: d.hours || 0 }));
  }, [allDaysEntries, range, selectedYear]);

  const monthlyComparison = useMemo(() => {
    return MONTH_NAMES.map((mName, idx) => {
      const prefix = `${selectedYear}-${pad(idx + 1)}`;
      const days = Object.entries(currentYearData).filter(([k]) => k.startsWith(prefix));
      const avgPct = days.length ? Math.round(days.reduce((a, [, v]) => a + (v.pct || 0), 0) / days.length) : 0;
      const hours = Math.round(days.reduce((a, [, v]) => a + (v.hours || 0), 0) * 10) / 10;
      return { month: mName.slice(0, 3), avgPct, hours };
    });
  }, [currentYearData, selectedYear]);

  const heatmapDays = useMemo(() => {
    const list = [];
    const start = new Date(selectedYear, 0, 1);
    const end = new Date(selectedYear, 11, 31);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const key = toDateKey(d);
      list.push({ dateKey: key, stat: currentYearData[key] || null });
    }
    return list;
  }, [selectedYear, currentYearData]);

  const getHeatColor = (stat) => {
    if (!stat) return 'bg-zinc-100 dark:bg-zinc-900';
    if (stat.rest) return 'bg-amber-500/40';
    if (stat.pct >= 90) return 'bg-emerald-500';
    if (stat.pct >= 65) return 'bg-emerald-500/70';
    if (stat.pct >= 35) return 'bg-emerald-500/40';
    if (stat.pct > 0) return 'bg-emerald-500/20';
    return 'bg-zinc-200 dark:bg-zinc-800';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b">
        <div>
          <h1 className="text-lg font-semibold">Progress Report — Eternity</h1>
          <p className="text-xs text-zinc-500">Loaded in 1 Firestore read per year via yearlyStats aggregation.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {['7d', '30d', 'month', 'year', 'all'].map((r) => (
            <button key={r} onClick={() => setRange(r)} className={`px-2.5 py-1 text-xs font-mono uppercase border ${range === r ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-zinc-500'}`}>
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="border p-4 bg-zinc-50 dark:bg-[#0A0A0A]">
          <div className="text-[11px] font-mono uppercase text-zinc-500 flex items-center gap-1"><Flame className="w-3.5 h-3.5 text-amber-400" /> Current Streak</div>
          <div className="text-2xl font-mono font-semibold mt-1">{lifetimeStats.currentStreak}d</div>
        </div>
        <div className="border p-4 bg-zinc-50 dark:bg-[#0A0A0A]">
          <div className="text-[11px] font-mono uppercase text-zinc-500">All-Time Longest</div>
          <div className="text-2xl font-mono font-semibold mt-1">{lifetimeStats.longestStreak}d</div>
        </div>
        <div className="border p-4 bg-zinc-50 dark:bg-[#0A0A0A]">
          <div className="text-[11px] font-mono uppercase text-zinc-500">Lifetime Hours</div>
          <div className="text-2xl font-mono font-semibold mt-1">{lifetimeStats.totalHours}h</div>
        </div>
        <div className="border p-4 bg-zinc-50 dark:bg-[#0A0A0A]">
          <div className="text-[11px] font-mono uppercase text-zinc-500">Total Completions</div>
          <div className="text-2xl font-mono font-semibold mt-1">{lifetimeStats.totalCompletions}</div>
        </div>
      </div>

      <div className="border p-4 bg-white dark:bg-[#0A0A0A] space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-wider text-zinc-500">Yearly Contribution Heatmap ({selectedYear})</span>
          <div className="flex items-center gap-2">
            <button onClick={() => setSelectedYear(selectedYear - 1)} className="p-1 border"><ChevronLeft className="w-3.5 h-3.5" /></button>
            <span className="font-mono text-xs">{selectedYear}</span>
            <button onClick={() => setSelectedYear(selectedYear + 1)} className="p-1 border"><ChevronRight className="w-3.5 h-3.5" /></button>
          </div>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="grid grid-rows-7 grid-flow-col gap-1 w-max">
            {heatmapDays.map(({ dateKey, stat }) => (
              <button
                key={dateKey}
                onMouseEnter={() => setHoveredDay({ dateKey, stat })}
                onClick={() => onInspectDate(dateKey)}
                className={`w-3 h-3 rounded-[1px] ${getHeatColor(stat)} hover:ring-1 hover:ring-white`}
                title={`${dateKey}: ${stat ? `${stat.pct}% | ${stat.hours}h` : 'No data'}`}
              />
            ))}
          </div>
        </div>

        <div className="text-xs font-mono text-zinc-500 pt-2 border-t">
          {hoveredDay ? (
            <span>
              <strong>{hoveredDay.dateKey}</strong> —{' '}
              {hoveredDay.stat ? `${hoveredDay.stat.pct}% done • ${hoveredDay.stat.hours}h logged${hoveredDay.stat.notePreview ? ` • "${hoveredDay.stat.notePreview}"` : ''}` : 'No activity logged'}
            </span>
          ) : (
            <span>Hover any square for details • Click any square to inspect that day in Today View</span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border p-4 bg-white dark:bg-[#0A0A0A]">
          <div className="text-xs font-mono uppercase text-zinc-500 mb-4">Consistency % Trend</div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="date" stroke="#71717a" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#71717a" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0A0A0A', border: '1px solid #27272a', fontSize: 12 }} />
                <Area type="monotone" dataKey="pct" stroke="#10b981" fill="#10b981" fillOpacity={0.15} name="Consistency %" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="border p-4 bg-white dark:bg-[#0A0A0A]">
          <div className="text-xs font-mono uppercase text-zinc-500 mb-4">Month-over-Month ({selectedYear}) — Hours & Avg %</div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="month" stroke="#71717a" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0A0A0A', border: '1px solid #27272a', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="hours" fill="#ffffff" name="Hours Logged" />
                <Bar dataKey="avgPct" fill="#71717a" name="Avg Consistency %" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

function SettingsView({ settings, updateSettings, habits, saveHabits, onEditHabit, onExportJSON, onImportJSON, user, onSignOut }) {
  const fileRef = useRef(null);

  const moveHabit = (idx, dir) => {
    const next = [...habits];
    const swap = idx + dir;
    if (swap < 0 || swap >= next.length) return;
    [next[idx], next[swap]] = [next[swap], next[idx]];
    saveHabits(next);
  };

  const toggleArchive = (id) => saveHabits(habits.map((h) => (h.id === id ? { ...h, archived: !h.archived } : h)));
  const deleteHabit = (id) => {
    if (!window.confirm('Delete habit definition permanently? (Archiving preserves history)')) return;
    saveHabits(habits.filter((h) => h.id !== id));
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div className="pb-4 border-b"><h1 className="text-lg font-semibold">Settings & Data Ownership</h1></div>

      <div className="border bg-white dark:bg-[#0A0A0A] divide-y text-sm">
        <div className="p-4 flex items-center justify-between">
          <div>
            <div className="font-medium">Monochrome Theme</div>
            <div className="text-xs text-zinc-500">Obsidian Black dark mode or Crisp White light mode</div>
          </div>
          <button onClick={() => updateSettings({ ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' })} className="flex items-center gap-2 px-3 py-1.5 border text-xs font-mono">
            {settings.theme === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            {settings.theme === 'dark' ? 'Obsidian Dark' : 'Crisp Light'}
          </button>
        </div>

        <div className="p-4 flex items-center justify-between">
          <div>
            <div className="font-medium">Default Schedule Mode</div>
            <div className="text-xs text-zinc-500">Time-Blocked hourly timeline or Flexible buckets</div>
          </div>
          <select value={settings.defaultScheduleMode} onChange={(e) => updateSettings({ ...settings, defaultScheduleMode: e.target.value })} className="bg-white dark:bg-[#121212] border px-3 py-1.5 text-xs font-mono">
            <option value="blocked">Time-Blocked</option>
            <option value="flexible">Flexible</option>
          </select>
        </div>

        <div className="p-4 flex items-center justify-between">
          <div>
            <div className="font-medium">Week Start Day</div>
            <div className="text-xs text-zinc-500">Used for weekly calculations</div>
          </div>
          <select value={settings.weekStart} onChange={(e) => updateSettings({ ...settings, weekStart: e.target.value })} className="bg-white dark:bg-[#121212] border px-3 py-1.5 text-xs font-mono">
            <option value="monday">Monday</option>
            <option value="sunday">Sunday</option>
          </select>
        </div>
      </div>

      <div className="border bg-white dark:bg-[#0A0A0A]">
        <div className="px-4 py-3 border-b text-xs font-mono uppercase text-zinc-500">Habit Manager (Active & Archived)</div>
        <div className="divide-y">
          {habits.map((h, idx) => (
            <div key={h.id} className="px-4 py-3 flex items-center justify-between gap-2 text-sm">
              <div className={h.archived ? 'opacity-50' : ''}>
                <span className="font-medium">{h.name}</span>
                <span className="ml-2 text-xs font-mono text-zinc-500">[{h.mode === 'hours' ? `${h.targetHours}h` : 'Binary'}] {h.archived ? '(Archived)' : ''}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => moveHabit(idx, -1)} className="p-1 text-zinc-500 hover:text-white"><ArrowUp className="w-3.5 h-3.5" /></button>
                <button onClick={() => moveHabit(idx, 1)} className="p-1 text-zinc-500 hover:text-white"><ArrowDown className="w-3.5 h-3.5" /></button>
                <button onClick={() => onEditHabit(h)} className="p-1 text-zinc-500 hover:text-white"><Edit3 className="w-3.5 h-3.5" /></button>
                <button onClick={() => toggleArchive(h.id)} className="p-1 text-zinc-500 hover:text-amber-400">{h.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}</button>
                <button onClick={() => deleteHabit(h.id)} className="p-1 text-zinc-500 hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="border bg-white dark:bg-[#0A0A0A] p-4 space-y-3">
        <div className="text-xs font-mono uppercase text-zinc-500">Data Portability (JSON)</div>
        <div className="flex flex-wrap gap-3">
          <button onClick={onExportJSON} className="flex items-center gap-2 px-4 py-2 text-xs font-medium bg-black text-white dark:bg-white dark:text-black">
            <Download className="w-3.5 h-3.5" /> Export Full Archive (.json)
          </button>
          <button onClick={() => fileRef.current?.click()} className="flex items-center gap-2 px-4 py-2 text-xs border hover:bg-zinc-100 dark:hover:bg-zinc-900">
            <Upload className="w-3.5 h-3.5" /> Import / Restore JSON
          </button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={(e) => e.target.files?.[0] && onImportJSON(e.target.files[0])} />
        </div>
      </div>

      <div className="border bg-white dark:bg-[#0A0A0A] p-4 flex items-center justify-between">
        <div className="text-xs font-mono text-zinc-500">Signed in as <strong className="text-black dark:text-white">{user?.email || 'Local Offline User'}</strong></div>
        <button onClick={onSignOut} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-red-500/40 text-red-400 hover:bg-red-500/10">
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [localDemo, setLocalDemo] = useState(false);

  const [activeTab, setActiveTab] = useState('today');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedDate, setSelectedDate] = useState(toDateKey(new Date()));
  const [viewMonth, setViewMonth] = useState(toMonthKey(new Date()));
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  const [habits, setHabits] = useState(DEFAULT_HABITS);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [templates, setTemplates] = useState({ weekday: null, weekend: null });

  const [monthlyLogsCache, setMonthlyLogsCache] = useState({});
  const [goalsCache, setGoalsCache] = useState({});
  const [yearlyStatsMap, setYearlyStatsMap] = useState({});

  const [habitModal, setHabitModal] = useState({ open: false, habit: null });
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [timerToggleTick, setTimerToggleTick] = useState(0);
  const writeTimers = useRef({});

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
  }, [settings.theme]);

  useEffect(() => {
    if (!user && !localDemo) return;
    const loadConfig = async () => {
      if (user && isFirebaseConfigured) {
        const snap = await getDoc(doc(db, 'users', user.uid, 'config', 'habits'));
        if (snap.exists()) {
          const data = snap.data();
          if (data.habits) setHabits(data.habits);
          if (data.settings) setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
          if (data.scheduleTemplates) setTemplates(data.scheduleTemplates);
        }
      } else {
        const cfg = localStore.get('config');
        if (cfg?.habits) setHabits(cfg.habits);
        if (cfg?.settings) setSettings({ ...DEFAULT_SETTINGS, ...cfg.settings });
        if (cfg?.scheduleTemplates) setTemplates(cfg.scheduleTemplates);
      }
    };
    loadConfig();
  }, [user, localDemo]);

  const persistConfig = useCallback(
    async (nextHabits, nextSettings, nextTemplates) => {
      const payload = { habits: nextHabits, settings: nextSettings, scheduleTemplates: nextTemplates };
      if (user && isFirebaseConfigured) {
        await setDoc(doc(db, 'users', user.uid, 'config', 'habits'), payload, { merge: true });
      } else {
        localStore.set('config', payload);
      }
    },
    [user]
  );

  const activeMonthKey = activeTab === 'today' || activeTab === 'schedule' ? selectedDate.slice(0, 7) : viewMonth;

  useEffect(() => {
    if ((!user && !localDemo) || !activeMonthKey) return;
    const loadMonth = async () => {
      if (!monthlyLogsCache[activeMonthKey]) {
        if (user && isFirebaseConfigured) {
          const snap = await getDoc(doc(db, 'users', user.uid, 'monthlyLogs', activeMonthKey));
          setMonthlyLogsCache((p) => ({ ...p, [activeMonthKey]: snap.exists() ? snap.data() : { days: {} } }));
        } else {
          setMonthlyLogsCache((p) => ({ ...p, [activeMonthKey]: localStore.get(`monthlyLogs_${activeMonthKey}`, { days: {} }) }));
        }
      }
      if (!goalsCache[activeMonthKey]) {
        if (user && isFirebaseConfigured) {
          const snap = await getDoc(doc(db, 'users', user.uid, 'goals', activeMonthKey));
          setGoalsCache((p) => ({ ...p, [activeMonthKey]: snap.exists() ? snap.data() : { monthly: [], weekly: {} } }));
        } else {
          setGoalsCache((p) => ({ ...p, [activeMonthKey]: localStore.get(`goals_${activeMonthKey}`, { monthly: [], weekly: {} }) }));
        }
      }
    };
    loadMonth();
  }, [activeMonthKey, user, localDemo]);

  useEffect(() => {
    if ((!user && !localDemo) || yearlyStatsMap[selectedYear]) return;
    const loadYear = async () => {
      if (user && isFirebaseConfigured) {
        const snap = await getDoc(doc(db, 'users', user.uid, 'yearlyStats', String(selectedYear)));
        setYearlyStatsMap((p) => ({ ...p, [selectedYear]: snap.exists() ? snap.data() : { days: {} } }));
      } else {
        setYearlyStatsMap((p) => ({ ...p, [selectedYear]: localStore.get(`yearlyStats_${selectedYear}`, { days: {} }) }));
      }
    };
    loadYear();
  }, [selectedYear, user, localDemo]);

  const updateDayData = useCallback(
    (dateKey, nextDayData) => {
      const mKey = dateKey.slice(0, 7);
      const dStr = dateKey.slice(8, 10);
      const yNum = Number(dateKey.slice(0, 4));

      const nextMonthDoc = { ...(monthlyLogsCache[mKey] || { days: {} }), days: { ...(monthlyLogsCache[mKey]?.days || {}), [dStr]: nextDayData } };
      setMonthlyLogsCache((p) => ({ ...p, [mKey]: nextMonthDoc }));

      const dayStat = computeDayStats(habits, nextDayData, dateKey);
      const nextYearDoc = { ...(yearlyStatsMap[yNum] || { days: {} }), days: { ...(yearlyStatsMap[yNum]?.days || {}), [dateKey]: dayStat } };
      setYearlyStatsMap((p) => ({ ...p, [yNum]: nextYearDoc }));

      clearTimeout(writeTimers.current[dateKey]);
      writeTimers.current[dateKey] = setTimeout(async () => {
        if (user && isFirebaseConfigured) {
          await Promise.all([
            setDoc(doc(db, 'users', user.uid, 'monthlyLogs', mKey), nextMonthDoc, { merge: true }),
            setDoc(doc(db, 'users', user.uid, 'yearlyStats', String(yNum)), nextYearDoc, { merge: true }),
          ]);
        } else {
          localStore.set(`monthlyLogs_${mKey}`, nextMonthDoc);
          localStore.set(`yearlyStats_${yNum}`, nextYearDoc);
        }
      }, 700);
    },
    [monthlyLogsCache, yearlyStatsMap, habits, user]
  );

  const saveMonthGoals = async (nextGoals) => {
    setGoalsCache((p) => ({ ...p, [activeMonthKey]: nextGoals }));
    if (user && isFirebaseConfigured) await setDoc(doc(db, 'users', user.uid, 'goals', activeMonthKey), nextGoals, { merge: true });
    else localStore.set(`goals_${activeMonthKey}`, nextGoals);
  };

  const handleSaveHabit = (habitObj) => {
    const exists = habits.some((h) => h.id === habitObj.id);
    const next = exists ? habits.map((h) => (h.id === habitObj.id ? habitObj : h)) : [...habits, habitObj];
    setHabits(next);
    persistConfig(next, settings, templates);
  };

  const handleScheduleHabit = (habit) => {
    const mKey = selectedDate.slice(0, 7);
    const dStr = selectedDate.slice(8, 10);
    const dayData = monthlyLogsCache[mKey]?.days?.[dStr] || {};
    const schedule = dayData.schedule || { blocked: [], flexible: [] };
    updateDayData(selectedDate, {
      ...dayData,
      schedule: { ...schedule, flexible: [...(schedule.flexible || []), { id: uidGen(), title: habit.name, bucket: 'Anytime', done: false }] },
    });
    setActiveTab('schedule');
  };

  const handleExportJSON = async () => {
    const dump = { exportedAt: new Date().toISOString(), habits, settings, templates, monthlyLogs: {}, goals: {}, yearlyStats: {} };
    if (user && isFirebaseConfigured) {
      for (const col of ['monthlyLogs', 'goals', 'yearlyStats']) {
        const snap = await getDocs(collection(db, 'users', user.uid, col));
        snap.forEach((d) => { dump[col][d.id] = d.data(); });
      }
    } else {
      dump.monthlyLogs = monthlyLogsCache;
      dump.goals = goalsCache;
      dump.yearlyStats = yearlyStatsMap;
    }
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eternity-backup-${toDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = async (file) => {
    const data = JSON.parse(await file.text());
    if (data.habits) setHabits(data.habits);
    if (data.settings) setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
    if (data.templates) setTemplates(data.templates);
    await persistConfig(data.habits || habits, data.settings || settings, data.templates || templates);
    for (const [k, v] of Object.entries(data.monthlyLogs || {})) {
      if (user && isFirebaseConfigured) await setDoc(doc(db, 'users', user.uid, 'monthlyLogs', k), v);
      else localStore.set(`monthlyLogs_${k}`, v);
    }
    for (const [k, v] of Object.entries(data.goals || {})) {
      if (user && isFirebaseConfigured) await setDoc(doc(db, 'users', user.uid, 'goals', k), v);
      else localStore.set(`goals_${k}`, v);
    }
    for (const [k, v] of Object.entries(data.yearlyStats || {})) {
      if (user && isFirebaseConfigured) await setDoc(doc(db, 'users', user.uid, 'yearlyStats', k), v);
      else localStore.set(`yearlyStats_${k}`, v);
    }
    setMonthlyLogsCache(data.monthlyLogs || {});
    setGoalsCache(data.goals || {});
    setYearlyStatsMap(data.yearlyStats || {});
    alert('Backup restored successfully.');
  };

  useEffect(() => {
    const handler = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === '1') setActiveTab('today');
      if (e.key === '2') setActiveTab('schedule');
      if (e.key === '3') setActiveTab('month');
      if (e.key === '4') setActiveTab('goals');
      if (e.key === '5') setActiveTab('progress');
      if (e.key === '6') setActiveTab('settings');
      if (e.key.toLowerCase() === 't') { setSelectedDate(toDateKey(new Date())); setActiveTab('today'); }
      if (e.key.toLowerCase() === 'n') setHabitModal({ open: true, habit: null });
      if (e.key === ' ') { e.preventDefault(); setTimerToggleTick((t) => t + 1); }
      if (e.key === '?') setShortcutsOpen((o) => !o);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  if (!authReady) return <div className="min-h-screen bg-black text-white flex items-center justify-center font-mono text-xs">Loading...</div>;
  if (!user && !localDemo) return <AuthScreen onDemoLogin={() => setLocalDemo(true)} />;

  const navItems = [
    { id: 'today', label: 'Today', icon: CheckCircle2, keyHint: '1' },
    { id: 'schedule', label: 'Schedule', icon: Clock, keyHint: '2' },
    { id: 'month', label: 'Month', icon: Calendar, keyHint: '3' },
    { id: 'goals', label: 'Goals', icon: Target, keyHint: '4' },
    { id: 'progress', label: 'Progress', icon: BarChart3, keyHint: '5' },
    { id: 'settings', label: 'Settings', icon: Settings, keyHint: '6' },
  ];

  const todayDayData = monthlyLogsCache[selectedDate.slice(0, 7)]?.days?.[selectedDate.slice(8, 10)] || {};

  return (
    <div className="min-h-screen flex bg-white text-black dark:bg-[#000000] dark:text-white">
      <aside className={`hidden md:flex flex-col border-r bg-zinc-50 dark:bg-[#0A0A0A] transition-all ${sidebarOpen ? 'w-56' : 'w-16'}`}>
        <div className="h-14 px-4 border-b flex items-center justify-between">
          {sidebarOpen && <span className="font-mono text-xs tracking-[0.2em] font-semibold">ETERNITY</span>}
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="text-zinc-500 hover:text-black dark:hover:text-white">
            {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 p-2 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs transition ${
                  active ? 'bg-black text-white dark:bg-white dark:text-black font-medium' : 'text-zinc-500 hover:text-black dark:hover:text-white hover:bg-zinc-200/50 dark:hover:bg-zinc-900'
                }`}
              >
                <span className="flex items-center gap-3"><Icon className="w-4 h-4 shrink-0" />{sidebarOpen && <span>{item.label}</span>}</span>
                {sidebarOpen && <span className="font-mono text-[10px] opacity-60">{item.keyHint}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t flex items-center justify-between">
          <button onClick={() => setShortcutsOpen(true)} className="text-zinc-500 hover:text-black dark:hover:text-white flex items-center gap-2 text-xs">
            <Keyboard className="w-4 h-4" />{sidebarOpen && <span className="font-mono">Shortcuts (?)</span>}
          </button>
        </div>
      </aside>

      <main className="flex-1 pb-20 md:pb-10 overflow-y-auto">
        <div className="max-w-5xl mx-auto p-4 sm:p-8">
          {activeTab === 'today' && (
            <TodayView selectedDate={selectedDate} setSelectedDate={setSelectedDate} habits={habits} dayData={todayDayData} updateDayData={updateDayData} monthGoals={goalsCache[selectedDate.slice(0, 7)]} onOpenNewHabit={() => setHabitModal({ open: true, habit: null })} onScheduleHabit={handleScheduleHabit} timerExternalToggle={timerToggleTick} />
          )}
          {activeTab === 'schedule' && (
            <ScheduleView selectedDate={selectedDate} setSelectedDate={setSelectedDate} dayData={todayDayData} updateDayData={updateDayData} defaultMode={settings.defaultScheduleMode} templates={templates} onSaveTemplate={(key, sched) => { const next = { ...templates, [key]: sched }; setTemplates(next); persistConfig(habits, settings, next); }} />
          )}
          {activeTab === 'month' && (
            <MonthView viewMonth={viewMonth} setViewMonth={setViewMonth} habits={habits} monthLogs={monthlyLogsCache[viewMonth]} updateDayData={updateDayData} monthGoals={goalsCache[viewMonth]} />
          )}
          {activeTab === 'goals' && (
            <GoalsView viewMonth={viewMonth} setViewMonth={setViewMonth} habits={habits} monthLogs={monthlyLogsCache[viewMonth]} monthGoals={goalsCache[viewMonth]} saveMonthGoals={saveMonthGoals} />
          )}
          {activeTab === 'progress' && (
            <ProgressView yearlyStatsMap={yearlyStatsMap} selectedYear={selectedYear} setSelectedYear={setSelectedYear} onInspectDate={(dateKey) => { setSelectedDate(dateKey); setActiveTab('today'); }} />
          )}
          {activeTab === 'settings' && (
            <SettingsView settings={settings} updateSettings={(next) => { setSettings(next); persistConfig(habits, next, templates); }} habits={habits} saveHabits={(next) => { setHabits(next); persistConfig(next, settings, templates); }} onEditHabit={(h) => setHabitModal({ open: true, habit: h })} onExportJSON={handleExportJSON} onImportJSON={handleImportJSON} user={user} onSignOut={() => { if (user && isFirebaseConfigured) signOut(auth); setLocalDemo(false); }} />
          )}
        </div>
      </main>

      <nav className="md:hidden fixed bottom-0 inset-x-0 border-t bg-white dark:bg-[#0A0A0A] grid grid-cols-6 z-40">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button key={item.id} onClick={() => setActiveTab(item.id)} className={`py-2.5 flex flex-col items-center gap-0.5 text-[10px] ${active ? 'text-black dark:text-white font-semibold' : 'text-zinc-500'}`}>
              <Icon className="w-4 h-4" /><span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {habitModal.open && <HabitModal habit={habitModal.habit} onSave={handleSaveHabit} onClose={() => setHabitModal({ open: false, habit: null })} />}

      {shortcutsOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#0A0A0A] border p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-sm font-mono uppercase">Keyboard Shortcuts</h2>
              <button onClick={() => setShortcutsOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2 text-xs font-mono">
              <div className="flex justify-between"><span>Switch Views</span><span className="text-zinc-500">1 – 6</span></div>
              <div className="flex justify-between"><span>Jump to Today</span><span className="text-zinc-500">T</span></div>
              <div className="flex justify-between"><span>New Habit</span><span className="text-zinc-500">N</span></div>
              <div className="flex justify-between"><span>Start / Pause Focus Timer</span><span className="text-zinc-500">Space</span></div>
              <div className="flex justify-between"><span>Toggle This Modal</span><span className="text-zinc-500">?</span></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
