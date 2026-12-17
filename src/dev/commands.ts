import { router, type Href } from 'expo-router';

import { toast } from '@/components/ui';
import { parseMealToolInput } from '@/domain/ai';
import { listItems } from '@/domain/body';
import { addDays } from '@/domain/dates';
import { fromTotals } from '@/domain/nutrition';
import { uid } from '@/domain/seed';
import type { RoutePoint } from '@/domain/types';
import { useDraft } from '@/features/meal/draft';
import { syncBodyFromHealth } from '@/services/bodySync';
import { requestHealthAccess } from '@/services/health';
import { finishWorkout, startWorkout } from '@/services/tracker';
import { useApp } from '@/store/app';
import { setViewDay, setViewMode } from '@/store/view';

const ing = (name: string, amount: number, unit: string, kcal: number, p: number, c: number, f: number) =>
  fromTotals({ id: uid(), name, amount, unit }, { kcal, protein: p, carbs: c, fat: f });

function at(daysAgo: number, h: number, m = 0) {
  const d = addDays(Date.now(), -daysAgo);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

/** A ~2 km loop so map screens have something to draw. */
function sampleRoute(start: number): RoutePoint[] {
  const pts: RoutePoint[] = [];
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    pts.push([32.0853 + 0.003 * Math.sin(a), 34.7818 + 0.004 * Math.cos(a) - 0.004, start + i * 20_000, 12 + 4 * Math.sin(a)]);
  }
  return pts;
}

async function seed() {
  const s = useApp.getState();
  const meals: [number, number, number, string, string, ReturnType<typeof ing>[]][] = [
    [0, 8, 10, 'Greek yogurt & berries', 'breakfast', [ing('Greek yogurt 2%', 200, 'g', 146, 20, 8, 4), ing('Blueberries', 80, 'g', 46, 1, 12, 0), ing('Honey', 1, 'tsp', 21, 0, 6, 0)]],
    [0, 13, 25, 'Chicken shawarma bowl', 'lunch', [ing('Chicken shawarma', 150, 'g', 330, 38, 2, 19), ing('Rice', 150, 'g', 195, 4, 42, 0), ing('Tahini', 1, 'tbsp', 89, 3, 3, 8), ing('Salad', 1, 'cup', 25, 1, 5, 0)]],
    [1, 9, 0, 'Shakshuka', 'breakfast', [ing('Eggs', 2, 'large', 143, 13, 1, 10), ing('Tomato sauce', 150, 'g', 75, 2, 14, 1), ing('Olive oil', 1, 'tbsp', 119, 0, 0, 14), ing('Bread', 1, 'slice', 80, 3, 15, 1)]],
    [1, 19, 30, 'Salmon & potatoes', 'dinner', [ing('Salmon', 180, 'g', 374, 36, 0, 24), ing('Potatoes', 200, 'g', 174, 4, 40, 0)]],
    [2, 13, 0, 'Tuna sandwich', 'lunch', [ing('Pita', 1, 'piece', 165, 5, 33, 1), ing('Tuna in water', 100, 'g', 116, 26, 0, 1), ing('Mayonnaise', 1, 'tbsp', 94, 0, 0, 10)]],
    [3, 20, 0, 'Pasta bolognese', 'dinner', [ing('Pasta, cooked', 220, 'g', 345, 13, 68, 2), ing('Beef ragù', 150, 'g', 240, 18, 8, 15)]],
  ];
  for (const [d, h, m, name, category, ingredients] of meals) {
    s.addEntry({ name, category, eatenAt: at(d, h, m), ingredients, source: 'manual' });
  }
  const start = at(0, 7, 30);
  await s.addWorkout(
    { type: 'walk', name: 'Morning walk', startedAt: start, endedAt: start + 20 * 60_000, activeSec: 1200, distanceM: 2010, kcal: 148, steps: 2650, elevationGainM: 8, source: 'tracked', hasRoute: true },
    sampleRoute(start),
  );
  await s.addWorkout({ type: 'strength', name: 'Upper body', startedAt: at(2, 18), endedAt: at(2, 18, 45), activeSec: 2700, kcal: 240, intensity: 'medium', source: 'manual', hasRoute: false });
  s.addWeight(83.4, at(6, 7));
  s.addWeight(82.9, at(1, 7));
}

export async function runDevCommand(cmd: string, path?: string) {
  const s = useApp.getState();
  switch (cmd) {
    case 'onboard':
      s.setProfile({ name: 'Alex', sex: 'male', age: 34, heightCm: 180, weightKg: 83, goalWeightKg: 76, weeklyLossKg: 0.5, proteinTarget: 140 });
      s.completeOnboarding();
      return;
    case 'reset':
      useApp.setState({ entries: [], workouts: [], weights: [], corrections: [], onboarded: false, bodySync: null, healthEnabled: false });
      return;
    case 'seed':
      return seed();
    case 'go':
      if (path) router.push(path as Href);
      return;
    case 'back':
      if (router.canGoBack()) router.back();
      return;
    case 'week':
      setViewMode('week');
      return;
    case 'day':
      setViewMode('day');
      setViewDay(Date.now());
      return;
    case 'health': {
      const ok = await requestHealthAccess();
      s.setHealthEnabled(ok);
      return;
    }
    case 'fake-health': {
      // Exercises the Health → profile wiring with sample data (the simulator has no Health data).
      const r = s.applyHealthBodyData({
        heightCm: 178.2,
        birthDate: new Date(1991, 4, 2).getTime(),
        sex: 'male',
        weights: [
          { id: 'dev-w1', kg: 82.4, at: Date.now() - 2 * 86_400_000 },
          { id: 'dev-w2', kg: 82.1, at: Date.now() - 3_600_000 },
        ],
      });
      toast(`Applied ${listItems(r.applied)} from Health`, { haptic: false });
      return;
    }
    case 'health-off':
      s.setHealthEnabled(false);
      return;
    case 'health-sync': {
      const r = await syncBodyFromHealth({ force: true });
      toast(r ? `Health: applied ${listItems(r.applied) || 'nothing'}; missing ${listItems(r.missing) || 'nothing'}` : 'Health not connected', { haptic: false });
      return;
    }
    case 'review': {
      const parsed = parseMealToolInput({
        meal_name: 'Chicken shawarma bowl',
        summary: 'Shawarma over rice with tahini and salad',
        notes: 'Assumed 1 tbsp tahini and a typical restaurant portion of rice.',
        ingredients: [
          { name: 'Chicken shawarma', amount: 150, unit: 'g', grams: 150, kcal: 330, protein_g: 38, carbs_g: 2, fat_g: 19, confidence: 'medium' },
          { name: 'White rice, cooked', amount: 1, unit: 'cup', grams: 160, kcal: 205, protein_g: 4, carbs_g: 45, fat_g: 0.4, confidence: 'medium' },
          { name: 'Tahini', amount: 1, unit: 'tbsp', grams: 15, kcal: 89, protein_g: 3, carbs_g: 3, fat_g: 8, confidence: 'low' },
        ],
      });
      useDraft.setState({
        draft: { name: parsed.name, note: parsed.summary, category: 'lunch', eatenAt: Date.now(), ingredients: parsed.ingredients, aiNotes: parsed.notes, source: 'ai-text' },
        photoUri: null,
      });
      router.push('/log/review');
      return;
    }
    case 'add-workout': {
      const start = Date.now() - 50 * 60_000;
      await s.addWorkout({ type: 'strength', name: 'Leg day', startedAt: start, endedAt: start + 45 * 60_000, activeSec: 2700, kcal: 300, intensity: 'medium', source: 'manual', hasRoute: false });
      return;
    }
    case 'photo-workout': {
      // A logged treadmill walk with an attached photo and a reading, as if read from the display.
      const { Asset } = await import('expo-asset');
      const asset = await Asset.fromModule(require('@/assets/images/icon.png')).downloadAsync();
      const { keepWorkoutPhoto } = await import('@/services/workoutPhotos');
      const start = Date.now() - 40 * 60_000;
      const w = await s.addWorkout({
        type: 'walk',
        name: 'Treadmill',
        startedAt: start,
        endedAt: start + 32 * 60_000,
        activeSec: 32 * 60,
        distanceM: 3100,
        kcal: 280,
        intensity: 'medium',
        source: 'manual',
        hasRoute: false,
        photo: keepWorkoutPhoto(asset.localUri ?? asset.uri),
        reading: { machine: 'Treadmill', type: 'walk', durationMin: 32, distanceKm: 3.1, displayKcal: 320, avgSpeed: '5.8 km/h', inclinePct: 4, confidence: 0.9 },
      });
      router.push({ pathname: '/workout/[id]', params: { id: w.id } });
      return;
    }
    case 'walk': {
      const started = startWorkout('walk');
      router.push('/workout/live');
      await started;
      return;
    }
    case 'finish':
      await finishWorkout();
      return;
  }
}
