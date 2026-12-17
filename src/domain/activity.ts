import { kcalPerStep } from './energy.ts';
import type { DayActivity, Profile, StepsSource } from './types.ts';

// ─── Health sources ──────────────────────────────────────────────────────────

/**
 * True for data recorded by an Apple device itself (iPhone, Apple Watch): HealthKit lists those
 * sources as `com.apple.health.<device id>`. Third-party apps (`com.vendor.app`) and values typed
 * into the Health app (`com.apple.Health`) are not device measurements.
 *
 * Active energy is read from device sources only. Other apps often write their own calorie
 * estimates for the same walking the phone already measured — sometimes as one day-long sample —
 * and Health's merged total then counts both.
 */
export function isAppleDeviceSource(bundleId: string): boolean {
  return bundleId.startsWith('com.apple.health.');
}

// ─── Steps ───────────────────────────────────────────────────────────────────

/**
 * Builds each day's steps and Health active energy from what the queries returned.
 *
 * Steps come from Apple Health's cumulative-sum statistics — the same query the Health app uses, so
 * overlapping iPhone + Watch samples are merged by Health's source priority, never added twice.
 * The iPhone pedometer is used only when Health isn't connected or isn't sharing steps at all
 * (no step data anywhere in the range — HealthKit hides "denied" behind "no data").
 *
 * Active energy is `null` (not 0) when Health has none in the whole range, so the burn
 * calculation knows to estimate from steps instead.
 */
export function mergeDailyActivity(input: {
  days: readonly string[];
  healthSteps: Readonly<Record<string, number>> | null;
  healthActive: Readonly<Record<string, number>> | null;
  pedometer: Readonly<Record<string, number | undefined>>;
}): Record<string, DayActivity> {
  const healthHasSteps = !!input.healthSteps && Object.values(input.healthSteps).some((v) => v > 0);
  const healthHasActive = !!input.healthActive && Object.values(input.healthActive).some((v) => v > 0);
  const out: Record<string, DayActivity> = {};
  for (const key of input.days) {
    let steps = 0;
    let stepsSource: StepsSource = 'none';
    if (healthHasSteps) {
      steps = input.healthSteps![key] ?? 0;
      stepsSource = 'health';
    } else if (input.pedometer[key] != null) {
      steps = input.pedometer[key]!;
      stepsSource = 'pedometer';
    }
    out[key] = {
      steps: Math.round(steps),
      stepsSource,
      healthActiveKcal: healthHasActive ? Math.max(0, input.healthActive![key] ?? 0) : null,
    };
  }
  return out;
}

export type StepsSummary = {
  total: number;
  /** Average over the days that have started (today included), so a half-finished week isn't diluted by days to come. */
  dailyAverage: number;
  best: { key: string; steps: number } | null;
  daysCounted: number;
};

export function summarizeSteps(days: readonly { key: string; steps: number; future: boolean }[]): StepsSummary {
  const counted = days.filter((d) => !d.future);
  const total = counted.reduce((s, d) => s + d.steps, 0);
  const best = counted.reduce<{ key: string; steps: number } | null>(
    (b, d) => (d.steps > 0 && (!b || d.steps > b.steps) ? { key: d.key, steps: d.steps } : b),
    null,
  );
  return {
    total,
    dailyAverage: counted.length ? Math.round(total / counted.length) : 0,
    best,
    daysCounted: counted.length,
  };
}

// ─── Calories burned so far ──────────────────────────────────────────────────

export type BurnWorkout = {
  kcal: number;
  steps?: number;
  startedAt: number;
  endedAt: number;
  /** Apple Health active energy recorded inside this workout's window (clipped to now). */
  healthKcalInWindow?: number;
};

export type BurnSource = 'health' | 'steps' | 'none';

export type BurnBreakdown = {
  total: number;
  /** All-day movement: Health active energy, or the steps estimate. */
  base: number;
  baseSource: BurnSource;
  /** What logged/recorded workouts add on top of the base (only the part the base didn't already contain). */
  fromWorkouts: number;
};

/** Share of a workout that has happened by `now`: 0 before it starts, 1 once it's over. */
export function elapsedShare(w: Pick<BurnWorkout, 'startedAt' | 'endedAt'>, now: number): number {
  if (now <= w.startedAt) return 0;
  if (now >= w.endedAt || w.endedAt <= w.startedAt) return 1;
  return (now - w.startedAt) / (w.endedAt - w.startedAt);
}

/**
 * Active calories burned up to `now`.
 *
 * Base, in order of preference:
 *  1. Apple Health active energy so far today (Watch and iPhone merged by Health — it already
 *     includes the walking behind your steps and any workout the Watch or phone sensed).
 *  2. Steps × kcal-per-step (net walking cost ≈ 0.5 kcal per kg per km, stride from height) when
 *     Health has no active energy for the day.
 *
 * Workouts add only what the base doesn't already contain, so nothing is counted twice:
 *  - with Health: the workout's calories minus the Health active energy recorded in its window;
 *  - with steps: the workout's calories minus its own steps' share of the step estimate.
 * A workout counts in proportion to how much of it has happened, so a figure read mid-afternoon is
 * what you've burned so far — a workout logged for later doesn't count yet.
 */
export function burnedSoFar(
  input: {
    healthActiveKcal: number | null;
    steps: number;
    workouts: readonly BurnWorkout[];
    now: number;
  },
  p: Pick<Profile, 'heightCm' | 'weightKg'>,
): BurnBreakdown {
  const perStep = kcalPerStep(p);
  const health = input.healthActiveKcal != null && input.healthActiveKcal > 0 ? input.healthActiveKcal : null;
  const baseSource: BurnSource = health != null ? 'health' : input.steps > 0 ? 'steps' : 'none';
  const base = health ?? input.steps * perStep;

  // A workout's steps only count as "already in the base" if the day's step total contains them.
  let uncoveredSteps = input.steps;
  let fromWorkouts = 0;
  for (const w of [...input.workouts].sort((a, b) => a.startedAt - b.startedAt)) {
    const share = elapsedShare(w, input.now);
    if (share === 0) continue;
    const kcal = w.kcal * share;
    if (baseSource === 'health') {
      fromWorkouts += Math.max(0, kcal - (w.healthKcalInWindow ?? 0));
    } else if (baseSource === 'steps') {
      const covered = Math.min((w.steps ?? 0) * share, uncoveredSteps);
      uncoveredSteps -= covered;
      fromWorkouts += Math.max(0, kcal - covered * perStep);
    } else {
      fromWorkouts += kcal;
    }
  }
  return { total: base + fromWorkouts, base, baseSource, fromWorkouts };
}

/** Walking calories from steps alone — roughly what a step-counting app shows. For comparison only. */
export function stepsOnlyKcal(steps: number, p: Pick<Profile, 'heightCm' | 'weightKg'>): number {
  return steps * kcalPerStep(p);
}
