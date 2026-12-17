import { useMemo } from 'react';

import { addDays, dayKey, startOfWeek, weekDays } from '@/domain/dates';
import { burnedSoFar, summarizeSteps } from '@/domain/activity';
import { baseGoal, summarizeWeek, type DayInput } from '@/domain/energy';
import { sumNutrients, ZERO } from '@/domain/nutrition';
import type { FoodEntry, Nutrients, Profile, Workout } from '@/domain/types';
import type { HealthWorkout } from '@/services/health';
import { dayActivity, useActivity } from '@/store/activity';
import { useApp } from '@/store/app';
import { useToday } from '@/store/clock';
import { useNow } from './useNow';

export type TimelineItem =
  | { kind: 'food'; at: number; entry: FoodEntry; kcal: number }
  | { kind: 'workout'; at: number; workout: Workout }
  | { kind: 'health'; at: number; workout: HealthWorkout };

function entriesOn(entries: readonly FoodEntry[], key: string) {
  return entries.filter((e) => dayKey(e.eatenAt) === key);
}

function eatenOf(entries: readonly FoodEntry[]): Nutrients {
  return entries.reduce((acc, e) => {
    const n = sumNutrients(e.ingredients);
    return { kcal: acc.kcal + n.kcal, protein: acc.protein + n.protein, carbs: acc.carbs + n.carbs, fat: acc.fat + n.fat };
  }, ZERO);
}

function activeFor(
  key: string,
  date: Date,
  profile: Profile,
  workouts: readonly Workout[],
  days: ReturnType<typeof useActivity.getState>['days'],
  windows: Record<string, number>,
  now: number,
) {
  const act = dayActivity(days, date);
  const dayWorkouts = workouts.filter((w) => dayKey(w.startedAt) === key);
  const burn = burnedSoFar(
    {
      healthActiveKcal: act.healthActiveKcal,
      steps: act.steps,
      workouts: dayWorkouts.map((w) => ({
        kcal: w.kcal,
        steps: w.steps,
        startedAt: w.startedAt,
        endedAt: w.endedAt,
        healthKcalInWindow: windows[w.id],
      })),
      now,
    },
    profile,
  );
  return { act, dayWorkouts, burn, active: burn.total };
}

export function useDay(date: Date) {
  const profile = useApp((s) => s.profile);
  const entries = useApp((s) => s.entries);
  const workouts = useApp((s) => s.workouts);
  const days = useActivity((s) => s.days);
  const windows = useActivity((s) => s.windows);
  const healthWorkouts = useActivity((s) => s.healthWorkouts);
  const lastRefresh = useActivity((s) => s.lastRefresh);
  // Re-evaluated every minute so a workout in progress adds up as it happens.
  const now = useNow(60_000);
  const key = dayKey(date);

  return useMemo(() => {
    const dayEntries = entriesOn(entries, key);
    const eaten = eatenOf(dayEntries);
    const { act, dayWorkouts, burn, active } = activeFor(key, date, profile, workouts, days, windows, now);
    const dayHealth = healthWorkouts.filter((w) => dayKey(w.startedAt) === key);
    const timeline: TimelineItem[] = [
      ...dayEntries.map((e) => ({ kind: 'food' as const, at: e.eatenAt, entry: e, kcal: sumNutrients(e.ingredients).kcal })),
      ...dayWorkouts.map((w) => ({ kind: 'workout' as const, at: w.startedAt, workout: w })),
      ...dayHealth.map((w) => ({ kind: 'health' as const, at: w.startedAt, workout: w })),
    ].sort((a, b) => a.at - b.at);
    // The goal never moves with burned calories — they are reported separately as `active`.
    const goal = baseGoal(profile);
    return {
      key,
      entries: dayEntries,
      workouts: dayWorkouts,
      timeline,
      eaten,
      steps: act.steps,
      stepsSource: act.stepsSource ?? 'none',
      healthActiveKcal: act.healthActiveKcal,
      active: Math.round(active),
      burn,
      lastRefresh,
      goal,
      left: Math.round(goal - eaten.kcal),
      proteinTarget: profile.proteinTarget,
      stepGoal: profile.stepGoal,
      burnGoal: profile.burnGoal,
    };
  }, [entries, workouts, days, windows, healthWorkouts, profile, key, now, lastRefresh]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function useWeek(weekStart: Date) {
  const profile = useApp((s) => s.profile);
  const entries = useApp((s) => s.entries);
  const workouts = useApp((s) => s.workouts);
  const days = useActivity((s) => s.days);
  const windows = useActivity((s) => s.windows);
  const startKey = dayKey(weekStart);
  const today = useToday();
  const now = useNow(60_000);

  return useMemo(() => {
    const dates = weekDays(weekStart);
    const inputs: (DayInput & { date: Date; protein: number; steps: number })[] = dates.map((date) => {
      const key = dayKey(date);
      const dayEntries = entriesOn(entries, key);
      const eaten = eatenOf(dayEntries);
      const { act, active } = activeFor(key, date, profile, workouts, days, windows, now);
      const t = date.getTime();
      return {
        key,
        date,
        eaten: eaten.kcal,
        protein: eaten.protein,
        steps: act.steps,
        logged: dayEntries.length > 0,
        active,
        complete: t < today,
        future: t > today,
      };
    });
    const summary = summarizeWeek(inputs, profile);
    return {
      ...summary,
      days: summary.days.map((d, i) => ({ ...d, date: dates[i], protein: inputs[i].protein, steps: inputs[i].steps })),
      steps: summarizeSteps(inputs.map((d) => ({ key: d.key, steps: d.steps, future: d.future }))),
      weekEnd: addDays(weekStart, 7),
    };
  }, [entries, workouts, days, windows, profile, startKey, today, now]); // eslint-disable-line react-hooks/exhaustive-deps
}

export type StepRange = 'week' | 'lastWeek' | 'month';

/** Daily steps for a range — this week, last week or the last 30 days — plus totals. */
export function useStepRange(range: StepRange) {
  const days = useActivity((s) => s.days);
  const today = useToday();

  return useMemo(() => {
    const start =
      range === 'week' ? startOfWeek(today) : range === 'lastWeek' ? addDays(startOfWeek(today), -7) : addDays(today, -29);
    const length = range === 'month' ? 30 : 7;
    const list = Array.from({ length }, (_, i) => {
      const date = addDays(start, i);
      const act = dayActivity(days, date);
      return { key: dayKey(date), date, steps: act.steps, source: act.stepsSource ?? 'none', future: date.getTime() > today };
    });
    const sources = new Set(list.filter((d) => !d.future && d.steps > 0).map((d) => d.source));
    return { days: list, summary: summarizeSteps(list), sources };
  }, [days, today, range]);
}
