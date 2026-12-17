import { uid } from './seed.ts';
import type { BodyField, Profile, Sex, WeightEntry } from './types.ts';

/** What Apple Health returned. Every field is optional: denied access and missing data look the same. */
export type HealthBody = {
  heightCm?: number;
  birthDate?: number;
  sex?: Sex;
  weights: { id: string; kg: number; at: number }[];
};

export type BodyItem = 'weight' | 'height' | 'age' | 'sex';

export type BodySyncResult = {
  at: number;
  /** Fields Health filled in this time. */
  applied: BodyItem[];
  /** Fields Health had no value for (or wasn't allowed to share). */
  missing: BodyItem[];
  /** Fields Health has but the user overrode by hand, so they were left alone. */
  kept: BodyItem[];
  importedWeights: number;
};

export function ageFromBirthDate(birth: number, now = Date.now()): number {
  const b = new Date(birth);
  const n = new Date(now);
  let age = n.getFullYear() - b.getFullYear();
  const beforeBirthday = n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate());
  if (beforeBirthday) age -= 1;
  return age;
}

/** Plausibility checks so a bad sample (e.g. height entered in metres as cm) never reaches the BMR formula. */
const valid = {
  heightCm: (v: number) => v >= 100 && v <= 250,
  age: (v: number) => v >= 13 && v <= 120,
  kg: (v: number) => v >= 30 && v <= 300,
};

function isManual(p: Profile, field: BodyField) {
  return p.bodySource?.[field] === 'manual';
}

/**
 * Merges Health's weigh-ins into the log: each sample once (by HealthKit id), skipping one that
 * duplicates a manual entry made within 5 minutes with the same weight.
 */
export function mergeWeights(existing: readonly WeightEntry[], samples: HealthBody['weights']): { weights: WeightEntry[]; added: number } {
  const known = new Set(existing.map((w) => w.hkId).filter(Boolean));
  const out = [...existing];
  let added = 0;
  for (const s of samples) {
    if (!valid.kg(s.kg) || known.has(s.id)) continue;
    const dupe = out.some((w) => w.source !== 'health' && Math.abs(w.at - s.at) < 5 * 60_000 && Math.abs(w.kg - s.kg) < 0.05);
    if (dupe) continue;
    out.push({ id: uid(), kg: Math.round(s.kg * 10) / 10, at: s.at, source: 'health', hkId: s.id });
    known.add(s.id);
    added += 1;
  }
  out.sort((a, b) => a.at - b.at);
  return { weights: out, added };
}

/**
 * Applies Health's body data to the profile. Fields the user typed by hand are kept unless
 * `force` (the "Use Apple Health" action). The newest weigh-in — from Health or typed — sets weight.
 */
export function applyHealthBody(
  profile: Profile,
  weights: readonly WeightEntry[],
  health: HealthBody,
  opts: { force?: boolean; now?: number } = {},
): { profile: Profile; weights: WeightEntry[]; result: BodySyncResult } {
  const now = opts.now ?? Date.now();
  const applied: BodyItem[] = [];
  const missing: BodyItem[] = [];
  const kept: BodyItem[] = [];
  const source = { ...(opts.force ? {} : profile.bodySource) };
  const next: Profile = { ...profile };

  const take = (field: BodyField, item: BodyItem, value: number | Sex | undefined, ok: boolean, write: () => void) => {
    if (value === undefined || !ok) {
      missing.push(item);
      return;
    }
    if (!opts.force && isManual(profile, field)) {
      kept.push(item);
      return;
    }
    write();
    source[field] = 'health';
    applied.push(item);
  };

  take('heightCm', 'height', health.heightCm, health.heightCm != null && valid.heightCm(health.heightCm), () => {
    next.heightCm = Math.round(health.heightCm!);
  });

  const age = health.birthDate != null ? ageFromBirthDate(health.birthDate, now) : undefined;
  take('age', 'age', age, age != null && valid.age(age), () => {
    next.age = age!;
    next.birthDate = health.birthDate;
  });

  take('sex', 'sex', health.sex, health.sex != null, () => {
    next.sex = health.sex!;
  });

  const merged = mergeWeights(weights, health.weights);
  const newest = merged.weights[merged.weights.length - 1];
  if (health.weights.some((w) => valid.kg(w.kg))) applied.push('weight');
  else missing.push('weight');
  if (newest) next.weightKg = newest.kg;

  next.bodySource = source;
  return {
    profile: next,
    weights: merged.weights,
    result: { at: now, applied, missing, kept, importedWeights: merged.added },
  };
}

/** Marks body fields the user changed in a form as manual, so the next Health sync leaves them alone. */
export function markManualEdits(before: Profile, after: Profile): Profile {
  const source = { ...after.bodySource };
  if (after.heightCm !== before.heightCm) source.heightCm = 'manual';
  if (after.age !== before.age) source.age = 'manual';
  if (after.sex !== before.sex) source.sex = 'manual';
  return { ...after, bodySource: source };
}

export const BODY_LABEL: Record<BodyItem, string> = { weight: 'weight', height: 'height', age: 'age', sex: 'sex' };

export function listItems(items: readonly BodyItem[]): string {
  const words = items.map((i) => BODY_LABEL[i]);
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}
