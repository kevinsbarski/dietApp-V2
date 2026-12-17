// Run with: npm test  (Node's built-in runner; Node strips the TypeScript types itself)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildPersonalContext,
  correctionsFrom,
  MEAL_TOOL,
  parseMealToolInput,
  parseWorkoutToolInput,
  WORKOUT_TOOL,
} from '../src/domain/ai.ts';
import { addDays, dayKey, startOfWeek, withDate } from '../src/domain/dates.ts';
import { burnedSoFar, elapsedShare, isAppleDeviceSource, mergeDailyActivity, stepsOnlyKcal, summarizeSteps } from '../src/domain/activity.ts';
import {
  activeFromDisplay,
  acsmNetKcalPerMin,
  baseGoal,
  bmr,
  kcalPerStep,
  maintenance,
  metActiveKcal,
  summarizeWeek,
} from '../src/domain/energy.ts';
import { acceptFix, fillGapsFromSteps, formatDuration, formatPace, gpsCoverage, intervalSeconds, routeStats } from '../src/domain/geo.ts';
import { formatPortion, fromTotals, ingredientNutrients, setAmount, setTotal, sumNutrients } from '../src/domain/nutrition.ts';
import { DEFAULT_PROFILE, seedSavedMeals } from '../src/domain/seed.ts';

const near = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

test('quantity change rescales every nutrient proportionally', () => {
  const ing = fromTotals({ id: '1', name: 'Rice', amount: 150, unit: 'g' }, { kcal: 195, protein: 4, carbs: 42, fat: 0.5 });
  const doubled = ingredientNutrients(setAmount(ing, 300));
  near(doubled.kcal, 390, 1e-9);
  near(doubled.carbs, 84, 1e-9);
});

test('hand-edited kcal survives a later quantity change (V1 bug)', () => {
  let ing = fromTotals({ id: '1', name: 'Cottage 5%', amount: 250, unit: 'g' }, { kcal: 215, protein: 25, carbs: 8, fat: 12 });
  ing = setTotal(ing, 'kcal', 240); // user fixes the AI number
  ing = setAmount(ing, 125); // then halves the portion
  near(ingredientNutrients(ing).kcal, 120, 1e-9);
});

test('totals sum across ingredients', () => {
  const meals = seedSavedMeals(0);
  const breakfast = meals.find((m) => m.name === 'Standard Breakfast');
  assert.equal(Math.round(sumNutrients(breakfast.ingredients).kcal), 320);
  const scramble = meals.find((m) => m.name === 'Tuna Scramble');
  assert.equal(Math.round(sumNutrients(scramble.ingredients).protein), 35);
});

test('portion formatting', () => {
  assert.equal(formatPortion({ amount: 150, unit: 'g' }), '150 g');
  assert.equal(formatPortion({ amount: 2, unit: 'slice' }), '2 slices');
  assert.equal(formatPortion({ amount: 0.5, unit: 'cup' }), '½ cup');
  assert.equal(formatPortion({ amount: 2, unit: 'tbsp' }), '2 tbsp');
});

test('Mifflin–St Jeor BMR', () => {
  // 80 kg, 180 cm, 30 y male: 800 + 1125 - 150 + 5 = 1780
  near(bmr({ sex: 'male', weightKg: 80, heightCm: 180, age: 30 }), 1780, 1e-9);
  near(bmr({ sex: 'female', weightKg: 60, heightCm: 165, age: 30 }), 1320.25, 1e-9);
});

test('smart goal = BMR × everyday-activity factor − weekly deficit, floored', () => {
  const p = { ...DEFAULT_PROFILE, sex: 'male', weightKg: 80, heightCm: 180, age: 30, weeklyLossKg: 0.5, activityLevel: 'sedentary' };
  // 1780 × 1.2 = 2136; deficit 0.5 × 7700 / 7 = 550 → 1586
  assert.equal(baseGoal(p), 1586);
  assert.equal(baseGoal({ ...p, activityLevel: 'light' }), 1898); // 1780 × 1.375 − 550
  assert.equal(baseGoal({ ...p, weeklyLossKg: 1 }), 1500); // 2136 − 1100 → safe floor
  assert.equal(baseGoal({ ...p, calorieMode: 'fixed', fixedGoal: 2100 }), 2100);
  // Profiles saved before the setting existed behave as sedentary.
  const { activityLevel: _a, ...legacy } = p;
  near(maintenance(legacy), 2136, 1e-9);
});

// ─── Steps and calories burned ───────────────────────────────────────────────

const body = { heightCm: 180, weightKg: 80 };
const H = 3_600_000;
const T0 = new Date(2026, 9, 13, 0, 0).getTime(); // a local midnight

test('steps come from Apple Health when it has any; the pedometer only fills in when it has none', () => {
  const days = ['mon', 'tue'];
  // Health's cumulative sum already merges iPhone + Watch; its number is used as-is.
  const fromHealth = mergeDailyActivity({ days, healthSteps: { mon: 9120, tue: 4410 }, healthActive: { mon: 420, tue: 180 }, pedometer: { mon: 7000, tue: 3000 } });
  assert.deepEqual(fromHealth.mon, { steps: 9120, stepsSource: 'health', healthActiveKcal: 420 });
  assert.equal(fromHealth.tue.steps, 4410);
  // A day with no Health samples in a range that has some is a real 0, not a pedometer gap.
  const gap = mergeDailyActivity({ days, healthSteps: { mon: 5000 }, healthActive: null, pedometer: { tue: 2000 } });
  assert.deepEqual(gap.tue, { steps: 0, stepsSource: 'health', healthActiveKcal: null });
  // Health connected but sharing no steps at all (denied looks like empty): use the iPhone pedometer.
  const denied = mergeDailyActivity({ days, healthSteps: { mon: 0, tue: 0 }, healthActive: { mon: 0, tue: 0 }, pedometer: { mon: 7000 } });
  assert.deepEqual(denied.mon, { steps: 7000, stepsSource: 'pedometer', healthActiveKcal: null });
  assert.deepEqual(denied.tue, { steps: 0, stepsSource: 'none', healthActiveKcal: null });
  // No Health at all.
  assert.equal(mergeDailyActivity({ days, healthSteps: null, healthActive: null, pedometer: { mon: 1234 } }).mon.stepsSource, 'pedometer');
});

test('burned uses Health active energy as the base; workouts add only what Health didn’t record', () => {
  const now = T0 + 20 * H;
  const watchRecorded = { kcal: 250, startedAt: T0 + 7 * H, endedAt: T0 + 8 * H, healthKcalInWindow: 260 };
  const phoneOnly = { kcal: 200, startedAt: T0 + 12 * H, endedAt: T0 + 13 * H, healthKcalInWindow: 60 };
  const r = burnedSoFar({ healthActiveKcal: 600, steps: 9000, workouts: [watchRecorded, phoneOnly], now }, body);
  assert.equal(r.baseSource, 'health');
  near(r.base, 600, 1e-9); // steps are inside Health's active energy — never added on top
  near(r.fromWorkouts, 140, 1e-9); // 0 from the watch workout, 200 − 60 from the other
  near(r.total, 740, 1e-9);
});

test('no Health active energy: steps estimate, and a walk’s own steps aren’t counted twice', () => {
  const now = T0 + 20 * H;
  const perStep = kcalPerStep(body);
  const walk = { kcal: 200, steps: 4000, startedAt: T0 + 8 * H, endedAt: T0 + 9 * H };
  const gym = { kcal: 240, startedAt: T0 + 18 * H, endedAt: T0 + 19 * H };
  const r = burnedSoFar({ healthActiveKcal: null, steps: 10000, workouts: [walk, gym], now }, body);
  assert.equal(r.baseSource, 'steps');
  near(r.base, 10000 * perStep, 1e-9);
  near(r.fromWorkouts, 200 - 4000 * perStep + 240, 1e-9);
  // Health connected but 0 active energy for the day (not shared yet) behaves the same way.
  assert.equal(burnedSoFar({ healthActiveKcal: 0, steps: 10000, workouts: [], now }, body).baseSource, 'steps');
  // Pedometer missed the walk: its steps aren't in the day total, so the walk counts in full.
  near(burnedSoFar({ healthActiveKcal: null, steps: 0, workouts: [walk], now }, body).total, 200, 1e-9);
});

test('burned accumulates through the day: future workouts don’t count, a workout in progress counts in part', () => {
  const run = { kcal: 300, startedAt: T0 + 18 * H, endedAt: T0 + 19 * H };
  const at = (h) => burnedSoFar({ healthActiveKcal: null, steps: 0, workouts: [run], now: T0 + h * H }, body).total;
  assert.equal(at(12), 0);
  near(at(18.5), 150, 1e-9);
  near(at(19), 300, 1e-9);
  near(at(23), 300, 1e-9);
  assert.equal(elapsedShare(run, T0 + 18.25 * H), 0.25);
  // The base itself is whatever Health/steps reported up to now, so it grows as data arrives.
  const morning = burnedSoFar({ healthActiveKcal: 120, steps: 3000, workouts: [], now: T0 + 10 * H }, body).total;
  const evening = burnedSoFar({ healthActiveKcal: 480, steps: 11000, workouts: [], now: T0 + 21 * H }, body).total;
  assert.ok(evening > morning);
});

test('no data at all: only logged workouts count', () => {
  const r = burnedSoFar({ healthActiveKcal: null, steps: 0, workouts: [{ kcal: 90, startedAt: T0, endedAt: T0 + H }], now: T0 + 2 * H }, body);
  assert.equal(r.baseSource, 'none');
  near(r.total, 90, 1e-9);
});

test('ACSM: 5 km/h walk for 60 min at 70 kg ≈ 175 net kcal (0.5 kcal/kg/km)', () => {
  near(acsmNetKcalPerMin(5 / 3.6, 70) * 60, 175, 1);
  // 10 km/h run, 70 kg, 60 min ≈ 700 kcal net
  near(acsmNetKcalPerMin(10 / 3.6, 70) * 60, 700, 10);
});

test('MET manual workout: 45 min medium strength at 80 kg', () => {
  near(metActiveKcal('strength', 'medium', 45, 80), 240, 1e-9);
});

test('week summary ignores unlogged and unfinished days, and never counts burned calories', () => {
  const p = { ...DEFAULT_PROFILE, sex: 'male', weightKg: 80, heightCm: 180, age: 30, weeklyLossKg: 0.5, activityLevel: 'sedentary' };
  const everyday = 1780 * 1.2; // 2136
  const days = [
    { key: 'mon', eaten: 1500, logged: true, active: 300, complete: true, future: false },
    { key: 'tue', eaten: 0, logged: false, active: 200, complete: true, future: false },
    { key: 'wed', eaten: 2000, logged: true, active: 500, complete: true, future: false },
    { key: 'thu', eaten: 800, logged: true, active: 100, complete: false, future: false },
    { key: 'fri', eaten: 0, logged: false, active: 0, complete: false, future: true },
  ];
  const w = summarizeWeek(days, p);
  near(w.deficitTotal, everyday - 1500 + (everyday - 2000), 1e-9);
  assert.equal(w.countedDays, 2);
  assert.equal(w.unloggedPastDays, 1);
  assert.equal(w.eatenTotal, 4300);
  assert.equal(w.burnedTotal, 1100);
  near(w.kgChange, -w.deficitTotal / 7700, 1e-12);
  // Every day's budget is the plain goal, however much was burned.
  assert.ok(w.days.every((d) => d.budget === baseGoal(p)));
  const noBurn = summarizeWeek(days.map((d) => ({ ...d, active: 0 })), p);
  assert.equal(noBurn.deficitTotal, w.deficitTotal);
  assert.equal(noBurn.budgetTotal, w.budgetTotal);
});

test('route stats skip paused segments and GPS glitches', () => {
  const t0 = 1_700_000_000_000;
  // ~111 m per 0.001° latitude
  const pts = [
    [32.0, 34.8, t0, 10],
    [32.001, 34.8, t0 + 80_000, 11],
    [32.002, 34.8, t0 + 160_000, 15],
    [32.003, 34.8, t0 + 400_000, 15], // crosses the pause below
  ];
  const s = routeStats(pts, [{ from: t0 + 170_000, to: t0 + 390_000 }], 'walk', 70);
  near(s.distanceM, 222, 2);
  near(s.elevationGainM, 5, 1e-9);
  assert.equal(acceptFix(pts[0], { lat: 32.01, lng: 34.8, t: t0 + 1000, alt: null, accuracy: 5 }, 'walk'), false);
  assert.equal(acceptFix(pts[0], { lat: 32.0001, lng: 34.8, t: t0 + 5000, alt: null, accuracy: 50 }, 'walk'), false);
});

test('formatting', () => {
  assert.equal(formatDuration(1122), '18:42');
  assert.equal(formatDuration(3725), '1:02:05');
  assert.equal(formatPace(1000, 342), `5'42"`);
});

test('dates: week starts Monday, logging onto a past day keeps the clock time', () => {
  const thu = new Date(2026, 9, 15, 14, 30); // Thu 15 Oct 2026
  assert.equal(dayKey(startOfWeek(thu)), '2026-10-12');
  const moved = withDate(addDays(thu, -2), new Date(2026, 9, 15, 8, 5));
  assert.equal(dayKey(moved), '2026-10-13');
  assert.equal(new Date(moved).getHours(), 8);
});

test('AI tool input parsing is tolerant and keeps the original estimate', () => {
  const parsed = parseMealToolInput({
    meal_name: 'שקשוקה',
    summary: 'Two eggs in tomato sauce',
    notes: 'Assumed 1 tbsp oil',
    ingredients: [
      { name: 'ביצים', amount: '2', unit: 'piece', grams: 100, kcal: 143, protein_g: 12.6, carbs_g: 0.7, fat_g: 9.5, confidence: 'high' },
      { name: 'Olive oil', amount: 1, unit: 'tbsp', grams: 13.5, protein_g: 0, carbs_g: 0, fat_g: 13.5, confidence: 'low' },
      { amount: 1, unit: 'g', kcal: 5 },
    ],
  });
  assert.equal(parsed.name, 'שקשוקה');
  assert.equal(parsed.ingredients.length, 2);
  near(ingredientNutrients(parsed.ingredients[1]).kcal, 121.5, 1e-9); // derived from fat
  assert.equal(parsed.ingredients[0].ai.kcal, 143);
  assert.throws(() => parseMealToolInput({ ingredients: [] }));
});

// Strict tool use only accepts a JSON Schema subset; anything outside it is a 400 from the API.
function assertStrictSchema(schema, path) {
  const unsupported = ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'minLength', 'maxLength', 'maxItems'];
  for (const key of unsupported) assert.ok(!(key in schema), `${path}: ${key} isn't supported in strict mode`);
  if (schema.type === 'object') {
    assert.equal(schema.additionalProperties, false, `${path}: objects need additionalProperties: false`);
    assert.deepEqual([...schema.required].sort(), Object.keys(schema.properties).sort(), `${path}: every property required`);
    for (const [k, v] of Object.entries(schema.properties)) assertStrictSchema(v, `${path}.${k}`);
  }
  if (schema.type === 'array') {
    if ('minItems' in schema) assert.ok(schema.minItems === 0 || schema.minItems === 1, `${path}: minItems must be 0 or 1`);
    assertStrictSchema(schema.items, `${path}[]`);
  }
}

test('AI tools are strict and their schemas stay inside the strict-mode subset', () => {
  for (const tool of [MEAL_TOOL, WORKOUT_TOOL]) {
    assert.equal(tool.strict, true);
    assertStrictSchema(tool.input_schema, tool.name);
  }
});

test('enum values are matched case-insensitively (strict mode may change their capitalization)', () => {
  const meal = parseMealToolInput({
    meal_name: 'Toast', summary: '', notes: '',
    ingredients: [{ name: 'Bread', amount: 1, unit: 'slice', grams: 30, kcal: 80, protein_g: 3, carbs_g: 15, fat_g: 1, confidence: 'Medium' }],
  });
  assert.equal(meal.ingredients[0].confidence, 'medium');
  assert.equal(parseWorkoutToolInput({ machine: 'Treadmill', workout_type: 'Run', confidence: 0.9 }).type, 'run');
});

test('corrections are learned only when kcal density changed', () => {
  const [a] = parseMealToolInput({
    meal_name: 'x', ingredients: [{ name: 'Cottage 5%', amount: 250, unit: 'g', kcal: 215, protein_g: 25, carbs_g: 8, fat_g: 12 }],
  }).ingredients;
  assert.equal(correctionsFrom([setAmount(a, 200)]).length, 0); // portion change only
  const fixed = correctionsFrom([setTotal(a, 'kcal', 240)]);
  assert.equal(fixed.length, 1);
  near(fixed[0].kcal, 240, 1e-9);
  const ctx = buildPersonalContext({ savedMeals: seedSavedMeals(0), corrections: fixed, foodNotes: 'My bread is 45 kcal a slice' });
  assert.match(ctx, /PERSONAL REFERENCE VALUES/);
  assert.match(ctx, /Cottage 5%: 250 g = 240 kcal \(you had estimated 215\)/);
  assert.match(ctx, /My bread is 45 kcal a slice/);
});

// ─── Apple Health body data ──────────────────────────────────────────────────
import { ageFromBirthDate, applyHealthBody, markManualEdits, mergeWeights } from '../src/domain/body.ts';

test('age from date of birth respects the birthday', () => {
  const birth = new Date(1990, 9, 20).getTime(); // 20 Oct 1990
  assert.equal(ageFromBirthDate(birth, new Date(2026, 9, 13).getTime()), 35);
  assert.equal(ageFromBirthDate(birth, new Date(2026, 9, 20).getTime()), 36);
});

test('Health fills height, age, sex and the newest weigh-in', () => {
  const now = new Date(2026, 9, 13).getTime();
  const health = {
    heightCm: 181.4,
    birthDate: new Date(1990, 0, 5).getTime(),
    sex: 'female',
    weights: [
      { id: 'a', kg: 84.2, at: now - 3 * 86_400_000 },
      { id: 'b', kg: 83.6, at: now - 86_400_000 },
    ],
  };
  const { profile, weights, result } = applyHealthBody(DEFAULT_PROFILE, [], health, { now });
  assert.equal(profile.heightCm, 181);
  assert.equal(profile.age, 36);
  assert.equal(profile.sex, 'female');
  assert.equal(profile.weightKg, 83.6);
  assert.equal(weights.length, 2);
  assert.deepEqual(result.applied.sort(), ['age', 'height', 'sex', 'weight']);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(profile.bodySource, { heightCm: 'health', age: 'health', sex: 'health' });
});

test('denied access / no data leaves the typed profile alone', () => {
  const typed = { ...DEFAULT_PROFILE, heightCm: 175, age: 41, sex: 'male', weightKg: 90 };
  const { profile, result } = applyHealthBody(typed, [], { weights: [] });
  assert.equal(profile.heightCm, 175);
  assert.equal(profile.age, 41);
  assert.equal(profile.weightKg, 90);
  assert.deepEqual(result.applied, []);
  assert.deepEqual(result.missing.sort(), ['age', 'height', 'sex', 'weight']);
});

test('manual overrides survive a sync until the user picks Health again', () => {
  const typed = markManualEdits(DEFAULT_PROFILE, { ...DEFAULT_PROFILE, heightCm: 178 });
  assert.equal(typed.bodySource.heightCm, 'manual');
  const health = { heightCm: 180, weights: [] };
  const kept = applyHealthBody(typed, [], health);
  assert.equal(kept.profile.heightCm, 178);
  assert.deepEqual(kept.result.kept, ['height']);
  const forced = applyHealthBody(typed, [], health, { force: true });
  assert.equal(forced.profile.heightCm, 180);
  assert.equal(forced.profile.bodySource.heightCm, 'health');
});

test('implausible Health values are ignored', () => {
  const { profile, result } = applyHealthBody(DEFAULT_PROFILE, [], { heightCm: 1.8, weights: [{ id: 'x', kg: 7, at: 1 }] });
  assert.equal(profile.heightCm, DEFAULT_PROFILE.heightCm);
  assert.ok(result.missing.includes('height'));
  assert.ok(result.missing.includes('weight'));
});

test('weigh-ins import once and a newer typed weight still wins', () => {
  const now = Date.now();
  const manual = [{ id: 'm', kg: 82.0, at: now, source: 'manual' }];
  const samples = [{ id: 'h1', kg: 83.0, at: now - 86_400_000 }];
  const first = mergeWeights(manual, samples);
  assert.equal(first.added, 1);
  assert.equal(mergeWeights(first.weights, samples).added, 0);
  const { profile } = applyHealthBody(DEFAULT_PROFILE, manual, { weights: samples });
  assert.equal(profile.weightKg, 82.0);
  // A Health sample matching a manual entry made at the same moment isn't duplicated.
  assert.equal(mergeWeights(manual, [{ id: 'h2', kg: 82.0, at: now + 60_000 }]).added, 0);
});

// ─── Workout photo ───────────────────────────────────────────────────────────

test('machine display reading: zeros mean "not shown", junk photos are rejected', () => {
  const r = parseWorkoutToolInput({
    machine: 'Treadmill', workout_type: 'walk', duration_min: 32.25, distance_km: 3.1, calories: 320,
    avg_speed: '5.8 km/h', incline_pct: 4, level: 0, avg_heart_rate: 0, confidence: 0.9, notes: '',
  });
  assert.equal(r.machine, 'Treadmill');
  assert.equal(r.type, 'walk');
  assert.equal(r.durationMin, 32.25);
  assert.equal(r.displayKcal, 320);
  assert.equal(r.level, undefined);
  assert.equal(r.avgHeartRate, undefined);
  assert.equal(r.notes, undefined);
  assert.throws(() => parseWorkoutToolInput({ machine: 'Unknown', confidence: 0 }), /unreadable/);
  assert.throws(() => parseWorkoutToolInput({ machine: 'Treadmill', confidence: 0.2 }), /unreadable/);
  assert.equal(parseWorkoutToolInput({ machine: 'Rower', workout_type: 'rowing', confidence: 0.8 }).type, undefined);
});

test('machine calories are gross: resting energy for the duration comes off', () => {
  // 1,800 kcal/day resting → 1.25 kcal/min; 32 min → 40 kcal resting.
  near(activeFromDisplay(320, 32, 1800), 280, 1e-9);
  assert.equal(activeFromDisplay(20, 60, 1800), 0);
});

test('step ranges: total, average over days that have started, best day', () => {
  const week = [
    { key: 'mon', steps: 8200, future: false },
    { key: 'tue', steps: 12050, future: false },
    { key: 'wed', steps: 3100, future: false }, // today, so far
    { key: 'thu', steps: 0, future: true },
    { key: 'fri', steps: 0, future: true },
  ];
  const s = summarizeSteps(week);
  assert.equal(s.total, 23350);
  assert.equal(s.daysCounted, 3);
  assert.equal(s.dailyAverage, 7783);
  assert.deepEqual(s.best, { key: 'tue', steps: 12050 });
  assert.equal(summarizeSteps([{ key: 'x', steps: 0, future: false }]).best, null);
});

test('walking-only calories from steps (what a step counter shows) are far below whole-day active energy', () => {
  // 180 cm / 80 kg: stride ≈ 0.747 m, ≈ 0.0299 kcal per step → 7,000 steps ≈ 209 kcal.
  near(stepsOnlyKcal(7000, { heightCm: 180, weightKg: 80 }), 209, 1);
});

// ─── Found on a real phone, 13 Oct 2026 ──────────────────────────────────────

test('active energy counts Apple devices only — other apps writing calories into Health are excluded', () => {
  assert.equal(isAppleDeviceSource('com.apple.health.6B39D441-EDBF-4D79-8291-E0C9EFCBC85A'), true); // iPhone / Watch
  assert.equal(isAppleDeviceSource('com.gunthermarktl.stepapp'), false); // a step-counter app
  assert.equal(isAppleDeviceSource('com.apple.Health'), false); // typed into the Health app
});

test('GPS coverage: a route that only starts 25 minutes into a 34-minute walk leaves a 25-minute gap', () => {
  const start = T0 + 18 * H + 34 * 60_000;
  const end = start + 33.6 * 60_000;
  const firstFix = start + 24.8 * 60_000;
  const pts = Array.from({ length: 100 }, (_, i) => [31.25 + i * 0.00005, 34.79, firstFix + i * 5_000, 290]);
  const { covered, gaps } = gpsCoverage(pts, start, end);
  assert.equal(covered.length, 1);
  near(intervalSeconds(covered), 495, 1);
  assert.equal(gaps.length, 2); // before the first fix, and the tail after the last
  near(intervalSeconds(gaps), 33.6 * 60 - 495, 1);
  // A pause is not a gap, and a 10-second hiccup is ignored.
  const paused = gpsCoverage(pts, start, end, [{ from: start, to: firstFix }]);
  assert.equal(paused.gaps.length, 1);
  const tight = gpsCoverage([[0, 0, 1000, null], [0, 0, 6000, null], [0, 0, 16_000, null]], 0, 20_000);
  assert.deepEqual(tight.gaps, []);
});

test('missed GPS is filled from steps, with stride calibrated on the part GPS did cover', () => {
  // GPS saw 631 m over 850 steps (0.742 m/step); 2,100 more steps were taken with no fix.
  const fill = fillGapsFromSteps({ type: 'walk', gpsDistanceM: 631, coveredSteps: 850, gapSteps: 2100, gapSec: 1500, heightCm: 175, weightKg: 78.3 });
  assert.equal(fill.calibrated, true);
  near(fill.strideM, 631 / 850, 1e-9);
  near(fill.addedM, 2100 * (631 / 850), 1e-6);
  assert.ok(fill.addedKcal > 50 && fill.addedKcal < 120);
  // Too little GPS to calibrate on: stride from height.
  const blind = fillGapsFromSteps({ type: 'walk', gpsDistanceM: 0, coveredSteps: 0, gapSteps: 1000, gapSec: 600, heightCm: 175, weightKg: 78.3 });
  assert.equal(blind.calibrated, false);
  near(blind.addedM, 1000 * 1.75 * 0.415, 1e-6);
  // Cycling can't be estimated from steps.
  assert.equal(fillGapsFromSteps({ type: 'cycle', gpsDistanceM: 0, coveredSteps: 0, gapSteps: 500, gapSec: 600, heightCm: 175, weightKg: 78 }).addedM, 0);
});
