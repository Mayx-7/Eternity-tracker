import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ThemePreference } from '../types';

const STORAGE_KEY = 'eternity_theme';
const SURFACE_STORAGE_KEY = 'eternity_surface';

export type SurfaceMode = 'flat' | 'glass';

interface ThemeContextValue {
  preference: ThemePreference;
  resolved: 'light' | 'dark';
  surface: SurfaceMode;
  setPreference: (pref: ThemePreference) => void;
  toggleLightDark: () => ThemePreference;
  setSurface: (mode: SurfaceMode) => void;
  toggleSurface: () => SurfaceMode;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function resolveTheme(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'dark') return 'dark';
  if (pref === 'light') return 'light';
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function applyThemeToDom(resolved: 'light' | 'dark') {
  const isDark = resolved === 'dark';
  document.documentElement.classList.toggle('dark', isDark);
  const meta = document.getElementById('meta-theme-color');
  if (meta) {
    meta.setAttribute('content', isDark ? '#0A0A0A' : '#FAFAFA');
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // ignore storage errors
    }
    return 'system';
  });

  const [resolved, setResolved] = useState<'light' | 'dark'>(() => resolveTheme(preference));
  const [surface, setSurfaceState] = useState<SurfaceMode>(() => {
    try {
      const saved = localStorage.getItem(SURFACE_STORAGE_KEY);
      if (saved === 'glass' || saved === 'flat') return saved;
    } catch {
      // ignore storage errors
    }
    return 'flat';
  });

  const setSurface = useCallback((next: SurfaceMode) => {
    setSurfaceState(next);
    try {
      localStorage.setItem(SURFACE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    document.documentElement.classList.toggle('glass', next === 'glass');
  }, []);

  const toggleSurface = useCallback((): SurfaceMode => {
    const next: SurfaceMode = surface === 'glass' ? 'flat' : 'glass';
    setSurface(next);
    return next;
  }, [surface, setSurface]);

  useEffect(() => {
    document.documentElement.classList.toggle('glass', surface === 'glass');
  }, [surface]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
    const r = resolveTheme(next);
    setResolved(r);
    applyThemeToDom(r);
  }, []);

  const toggleLightDark = useCallback((): ThemePreference => {
    const next: ThemePreference = resolved === 'dark' ? 'light' : 'dark';
    setPreference(next);
    return next;
  }, [resolved, setPreference]);

  useEffect(() => {
    const r = resolveTheme(preference);
    setResolved(r);
    applyThemeToDom(r);

    if (preference !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      const next = mq.matches ? 'dark' : 'light';
      setResolved(next);
      applyThemeToDom(next);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preference]);

  return (
    <ThemeContext.Provider
      value={{
        preference,
        resolved,
        surface,
        setPreference,
        toggleLightDark,
        setSurface,
        toggleSurface,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
