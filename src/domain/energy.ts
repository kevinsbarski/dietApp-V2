import type { ActivityLevel, Intensity, Profile, WorkoutType } from './types.ts';

/** Energy in 1 kg of body fat — the standard approximation used for weight-change estimates. */
export const KCAL_PER_KG = 7700;

type Body = Pick<Profile, 'sex' | 'weightKg' | 'heightCm' | 'age'>;

/**
 * Mifflin–St Jeor activity multipliers for everyday life. They cover resting energy, digestion
 * and normal daily movement — tracked walks and workouts are deliberately not added on top.
 */
export const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  active: 1.55,
  very: 1.725,
};

/** Mifflin–St Jeor resting energy (kcal/day). */
export function bmr(p: Body): number {
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  return p.sex === 'male' ? base + 5 : base - 161;
}

/** Everyday expenditure: resting energy × your everyday-activity factor. Burned calories aren't part of it. */
export function maintenance(p: Body & Partial<Pick<Profile, 'activityLevel'>>): number {
  return bmr(p) * ACTIVITY_FACTOR[p.activityLevel ?? 'sedentary'];
}

export function dailyDeficit(p: Pick<Profile, 'weeklyLossKg'>): number {
  return (p.weeklyLossKg * KCAL_PER_KG) / 7;
}

export function calorieFloor(p: Pick<Profile, 'sex'>): number {
  return p.sex === 'female' ? 1200 : 1500;
}

/**
 * The daily calorie goal. It is the same every day: burned calories (steps, walks, workouts) are
 * shown for information only and never raise or lower it.
 */
export function baseGoal(p: Profile): number {
  if (p.calorieMode === 'fixed') return Math.round(p.fixedGoal);
  return Math.round(Math.max(maintenance(p) - dailyDeficit(p), calorieFloor(p)));
}

// ─── Steps ───────────────────────────────────────────────────────────────────

export function strideMeters(p: Pick<Profile, 'heightCm'>): number {
  return (p.heightCm * 0.415) / 100;
}

/** Net walking cost ≈ 0.5 kcal per kg per km (ACSM walking equation at ~5 km/h). */
export function kcalPerStep(p: Pick<Profile, 'heightCm' | 'weightKg'>): number {
  return (0.5 * p.weightKg * strideMeters(p)) / 1000;
}

// ─── Workouts ────────────────────────────────────────────────────────────────

/** Compendium of Physical Activities METs (gross). Active kcal uses MET − 1 to drop resting. */
export const MET: Record<WorkoutType, Record<Intensity, number>> = {
  walk: { low: 2.8, medium: 3.5, high: 5.0 },
  run: { low: 7.0, medium: 9.8, high: 11.5 },
  cycle: { low: 4.0, medium: 6.8, high: 10.0 },
  strength: { low: 3.5, medium: 5.0, high: 6.0 },
  hiit: { low: 6.0, medium: 8.0, high: 10.0 },
  yoga: { low: 2.3, medium: 2.5, high: 4.0 },
  swim: { low: 5.8, medium: 7.0, high: 9.8 },
  other: { low: 3.0, medium: 4.5, high: 6.0 },
};

/**
 * Machines and gym apps show gross calories — the resting energy you'd have burned anyway is
 * included. Subtracting resting energy for the duration gives active calories, comparable with
 * Apple's active energy and the app's other burned figures.
 */
export function activeFromDisplay(displayKcal: number, minutes: number, restingKcalPerDay: number): number {
  return Math.max(0, displayKcal - (restingKcalPerDay * minutes) / 1440);
}

/** Active (net) kcal for a manual workout: (MET − 1) × kg × hours. */
export function metActiveKcal(type: WorkoutType, intensity: Intensity, minutes: number, weightKg: number): number {
  return Math.max(0, (MET[type][intensity] - 1) * weightKg * (minutes / 60));
}

/**
 * ACSM metabolic equations, net of resting VO2 (3.5 ml/kg/min), so the result lines up with
 * Apple's "active energy". Walking ≤ 100 m/min, running ≥ 134 m/min, blended in between.
 */
export function acsmNetKcalPerMin(speedMps: number, weightKg: number): number {
  const s = Math.max(0, speedMps) * 60;
  let vo2: number;
  if (s <= 100) vo2 = 0.1 * s;
  else if (s >= 134) vo2 = 0.2 * s;
  else {
    const t = (s - 100) / 34;
    vo2 = (1 - t) * 0.1 * s + t * 0.2 * s;
  }
  return ((vo2 * weightKg) / 1000) * 5;
}

/** Cycling MET from speed (Compendium bands). */
export function cyclingMet(speedKmh: number): number {
  if (speedKmh < 3) return 1;
  if (speedKmh < 16) return 4.0;
  if (speedKmh < 19) return 6.8;
  if (speedKmh < 22) return 8.0;
  if (speedKmh < 25) return 10.0;
  return 12.0;
}

/** Active kcal for one tracked segment. */
export function segmentKcal(type: WorkoutType, distanceM: number, seconds: number, weightKg: number): number {
  if (seconds <= 0) return 0;
  const speed = distanceM / seconds;
  if (type === 'walk' || type === 'run') return acsmNetKcalPerMin(speed, weightKg) * (seconds / 60);
  if (type === 'cycle') return (cyclingMet(speed * 3.6) - 1) * weightKg * (seconds / 3600);
  return (MET[type].medium - 1) * weightKg * (seconds / 3600);
}

// ─── Week → weight ───────────────────────────────────────────────────────────

export type DayInput = {
  key: string;
  eaten: number;
  logged: boolean;
  /** Burned calories — shown alongside, never counted in the budget or the weight estimate. */
  active: number;
  /** Day is fully over (before today). */
  complete: boolean;
  future: boolean;
};

export type DaySummary = DayInput & {
  budget: number;
  maintenance: number;
  deficit: number | null;
};

export type WeekSummary = {
  days: DaySummary[];
  eatenTotal: number;
  budgetTotal: number;
  burnedTotal: number;
  loggedDays: number;
  countedDays: number;
  unloggedPastDays: number;
  avgEaten: number;
  deficitTotal: number;
  kgChange: number;
  /** kg per 30 days at this week's average pace. */
  monthlyPaceKg: number;
};

/**
 * Week totals and the weight estimate. Each finished, logged day counts as
 * (everyday expenditure − eaten); burned calories are summed for display only.
 */
export function summarizeWeek(days: readonly DayInput[], p: Profile): WeekSummary {
  const everyday = maintenance(p);
  const goal = baseGoal(p);
  const summaries: DaySummary[] = days.map((d) => ({
    ...d,
    budget: goal,
    maintenance: everyday,
    deficit: d.logged && d.complete ? everyday - d.eaten : null,
  }));
  const logged = summaries.filter((d) => d.logged);
  const counted = summaries.filter((d) => d.deficit != null);
  const deficitTotal = counted.reduce((s, d) => s + (d.deficit ?? 0), 0);
  const eatenTotal = logged.reduce((s, d) => s + d.eaten, 0);
  const budgetTotal = summaries.filter((d) => !d.future).reduce((s, d) => s + d.budget, 0);
  const burnedTotal = summaries.filter((d) => !d.future).reduce((s, d) => s + d.active, 0);
  const kgChange = -deficitTotal / KCAL_PER_KG;
  return {
    days: summaries,
    eatenTotal,
    budgetTotal,
    burnedTotal,
    loggedDays: logged.length,
    countedDays: counted.length,
    unloggedPastDays: summaries.filter((d) => d.complete && !d.logged).length,
    avgEaten: logged.length ? eatenTotal / logged.length : 0,
    deficitTotal,
    kgChange,
    monthlyPaceKg: counted.length ? (kgChange / counted.length) * 30 : 0,
  };
}
