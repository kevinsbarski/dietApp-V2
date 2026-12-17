import { Pedometer } from 'expo-sensors';
import { Platform } from 'react-native';

import { isAppleDeviceSource, mergeDailyActivity } from '@/domain/activity';
import type { HealthBody } from '@/domain/body';
import type { DayActivity, WorkoutType } from '@/domain/types';

/**
 * Apple Health first (steps, active energy, workouts, weight), iPhone pedometer as a fallback.
 * HealthKit can't tell us if read access was denied — denied reads simply return nothing — so
 * "available" means the native module loaded and the authorization sheet was shown.
 */

type HK = typeof import('@kingstinct/react-native-healthkit');

let hk: HK | null | undefined;
let enabled = false;

/** Health is only queried after the user connected it (Setup or Profile), never on cold launch. */
export function setHealthEnabled(value: boolean) {
  enabled = value;
}

function healthkit(): HK | null {
  return enabled ? healthModule() : null;
}

function healthModule(): HK | null {
  if (hk !== undefined) return hk;
  if (Platform.OS !== 'ios') return (hk = null);
  try {
    // Loaded lazily so Expo Go / web don't crash on the missing native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@kingstinct/react-native-healthkit') as HK;
    hk = mod.isHealthDataAvailable() ? mod : null;
  } catch {
    hk = null;
  }
  return hk;
}

const STEPS = 'HKQuantityTypeIdentifierStepCount' as const;
const ACTIVE = 'HKQuantityTypeIdentifierActiveEnergyBurned' as const;
const MASS = 'HKQuantityTypeIdentifierBodyMass' as const;
const HEIGHT = 'HKQuantityTypeIdentifierHeight' as const;
const BIRTH = 'HKCharacteristicTypeIdentifierDateOfBirth' as const;
const SEX = 'HKCharacteristicTypeIdentifierBiologicalSex' as const;
const WORKOUT = 'HKWorkoutTypeIdentifier' as const;
const READ_TYPES = [STEPS, ACTIVE, MASS, HEIGHT, BIRTH, SEX, WORKOUT];

let authorized = false;

export function isHealthAvailable(): boolean {
  return healthkit() != null;
}

export function isHealthSupported(): boolean {
  return healthModule() != null;
}

export async function requestHealthAccess(): Promise<boolean> {
  const mod = healthModule();
  if (!mod) return false;
  try {
    // Read-only: the app never writes to Health, so no share types are requested.
    await mod.requestAuthorization({ toRead: READ_TYPES });
    authorized = true;
    enabled = true;
    return true;
  } catch {
    return false;
  }
}

async function ensureAuth(): Promise<HK | null> {
  const mod = healthkit();
  if (!mod) return null;
  if (!authorized) await requestHealthAccess();
  return mod;
}

type SourceList = Awaited<ReturnType<HK['querySources']>>;
let deviceSources: { at: number; list: SourceList } | null = null;

/**
 * The Apple devices (iPhone, Watch) that record active energy. Active energy is read from these
 * only: other apps write their own calorie estimates for the same activity into Health, and
 * Health's all-sources total then counts it twice. Empty when no device source exists — then
 * every source is used.
 */
async function activeDeviceSources(mod: HK): Promise<SourceList> {
  if (deviceSources && Date.now() - deviceSources.at < 10 * 60_000) return deviceSources.list;
  let list: SourceList = [];
  try {
    list = (await mod.querySources(ACTIVE)).filter((s) => isAppleDeviceSource(s.bundleIdentifier));
  } catch {
    list = [];
  }
  deviceSources = { at: Date.now(), list };
  return list;
}

/** Date filter, narrowed to Apple devices for active energy. Steps keep Health's all-sources merge. */
async function filterFor(mod: HK, id: typeof STEPS | typeof ACTIVE, from: Date, to: Date, allSources = false) {
  const date = { startDate: from, endDate: to };
  if (id !== ACTIVE || allSources) return { date };
  const sources = await activeDeviceSources(mod);
  return sources.length ? { date, sources } : { date };
}

async function sum(id: typeof STEPS | typeof ACTIVE, unit: 'count' | 'kcal', from: Date, to: Date, allSources = false): Promise<number | null> {
  const mod = await ensureAuth();
  if (!mod) return null;
  try {
    const res = await mod.queryStatisticsForQuantity(id, ['cumulativeSum'], {
      unit: unit as never,
      filter: await filterFor(mod, id, from, to, allSources),
    });
    return res.sumQuantity?.quantity ?? 0;
  } catch {
    return null;
  }
}

async function dailySums(id: typeof STEPS | typeof ACTIVE, unit: 'count' | 'kcal', from: Date, to: Date): Promise<Map<string, number> | null> {
  const mod = await ensureAuth();
  if (!mod) return null;
  try {
    const rows = await mod.queryStatisticsCollectionForQuantity(id, ['cumulativeSum'], from, { day: 1 }, {
      unit: unit as never,
      filter: await filterFor(mod, id, from, to),
    });
    const out = new Map<string, number>();
    for (const r of rows) {
      if (!r.startDate) continue;
      out.set(localKey(new Date(r.startDate)), r.sumQuantity?.quantity ?? 0);
    }
    return out;
  } catch {
    return null;
  }
}

function localKey(d: Date): string {
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`;
}

async function pedometerSteps(from: Date, to: Date): Promise<number> {
  try {
    if (!(await Pedometer.isAvailableAsync())) return 0;
    const res = await Pedometer.getStepCountAsync(from, to);
    return res.steps;
  } catch {
    return 0;
  }
}

/** Pedometer history (CoreMotion keeps about 7 days on iPhone); undefined for days it can't cover. */
async function pedometerByDay(days: readonly Date[], now: Date): Promise<Record<string, number | undefined>> {
  const out: Record<string, number | undefined> = {};
  let available = false;
  try {
    available = await Pedometer.isAvailableAsync();
  } catch {
    available = false;
  }
  for (const day of days) {
    const key = localKey(day);
    if (!available || day > now) continue;
    const next = new Date(day);
    next.setDate(next.getDate() + 1);
    const ageDays = (now.getTime() - day.getTime()) / 86_400_000;
    if (ageDays > 7) continue;
    try {
      out[key] = (await Pedometer.getStepCountAsync(day, next < now ? next : now)).steps;
    } catch {
      // outside CoreMotion's history
    }
  }
  return out;
}

const toRecord = (m: Map<string, number> | null) => (m ? Object.fromEntries(m) : null);

/**
 * Steps and Health active energy per local day for [from, to), merged by `mergeDailyActivity`
 * (Health first, pedometer only when Health isn't sharing steps).
 */
export async function getActivityByDay(from: Date, to: Date): Promise<Record<string, DayActivity>> {
  const now = new Date();
  const days: Date[] = [];
  for (const d = new Date(from); d < to; d.setDate(d.getDate() + 1)) days.push(new Date(d));
  const [steps, active] = await Promise.all([dailySums(STEPS, 'count', from, to), dailySums(ACTIVE, 'kcal', from, to)]);
  const healthSteps = toRecord(steps);
  const needsPedometer = !healthSteps || !Object.values(healthSteps).some((v) => v > 0);
  const pedometer = needsPedometer ? await pedometerByDay(days, now) : {};
  return mergeDailyActivity({ days: days.map(localKey), healthSteps, healthActive: toRecord(active), pedometer });
}

/** Health active energy inside a window — how much of a workout Health already counted. */
export async function getActiveKcalBetween(from: Date, to: Date): Promise<number | null> {
  if (to <= from) return 0;
  return sum(ACTIVE, 'kcal', from, to);
}

/**
 * Calls `onChange` whenever Health gets new steps or active energy (e.g. the Watch syncs), so the
 * figures update while the app is open. Returns an unsubscribe function.
 */
export function subscribeToHealthActivity(onChange: () => void): () => void {
  const mod = healthkit();
  if (!mod) return () => {};
  const subs: { remove: () => boolean }[] = [];
  for (const id of [STEPS, ACTIVE] as const) {
    try {
      subs.push(mod.subscribeToChanges(id, () => onChange()));
    } catch {
      // observer queries unavailable — polling still covers it
    }
  }
  return () => subs.forEach((s) => s.remove());
}

/**
 * Steps in a workout window, straight from the iPhone's motion sensor — it is up to the second,
 * while Health receives the same steps a few minutes later. Falls back to Health when the
 * pedometer has nothing (not available, or older than its ~7-day history).
 */
export async function getMotionStepsBetween(from: Date, to: Date): Promise<number> {
  if (to <= from) return 0;
  const motion = await pedometerSteps(from, to);
  if (motion > 0) return motion;
  const viaHealth = await sum(STEPS, 'count', from, to);
  return viaHealth != null ? Math.round(viaHealth) : 0;
}

export async function getStepsBetween(from: Date, to: Date): Promise<number> {
  const viaHealth = await sum(STEPS, 'count', from, to);
  if (viaHealth != null && viaHealth > 0) return Math.round(viaHealth);
  return pedometerSteps(from, to);
}

export type HealthWorkout = {
  id: string;
  name: string;
  type: WorkoutType;
  startedAt: number;
  endedAt: number;
  kcal: number;
  distanceM?: number;
  source: string;
};

const HK_TYPES: Record<number, { name: string; type: WorkoutType }> = {
  52: { name: 'Walk', type: 'walk' },
  37: { name: 'Run', type: 'run' },
  13: { name: 'Cycle', type: 'cycle' },
  50: { name: 'Strength', type: 'strength' },
  20: { name: 'Functional strength', type: 'strength' },
  59: { name: 'Core training', type: 'strength' },
  63: { name: 'HIIT', type: 'hiit' },
  57: { name: 'Yoga', type: 'yoga' },
  46: { name: 'Swim', type: 'swim' },
  24: { name: 'Hike', type: 'walk' },
  16: { name: 'Elliptical', type: 'other' },
  35: { name: 'Rowing', type: 'other' },
  44: { name: 'Stairs', type: 'other' },
  73: { name: 'Mixed cardio', type: 'hiit' },
  66: { name: 'Pilates', type: 'yoga' },
  68: { name: 'Stairs', type: 'other' },
  14: { name: 'Dance', type: 'other' },
  77: { name: 'Dance', type: 'other' },
};

/** Workouts other apps/watch saved to Health (V1 had this code but never showed them). */
export async function getHealthWorkouts(from: Date, to: Date): Promise<HealthWorkout[]> {
  const mod = await ensureAuth();
  if (!mod) return [];
  try {
    const rows = await mod.queryWorkoutSamples({
      limit: 50,
      ascending: false,
      filter: { date: { startDate: from, endDate: to } },
    });
    return rows.map((w) => {
      const meta = HK_TYPES[w.workoutActivityType as unknown as number] ?? { name: 'Workout', type: 'other' as WorkoutType };
      const energy = w.totalEnergyBurned;
      const dist = w.totalDistance;
      const kcal = energy ? (energy.unit === 'kJ' ? energy.quantity / 4.184 : energy.quantity) : 0;
      const distanceM = dist ? (dist.unit === 'km' ? dist.quantity * 1000 : dist.unit === 'mi' ? dist.quantity * 1609.34 : dist.quantity) : undefined;
      const sample = w as unknown as { uuid: string; startDate: Date; endDate: Date; sourceRevision?: { source?: { name?: string } } };
      return {
        id: sample.uuid,
        name: meta.name,
        type: meta.type,
        startedAt: new Date(sample.startDate).getTime(),
        endedAt: new Date(sample.endDate).getTime(),
        kcal: Math.round(kcal),
        distanceM,
        source: sample.sourceRevision?.source?.name ?? 'Health',
      };
    });
  } catch {
    return [];
  }
}

export async function getLatestWeight(): Promise<{ kg: number; at: number } | null> {
  const mod = await ensureAuth();
  if (!mod) return null;
  try {
    const rows = await mod.queryQuantitySamples(MASS, { limit: 1, ascending: false, unit: 'kg' });
    const s = rows[0] as unknown as { quantity: number; startDate: Date } | undefined;
    return s ? { kg: s.quantity, at: new Date(s.startDate).getTime() } : null;
  } catch {
    return null;
  }
}

/**
 * Body data already in Health: height, date of birth, biological sex and up to a year of weigh-ins.
 * Characteristics throw when access was denied; quantity queries just come back empty — both end up
 * as "missing" so the profile keeps whatever the user typed.
 */
export async function readHealthBody(): Promise<HealthBody | null> {
  const mod = await ensureAuth();
  if (!mod) return null;
  const body: HealthBody = { weights: [] };

  try {
    const rows = await mod.queryQuantitySamples(HEIGHT, { limit: 1, ascending: false, unit: 'cm' });
    const s = rows[0] as unknown as { quantity: number } | undefined;
    if (s && s.quantity > 0) body.heightCm = s.quantity;
  } catch {
    // no access or no samples
  }

  try {
    const dob = await mod.getDateOfBirthAsync();
    if (dob) body.birthDate = new Date(dob).getTime();
  } catch {
    // characteristic not shared
  }

  try {
    const sex = (await mod.getBiologicalSexAsync()) as unknown as number;
    // HKBiologicalSex: 1 female, 2 male. "Other" / not set stays manual — the BMR formula needs one of the two.
    if (sex === 1) body.sex = 'female';
    else if (sex === 2) body.sex = 'male';
  } catch {
    // characteristic not shared
  }

  try {
    const since = new Date();
    since.setFullYear(since.getFullYear() - 1);
    const rows = await mod.queryQuantitySamples(MASS, {
      limit: 400,
      ascending: false,
      unit: 'kg',
      filter: { date: { startDate: since } },
    });
    body.weights = rows.map((r) => {
      const s = r as unknown as { uuid: string; quantity: number; startDate: Date };
      return { id: s.uuid, kg: s.quantity, at: new Date(s.startDate).getTime() };
    });
  } catch {
    // no access or no samples
  }

  return body;
}

export type SourceRow = { name: string; bundleId: string; value: number; device: boolean };

/**
 * The same day's total, split by the app or device that recorded it (Apple Watch, iPhone, other
 * apps). The parts can add up to more than Health's total — that overlap is exactly what Health's
 * merged total removes.
 */
async function bySource(id: typeof STEPS | typeof ACTIVE, unit: 'count' | 'kcal', from: Date, to: Date): Promise<SourceRow[]> {
  const mod = await ensureAuth();
  if (!mod) return [];
  try {
    const rows = await mod.queryStatisticsForQuantitySeparateBySource(id, ['cumulativeSum'], {
      unit: unit as never,
      filter: { date: { startDate: from, endDate: to } },
    });
    return rows
      .map((r) => ({
        name: r.source.name,
        bundleId: r.source.bundleIdentifier,
        value: r.sumQuantity?.quantity ?? 0,
        device: isAppleDeviceSource(r.source.bundleIdentifier),
      }))
      .filter((r) => r.value > 0)
      .sort((a, b) => b.value - a.value);
  } catch {
    return [];
  }
}

export async function getTodaySources(
  from: Date,
  to: Date,
): Promise<{ steps: SourceRow[]; active: SourceRow[]; activeAllSources: number | null }> {
  const [steps, active, activeAllSources] = await Promise.all([
    bySource(STEPS, 'count', from, to),
    bySource(ACTIVE, 'kcal', from, to),
    // What the Health app itself shows for Active Energy (every source merged) — for comparison.
    sum(ACTIVE, 'kcal', from, to, true),
  ]);
  return { steps, active, activeAllSources };
}
