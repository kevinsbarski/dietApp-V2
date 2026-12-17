import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { addDays, dayKey, startOfDay } from '@/domain/dates';
import type { DayActivity, Workout } from '@/domain/types';
import {
  getActiveKcalBetween,
  getActivityByDay,
  getHealthWorkouts,
  getTodaySources,
  isHealthAvailable,
  type HealthWorkout,
  type SourceRow,
} from '@/services/health';
import { useApp } from './app';
import { sqliteJSONStorage } from './storage';

type ActivityCache = {
  days: Record<string, DayActivity>;
  /** Health active energy inside each app workout's window (clipped to the refresh time), by workout id. */
  windows: Record<string, number>;
  healthWorkouts: HealthWorkout[];
  healthAvailable: boolean;
  /** Today's steps and active energy split by recording source (Watch, iPhone, apps). */
  todaySources: { day: string; steps: SourceRow[]; active: SourceRow[]; activeAllSources?: number | null } | null;
  /** When the numbers were last read — also the "now" the burned-so-far figure is computed at. */
  lastRefresh: number;
};

export const useActivity = create<ActivityCache>()(
  persist(
    (): ActivityCache => ({ days: {}, windows: {}, healthWorkouts: [], healthAvailable: false, todaySources: null, lastRefresh: 0 }),
    { name: 'myway-activity-cache', version: 1, storage: sqliteJSONStorage },
  ),
);

/** For each app workout that has started, how much of it Apple Health already counted. */
async function readWindows(workouts: readonly Workout[], now: number): Promise<Record<string, number>> {
  const windows: Record<string, number> = {};
  for (const w of workouts) {
    if (w.startedAt >= now) continue;
    const kcal = await getActiveKcalBetween(new Date(w.startedAt), new Date(Math.min(w.endedAt, now)));
    if (kcal != null) windows[w.id] = kcal;
  }
  return windows;
}

let inflight: Promise<void> | null = null;
let queued: { from: Date; to: Date } | null = null;

/**
 * Pulls steps + active energy for [from, to), the Health overlap of every app workout in that
 * range, and Health workouts from the last 30 days — all in one pass, so the burned figure never
 * shows a workout before its overlap is known. A request that arrives mid-refresh (say, the app
 * coming back to the foreground) runs right after instead of being dropped.
 */
export function refreshActivity(from: Date, to: Date): Promise<void> {
  if (inflight) {
    queued = { from, to };
    return inflight;
  }
  inflight = (async () => {
    try {
      const now = Date.now();
      const healthAvailable = isHealthAvailable();
      const byDay = await getActivityByDay(from, to);
      const inRange = useApp.getState().workouts.filter((w) => w.startedAt >= from.getTime() && w.startedAt < to.getTime());
      const windows = healthAvailable ? await readWindows(inRange, now) : {};
      const since = new Date(now);
      since.setDate(since.getDate() - 30);
      const healthWorkouts = healthAvailable ? await getHealthWorkouts(since, new Date(now)) : [];
      const todayStart = startOfDay(now);
      const todaySources = healthAvailable
        ? { day: dayKey(todayStart), ...(await getTodaySources(todayStart, addDays(todayStart, 1))) }
        : null;
      const state = useActivity.getState();
      useActivity.setState({
        days: { ...state.days, ...byDay },
        windows: { ...state.windows, ...windows },
        healthWorkouts,
        healthAvailable,
        todaySources,
        lastRefresh: now,
      });
    } finally {
      inflight = null;
      if (queued) {
        const next = queued;
        queued = null;
        refreshActivity(next.from, next.to).catch(() => {});
      }
    }
  })();
  return inflight;
}

/** After a workout is logged, edited or deleted: re-read its Health overlap straight away. */
export async function refreshWorkoutWindows(workouts: readonly Workout[]): Promise<void> {
  if (!isHealthAvailable()) return;
  const windows = await readWindows(workouts, Date.now());
  useActivity.setState((s) => ({ windows: { ...s.windows, ...windows } }));
}

export function dayActivity(days: Record<string, DayActivity>, date: Date | number): DayActivity {
  return days[dayKey(date)] ?? { steps: 0, stepsSource: 'none', healthActiveKcal: null };
}
