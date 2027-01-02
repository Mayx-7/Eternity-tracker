import type { ActiveSession } from '../types';

export function getElapsedSeconds(active: ActiveSession | null, nowMs: number = Date.now()): number {
  if (!active) return 0;
  const startMs = Date.parse(active.startedAt);
  if (Number.isNaN(startMs)) return 0;
  const endMs = active.pausedAt ? Date.parse(active.pausedAt) : nowMs;
  if (Number.isNaN(endMs)) return 0;
  const rawSec = Math.floor((endMs - startMs) / 1000 - Math.max(0, active.pausedTotalSec));
  const clamped = Math.max(0, rawSec);
  if (active.mode === 'block' && active.targetSec && active.targetSec > 0) {
    return Math.min(active.targetSec, clamped);
  }
  return clamped;
}

export function isBlockComplete(active: ActiveSession | null, nowMs: number = Date.now()): boolean {
  if (!active || active.mode !== 'block' || !active.targetSec || active.targetSec <= 0) return false;
  return getElapsedSeconds(active, nowMs) >= active.targetSec;
}

export function getBlockRemainingSeconds(active: ActiveSession | null, nowMs: number = Date.now()): number {
  if (!active || active.mode !== 'block' || !active.targetSec) return 0;
  return Math.max(0, active.targetSec - getElapsedSeconds(active, nowMs));
}

export function getTimerRingProgress(active: ActiveSession | null, nowMs: number = Date.now()): number {
  if (!active) return 0;
  const elapsed = getElapsedSeconds(active, nowMs);
  if (active.mode === 'block' && active.targetSec && active.targetSec > 0) {
    return Math.min(1, elapsed / active.targetSec);
  }
  // Stopwatch: one full revolution per 60 minutes
  return (elapsed % 3600) / 3600;
}

export function getBlockEndedAtIso(active: ActiveSession, nowMs: number = Date.now()): string {
  if (active.mode === 'block' && active.targetSec && active.targetSec > 0 && isBlockComplete(active, nowMs)) {
    const startMs = Date.parse(active.startedAt);
    return new Date(startMs + (active.targetSec + active.pausedTotalSec) * 1000).toISOString();
  }
  if (active.pausedAt) return active.pausedAt;
  return new Date(nowMs).toISOString();
}
