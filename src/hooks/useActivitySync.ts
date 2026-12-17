import { useEffect } from 'react';
import { AppState } from 'react-native';

import { addDays, startOfDay, startOfWeek } from '@/domain/dates';
import { refreshDerivedAge, syncBodyFromHealth } from '@/services/bodySync';
import { setHealthEnabled, subscribeToHealthActivity } from '@/services/health';
import { refreshActivity, refreshWorkoutWindows } from '@/store/activity';
import { useApp } from '@/store/app';

const POLL_MS = 60_000;

/** Last week, this week and the last 30 days (whichever reaches back further), through the end of today. */
export function activityRange() {
  const today = startOfDay(Date.now());
  const lastWeek = addDays(startOfWeek(today), -7);
  const thirtyDays = addDays(today, -29);
  return { from: lastWeek < thirtyDays ? lastWeek : thirtyDays, to: addDays(today, 1) };
}

export function pullActivityNow() {
  const { from, to } = activityRange();
  return refreshActivity(from, to);
}

/**
 * Keeps steps and calories burned current: on launch, whenever the app returns to the foreground,
 * every minute while it's open, and straight away when Apple Health reports new steps or active
 * energy (the Watch syncing, for example). Polling stops in the background.
 */
export function useActivitySync(enabled: boolean) {
  const workouts = useApp((s) => s.workouts);
  const healthEnabled = useApp((s) => s.healthEnabled);

  useEffect(() => {
    if (!enabled) return;
    setHealthEnabled(healthEnabled);
    refreshDerivedAge();

    const pull = () => {
      pullActivityNow().catch(() => {});
      // New weigh-ins (scale, Health app) flow into the profile without opening anything.
      if (healthEnabled) syncBodyFromHealth({ minIntervalMs: 30 * 60_000 }).catch(() => {});
    };

    let timer: ReturnType<typeof setInterval> | null = null;
    const startPolling = () => {
      if (!timer) timer = setInterval(pull, POLL_MS);
    };
    const stopPolling = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };

    pull();
    startPolling();
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        pull();
        startPolling();
      } else stopPolling();
    });

    // Health observer: a burst of new samples triggers one refresh shortly after.
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = healthEnabled
      ? subscribeToHealthActivity(() => {
          if (debounce) clearTimeout(debounce);
          debounce = setTimeout(() => pullActivityNow().catch(() => {}), 1500);
        })
      : () => {};

    return () => {
      stopPolling();
      appState.remove();
      unsubscribe();
      if (debounce) clearTimeout(debounce);
    };
  }, [enabled, healthEnabled]);

  // A workout logged, edited or deleted: re-read its Health overlap right away.
  useEffect(() => {
    if (!enabled) return;
    const since = addDays(startOfWeek(Date.now()), -7).getTime();
    refreshWorkoutWindows(workouts.filter((w) => w.startedAt >= since)).catch(() => {});
  }, [enabled, workouts, healthEnabled]);
}
