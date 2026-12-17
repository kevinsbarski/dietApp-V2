import * as Location from 'expo-location';
import { Pedometer } from 'expo-sensors';
import * as TaskManager from 'expo-task-manager';
import { create } from 'zustand';

import { MET, segmentKcal, strideMeters } from '@/domain/energy';
import { acceptFix, fillGapsFromSteps, gpsCoverage, haversine, intervalSeconds, type Interval } from '@/domain/geo';
import type { RoutePoint, WorkoutType } from '@/domain/types';
import { useApp } from '@/store/app';
import { getItemSync, removeItemSync, setItemSync } from '@/store/storage';
import { getMotionStepsBetween, getStepsBetween } from './health';

export const LOCATION_TASK = 'myway-workout-location';
const SNAPSHOT_KEY = 'tracker:snapshot';

export const GPS_TYPES: readonly WorkoutType[] = ['walk', 'run', 'cycle'];

/** 3-2-1 before a workout starts, plus a moment for the live screen to slide up so the "3" is seen in full. */
export const COUNTDOWN_MS = 3000;
const PRESENT_MS = 400;

type Pause = { from: number; to: number | null };

export type TrackerStatus = 'idle' | 'countdown' | 'running' | 'paused' | 'finished';

export type FinishedWorkout = {
  type: WorkoutType;
  startedAt: number;
  endedAt: number;
  activeSec: number;
  distanceM: number;
  /** Part of `distanceM` that comes from steps because GPS had no fix there. */
  estimatedM: number;
  kcal: number;
  steps: number;
  elevationGainM: number;
  points: RoutePoint[];
};

type TrackerState = {
  status: TrackerStatus;
  type: WorkoutType;
  startedAt: number;
  /** When the countdown reaches zero; 0 while the location prompt is still up. */
  countdownEndsAt: number;
  pauses: Pause[];
  points: RoutePoint[];
  distanceM: number;
  gpsKcal: number;
  elevationGainM: number;
  liveSteps: number;
  background: boolean;
  gpsError: string | null;
  finished: FinishedWorkout | null;
};

const IDLE: TrackerState = {
  status: 'idle',
  type: 'walk',
  startedAt: 0,
  countdownEndsAt: 0,
  pauses: [],
  points: [],
  distanceM: 0,
  gpsKcal: 0,
  elevationGainM: 0,
  liveSteps: 0,
  background: false,
  gpsError: null,
  finished: null,
};

export const useTracker = create<TrackerState>(() => ({ ...IDLE }));

let altAnchor: number | null = null;
let foregroundSub: Location.LocationSubscription | null = null;
let stepSub: { remove: () => void } | null = null;
let stepBase = 0;
let pointsSinceSnapshot = 0;
let countdownTimer: ReturnType<typeof setTimeout> | null = null;

export function activeSeconds(s: Pick<TrackerState, 'startedAt' | 'pauses'>, now = Date.now()): number {
  if (!s.startedAt) return 0;
  const paused = s.pauses.reduce((sum, p) => sum + ((p.to ?? now) - p.from), 0);
  return Math.max(0, (now - s.startedAt - paused) / 1000);
}

/** Live kcal: GPS segments for walk/run/cycle, MET × time for the rest, steps when GPS has nothing. */
export function liveKcal(s: TrackerState, now = Date.now()): number {
  const weight = useApp.getState().profile.weightKg;
  const sec = activeSeconds(s, now);
  if (!GPS_TYPES.includes(s.type)) return (MET[s.type].medium - 1) * weight * (sec / 3600);
  if (s.points.length < 2 && (s.type === 'walk' || s.type === 'run') && s.liveSteps > 0) {
    const d = s.liveSteps * strideMeters(useApp.getState().profile);
    return segmentKcal(s.type, d, sec, weight);
  }
  return s.gpsKcal;
}

export function liveDistance(s: TrackerState): number {
  if (s.points.length < 2 && (s.type === 'walk' || s.type === 'run') && s.liveSteps > 0) {
    return s.liveSteps * strideMeters(useApp.getState().profile);
  }
  return s.distanceM;
}

function ingest(locations: Location.LocationObject[]) {
  // The countdown timer can fire late while the app is suspended; a fix arriving after zero starts it.
  const pending = useTracker.getState();
  if (pending.status === 'countdown' && pending.countdownEndsAt > 0 && Date.now() >= pending.countdownEndsAt) beginRunning();
  const s = useTracker.getState();
  if (s.status !== 'running') return;
  const weight = useApp.getState().profile.weightKg;
  let { points, distanceM, gpsKcal, elevationGainM } = s;
  let changed = false;
  for (const loc of locations) {
    const fix = {
      lat: loc.coords.latitude,
      lng: loc.coords.longitude,
      t: loc.timestamp,
      alt: loc.coords.altitude ?? null,
      accuracy: loc.coords.accuracy ?? null,
    };
    if (fix.t < s.startedAt) continue;
    const prev = points[points.length - 1];
    if (!acceptFix(prev, fix, s.type)) continue;
    const point: RoutePoint = [fix.lat, fix.lng, fix.t, fix.alt];
    if (prev) {
      // Don't bridge a pause: the first fix after resuming starts a fresh segment.
      const crossesPause = s.pauses.some((p) => p.to != null && prev[2] < p.to && fix.t > p.from);
      if (!crossesPause) {
        const d = haversine(prev[0], prev[1], fix.lat, fix.lng);
        distanceM += d;
        gpsKcal += segmentKcal(s.type, d, (fix.t - prev[2]) / 1000, weight);
      }
    }
    if (fix.alt != null) {
      if (altAnchor == null) altAnchor = fix.alt;
      else if (fix.alt - altAnchor >= 3) {
        elevationGainM += fix.alt - altAnchor;
        altAnchor = fix.alt;
      } else if (altAnchor - fix.alt >= 3) altAnchor = fix.alt;
    }
    points = [...points, point];
    changed = true;
  }
  if (!changed) return;
  useTracker.setState({ points, distanceM, gpsKcal, elevationGainM });
  pointsSinceSnapshot += 1;
  if (pointsSinceSnapshot >= 10) snapshot();
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data) return;
  ingest(data.locations);
});

function snapshot() {
  pointsSinceSnapshot = 0;
  const s = useTracker.getState();
  if (s.status === 'idle') {
    removeItemSync(SNAPSHOT_KEY);
    return;
  }
  const { finished: _f, ...rest } = s;
  setItemSync(SNAPSHOT_KEY, JSON.stringify(rest));
}

/**
 * If the app was killed mid-workout, the session is restored synchronously at module load —
 * before iOS hands the relaunched app any queued background locations.
 */
function restoreSnapshot() {
  try {
    const raw = getItemSync(SNAPSHOT_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as TrackerState;
    if (saved.status !== 'running' && saved.status !== 'paused') return;
    useTracker.setState({ ...saved, finished: null });
  } catch {
    removeItemSync(SNAPSHOT_KEY);
  }
}
restoreSnapshot();

/** Called when the UI mounts: re-attach GPS and the step counter to a restored session. */
export async function reattachTracker() {
  const s = useTracker.getState();
  if (s.status !== 'running' && s.status !== 'paused') {
    // Killed mid-countdown: don't leave GPS running with nothing to record.
    if (s.status === 'idle') await stopLocation();
    return;
  }
  if (GPS_TYPES.includes(s.type)) {
    const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
    if (!running && !foregroundSub) await startLocation();
  }
  if (!stepSub) startSteps(s.startedAt);
}

/**
 * Starts GPS as a user-initiated session through the background task. iOS keeps delivering fixes
 * with the phone locked or another app in front on "While Using" permission alone (with the blue
 * location indicator) — "Always" is not needed, and is not asked for.
 */
async function startLocation(): Promise<void> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') {
    useTracker.setState({ gpsError: 'Location is off — the route won’t be mapped. Distance will come from your steps.' });
    return;
  }
  try {
    await Location.startLocationUpdatesAsync(LOCATION_TASK, {
      accuracy: Location.Accuracy.BestForNavigation,
      distanceInterval: 5,
      timeInterval: 2000,
      activityType: Location.ActivityType.Fitness,
      showsBackgroundLocationIndicator: true,
      pausesUpdatesAutomatically: false,
      foregroundService: {
        notificationTitle: 'Workout in progress',
        notificationBody: 'myWay is recording your route.',
        killServiceOnDestroy: false,
      },
    });
    useTracker.setState({ background: true, gpsError: null });
    return;
  } catch {
    // Background updates unavailable (e.g. Expo Go): record while the app is on screen.
  }
  foregroundSub = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5, timeInterval: 2000 },
    (loc) => ingest([loc]),
  );
  useTracker.setState({
    background: false,
    gpsError: 'The route is only recorded while myWay is on screen. Distance for the rest comes from your steps.',
  });
}

async function stopLocation() {
  foregroundSub?.remove();
  foregroundSub = null;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK);
    }
  } catch {
    // task was never registered
  }
}

function startSteps(since: number) {
  stepSub?.remove();
  stepBase = 0;
  Pedometer.isAvailableAsync()
    .then(async (ok) => {
      if (!ok) return;
      await Pedometer.requestPermissionsAsync().catch(() => null);
      // Steps already taken since the start (after a relaunch), then live increments.
      stepBase = await getStepsBetween(new Date(since), new Date()).catch(() => 0);
      useTracker.setState({ liveSteps: stepBase });
      stepSub = Pedometer.watchStepCount((r) => useTracker.setState({ liveSteps: stepBase + r.steps }));
    })
    .catch(() => {});
}

function clearCountdownTimer() {
  if (countdownTimer) clearTimeout(countdownTimer);
  countdownTimer = null;
}

/** Countdown over: the clock, steps and route all start from the planned moment, even if the timer fired late. */
function beginRunning() {
  clearCountdownTimer();
  const s = useTracker.getState();
  if (s.status !== 'countdown') return;
  const startedAt = s.countdownEndsAt || Date.now();
  useTracker.setState({ status: 'running', startedAt });
  snapshot();
  startSteps(startedAt);
}

/**
 * Starts the countdown; the workout itself begins when it reaches zero. Location is asked for
 * first so the seconds don't run out behind the permission prompt, then GPS warms up during the
 * countdown so the route has a fix from the first second. The status changes synchronously, so
 * the live screen opens straight onto the countdown.
 */
export async function startWorkout(type: WorkoutType) {
  clearCountdownTimer();
  altAnchor = null;
  useTracker.setState({ ...IDLE, status: 'countdown', type });
  const gps = GPS_TYPES.includes(type);
  if (gps) await Location.requestForegroundPermissionsAsync().catch(() => null);
  if (useTracker.getState().status !== 'countdown') return; // cancelled meanwhile
  useTracker.setState({ countdownEndsAt: Date.now() + PRESENT_MS + COUNTDOWN_MS });
  countdownTimer = setTimeout(beginRunning, PRESENT_MS + COUNTDOWN_MS);
  if (!gps) return;
  await startLocation();
  if (useTracker.getState().status === 'idle') await stopLocation(); // cancelled while GPS was starting
}

/** Skips the rest of the countdown. */
export function startNow() {
  const s = useTracker.getState();
  if (s.status !== 'countdown' || !s.countdownEndsAt) return;
  useTracker.setState({ countdownEndsAt: Math.min(s.countdownEndsAt, Date.now()) });
  beginRunning();
}

/** Cancels during the countdown: nothing is recorded. */
export async function cancelCountdown() {
  if (useTracker.getState().status !== 'countdown') return;
  clearCountdownTimer();
  useTracker.setState({ ...IDLE });
  await stopLocation();
}

export function pauseWorkout() {
  const s = useTracker.getState();
  if (s.status !== 'running') return;
  useTracker.setState({ status: 'paused', pauses: [...s.pauses, { from: Date.now(), to: null }] });
  snapshot();
}

export function resumeWorkout() {
  const s = useTracker.getState();
  if (s.status !== 'paused') return;
  const pauses = s.pauses.map((p, i) => (i === s.pauses.length - 1 && p.to == null ? { ...p, to: Date.now() } : p));
  useTracker.setState({ status: 'running', pauses });
  snapshot();
}

/** Steps the iPhone counted in each interval, summed. */
async function stepsIn(intervals: readonly Interval[]): Promise<number> {
  let total = 0;
  for (const i of intervals) {
    total += await getMotionStepsBetween(new Date(i.from), new Date(i.to)).catch(() => 0);
  }
  return total;
}

/**
 * Wherever GPS had no fix during a walk or run (indoors, a late first fix, a dropped signal),
 * fills in distance and calories from the steps taken there. Null when there is nothing to fill.
 */
export async function fillGpsGaps(input: {
  type: WorkoutType;
  points: readonly RoutePoint[];
  startedAt: number;
  endedAt: number;
  pauses?: readonly Interval[];
  gpsDistanceM: number;
  gpsKcal: number;
}): Promise<{ distanceM: number; kcal: number; estimatedM: number } | null> {
  if (input.type !== 'walk' && input.type !== 'run') return null;
  const { covered, gaps } = gpsCoverage(input.points, input.startedAt, input.endedAt, input.pauses ?? []);
  if (gaps.length === 0) return null;
  const profile = useApp.getState().profile;
  const [coveredSteps, gapSteps] = await Promise.all([stepsIn(covered), stepsIn(gaps)]);
  const fill = fillGapsFromSteps({
    type: input.type,
    gpsDistanceM: input.gpsDistanceM,
    coveredSteps,
    gapSteps,
    gapSec: intervalSeconds(gaps),
    heightCm: profile.heightCm,
    weightKg: profile.weightKg,
  });
  if (fill.addedM < 1) return null;
  return { distanceM: input.gpsDistanceM + fill.addedM, kcal: input.gpsKcal + fill.addedKcal, estimatedM: fill.addedM };
}

export async function finishWorkout(): Promise<FinishedWorkout> {
  const now = Date.now();
  const s0 = useTracker.getState();
  const pauses = s0.pauses.map((p) => ({ from: p.from, to: p.to ?? now }));
  useTracker.setState({ pauses });
  await stopLocation();
  stepSub?.remove();
  stepSub = null;
  const s = useTracker.getState();
  // CoreMotion's history is more complete than the live counter (it keeps counting while suspended).
  const steps = Math.max(s.liveSteps, await getMotionStepsBetween(new Date(s.startedAt), new Date(now)).catch(() => 0));
  const sec = activeSeconds({ startedAt: s.startedAt, pauses }, now);

  let distanceM = s.distanceM;
  let kcal = liveKcal({ ...s, liveSteps: steps }, now);
  let estimatedM = 0;
  const filled = await fillGpsGaps({ type: s.type, points: s.points, startedAt: s.startedAt, endedAt: now, pauses, gpsDistanceM: s.distanceM, gpsKcal: s.gpsKcal });
  if (filled) ({ distanceM, kcal, estimatedM } = filled);

  const finished: FinishedWorkout = {
    type: s.type,
    startedAt: s.startedAt,
    endedAt: now,
    activeSec: Math.round(sec),
    distanceM: Math.round(distanceM),
    estimatedM: Math.round(estimatedM),
    kcal: Math.round(kcal),
    steps,
    elevationGainM: Math.round(s.elevationGainM),
    points: s.points,
  };
  useTracker.setState({ status: 'finished', finished });
  removeItemSync(SNAPSHOT_KEY);
  return finished;
}

export function resetTracker() {
  clearCountdownTimer();
  stepSub?.remove();
  stepSub = null;
  useTracker.setState({ ...IDLE });
  removeItemSync(SNAPSHOT_KEY);
}

export async function discardWorkout() {
  await stopLocation();
  resetTracker();
}
