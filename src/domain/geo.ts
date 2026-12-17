import { segmentKcal } from './energy.ts';
import type { RoutePoint, WorkoutType } from './types.ts';

const R = 6_371_000;

export function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Fastest believable speed per activity (m/s); faster jumps are GPS glitches. */
const MAX_SPEED: Record<WorkoutType, number> = {
  walk: 4, run: 9, cycle: 25, strength: 4, hiit: 9, yoga: 4, swim: 4, other: 25,
};

export type Fix = { lat: number; lng: number; t: number; alt: number | null; accuracy: number | null };

/** Returns false for fixes that would add noise: poor accuracy or an impossible jump. */
export function acceptFix(prev: RoutePoint | undefined, fix: Fix, type: WorkoutType): boolean {
  if (fix.accuracy != null && fix.accuracy > 35) return false;
  if (!prev) return true;
  const dt = (fix.t - prev[2]) / 1000;
  if (dt <= 0) return false;
  const d = haversine(prev[0], prev[1], fix.lat, fix.lng);
  return d / dt <= MAX_SPEED[type];
}

export type RouteStats = {
  distanceM: number;
  elevationGainM: number;
  kcal: number;
};

/**
 * Distance, climb and active kcal for a route. Segments that cross a pause are skipped, and
 * elevation uses a 3 m hysteresis so GPS altitude jitter doesn't count as climbing.
 */
export function routeStats(
  points: readonly RoutePoint[],
  pauses: readonly { from: number; to: number | null }[],
  type: WorkoutType,
  weightKg: number,
): RouteStats {
  let distanceM = 0;
  let kcal = 0;
  let elevationGainM = 0;
  let altAnchor: number | null = null;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const crossesPause = pauses.some((p) => a[2] < (p.to ?? Infinity) && b[2] > p.from);
    if (crossesPause) continue;
    const d = haversine(a[0], a[1], b[0], b[1]);
    distanceM += d;
    kcal += segmentKcal(type, d, (b[2] - a[2]) / 1000, weightKg);
  }
  for (const p of points) {
    const alt = p[3];
    if (alt == null) continue;
    if (altAnchor == null) altAnchor = alt;
    else if (alt - altAnchor >= 3) {
      elevationGainM += alt - altAnchor;
      altAnchor = alt;
    } else if (altAnchor - alt >= 3) altAnchor = alt;
  }
  return { distanceM, elevationGainM, kcal };
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(2)} km`;
}

export function formatKm(m: number): string {
  return (m / 1000).toFixed(2);
}

/** "5'42"" per km, or "–" when not moving. */
export function formatPace(distanceM: number, seconds: number): string {
  if (distanceM < 20 || seconds <= 0) return '–';
  const secPerKm = seconds / (distanceM / 1000);
  if (secPerKm > 3600) return '–';
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return s === 60 ? `${m + 1}'00"` : `${m}'${`${s}`.padStart(2, '0')}"`;
}

export function formatSpeed(distanceM: number, seconds: number): string {
  if (seconds <= 0) return '0.0';
  return ((distanceM / seconds) * 3.6).toFixed(1);
}

/** "18:42" or "1:02:05". */
export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = `${m}`.padStart(h > 0 ? 2 : 1, '0');
  const ss = `${sec}`.padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** "52 min" or "1 h 05 min". */
export function formatMinutes(totalSec: number): string {
  if (totalSec < 60) return `${Math.max(0, Math.round(totalSec))} s`;
  const min = Math.round(totalSec / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${`${min % 60}`.padStart(2, '0')} min`;
}

export function regionFor(points: readonly RoutePoint[]) {
  if (points.length === 0) return null;
  let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
  for (const [lat, lng] of points) {
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
    minLng = Math.min(minLng, lng);
    maxLng = Math.max(maxLng, lng);
  }
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max(0.004, (maxLat - minLat) * 1.6),
    longitudeDelta: Math.max(0.004, (maxLng - minLng) * 1.6),
  };
}

// ─── GPS coverage ────────────────────────────────────────────────────────────

export type Interval = { from: number; to: number };

/**
 * Splits a workout into the stretches GPS actually covered (consecutive fixes at most `maxGapMs`
 * apart) and the stretches it missed — before the first fix, after the last, or while the signal
 * dropped. Paused time is neither. Gaps shorter than 20 s are ignored.
 */
export function gpsCoverage(
  points: readonly RoutePoint[],
  startedAt: number,
  endedAt: number,
  pauses: readonly Interval[] = [],
  maxGapMs = 30_000,
): { covered: Interval[]; gaps: Interval[] } {
  const covered: Interval[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1][2];
    const b = points[i][2];
    if (b - a > maxGapMs || b <= a) continue;
    const last = covered[covered.length - 1];
    if (last && last.to === a) last.to = b;
    else covered.push({ from: a, to: b });
  }
  // Everything in [startedAt, endedAt] that is neither covered nor paused.
  const blocked = [...covered, ...pauses].sort((x, y) => x.from - y.from);
  const gaps: Interval[] = [];
  let cursor = startedAt;
  for (const b of blocked) {
    if (b.from > cursor) gaps.push({ from: cursor, to: Math.min(b.from, endedAt) });
    cursor = Math.max(cursor, b.to);
    if (cursor >= endedAt) break;
  }
  if (cursor < endedAt) gaps.push({ from: cursor, to: endedAt });
  return { covered, gaps: gaps.filter((g) => g.to - g.from >= 20_000) };
}

export const intervalSeconds = (list: readonly Interval[]) => list.reduce((s, i) => s + (i.to - i.from) / 1000, 0);

/**
 * Distance and calories for the parts of a walk or run GPS missed, from the steps taken there.
 * Step length is calibrated on the GPS-covered part of the same workout when there is enough of
 * it (≥ 150 m and ≥ 200 steps); otherwise it comes from height (0.415 × height walking, 0.6 running).
 */
export function fillGapsFromSteps(input: {
  type: WorkoutType;
  gpsDistanceM: number;
  coveredSteps: number;
  gapSteps: number;
  gapSec: number;
  heightCm: number;
  weightKg: number;
}): { addedM: number; addedKcal: number; strideM: number; calibrated: boolean } {
  if (input.type !== 'walk' && input.type !== 'run') return { addedM: 0, addedKcal: 0, strideM: 0, calibrated: false };
  const fromHeight = (input.heightCm / 100) * (input.type === 'run' ? 0.6 : 0.415);
  const calibrated = input.gpsDistanceM >= 150 && input.coveredSteps >= 200;
  const strideM = calibrated ? Math.min(1.5, Math.max(0.4, input.gpsDistanceM / input.coveredSteps)) : fromHeight;
  const addedM = Math.max(0, input.gapSteps) * strideM;
  return { addedM, addedKcal: segmentKcal(input.type, addedM, input.gapSec, input.weightKg), strideM, calibrated };
}
