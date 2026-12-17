import { fromTotals } from './nutrition.ts';
import type { Category, Ingredient, Profile, SavedMeal } from './types.ts';

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const BUILT_IN_CATEGORIES: Category[] = [
  { id: 'breakfast', name: 'Breakfast', icon: 'sunrise', builtIn: true },
  { id: 'lunch', name: 'Lunch', icon: 'sun.max', builtIn: true },
  { id: 'dinner', name: 'Dinner', icon: 'moon', builtIn: true },
  { id: 'snack', name: 'Snack', icon: 'carrot', builtIn: true },
];

/** Category that fits the time of day, used as the default for new entries. */
export function categoryForTime(ts: number): string {
  const h = new Date(ts).getHours();
  if (h >= 4 && h < 11) return 'breakfast';
  if (h >= 11 && h < 16) return 'lunch';
  if (h >= 17 && h < 22) return 'dinner';
  return 'snack';
}

export const DEFAULT_PROFILE: Profile = {
  name: '',
  sex: 'male',
  age: 30,
  heightCm: 170,
  weightKg: 70,
  goalWeightKg: 65,
  weeklyLossKg: 0.5,
  proteinTarget: 120,
  stepGoal: 10000,
  burnGoal: 500,
  calorieMode: 'smart',
  fixedGoal: 2000,
  activityLevel: 'sedentary',
  foodNotes: '',
};

type Row = [name: string, amount: number, unit: string, kcal: number, protein: number, carbs: number, fat: number, grams?: number];

function ing(rows: Row[]): Ingredient[] {
  return rows.map(([name, amount, unit, kcal, protein, carbs, fat, grams]) =>
    fromTotals(
      { id: uid(), name, amount, unit, gramsPerUnit: grams ? grams / amount : undefined },
      { kcal, protein, carbs, fat },
    ),
  );
}

/**
 * V1's default saved meals. Two values were fudged in V1 to make totals add up
 * (olive oil with 6 g protein and 0 kcal; dressing with 8 g protein) — corrected here.
 */
export function seedSavedMeals(now = Date.now()): SavedMeal[] {
  const meal = (name: string, note: string, category: string, rows: Row[]): SavedMeal => ({
    id: uid(),
    name,
    note,
    category,
    ingredients: ing(rows),
    favorite: false,
    createdAt: now,
    updatedAt: now,
    logCount: 0,
  });
  return [
    meal('Standard Breakfast', 'Bread, avocado, egg, cheese', 'breakfast', [
      ['Bread', 1, 'slice', 80, 3, 15, 1, 30],
      ['Avocado', 0.25, 'avocado', 80, 1, 4, 7, 50],
      ['Egg', 1, 'large', 90, 6, 1, 7, 50],
      ['Cheese', 1, 'slice', 70, 7, 0, 6, 20],
    ]),
    meal('Tuna Scramble', '2 eggs scrambled with tuna and bread', 'breakfast', [
      ['Eggs', 2, 'large', 180, 12, 2, 14, 100],
      ['Canned tuna', 80, 'g', 90, 20, 0, 1],
      ['Bread', 1, 'slice', 80, 3, 15, 1, 30],
      ['Olive oil', 0.5, 'tsp', 20, 0, 0, 2, 2],
    ]),
    meal('Tofu Salad', 'Grilled tofu, mixed greens and dressing', 'lunch', [
      ['Grilled tofu', 200, 'g', 200, 20, 4, 12],
      ['Mixed greens', 2, 'cup', 20, 2, 4, 0, 60],
      ['Cherry tomatoes', 0.5, 'cup', 15, 1, 3, 0, 75],
      ['Cucumber', 0.5, 'cucumber', 15, 1, 3, 0, 150],
      ['Olive oil dressing', 2, 'tbsp', 200, 0, 2, 22, 28],
    ]),
    meal('Chicken Salad', 'Grilled chicken breast, greens and vinaigrette', 'lunch', [
      ['Grilled chicken', 150, 'g', 250, 35, 0, 7],
      ['Mixed greens', 2, 'cup', 20, 2, 4, 0, 60],
      ['Cherry tomatoes', 0.5, 'cup', 15, 1, 3, 0, 75],
      ['Vinaigrette', 2, 'tbsp', 115, 0, 2, 12, 30],
    ]),
    meal('Tuna Omelette', 'Omelette with tuna and herbs', 'dinner', [
      ['Eggs', 3, 'large', 210, 18, 3, 15, 150],
      ['Canned tuna', 80, 'g', 90, 20, 0, 1],
      ['Fresh herbs', 1, 'tbsp', 5, 0, 1, 0, 4],
      ['Olive oil', 1, 'tsp', 40, 0, 0, 4.5, 4.5],
    ]),
    meal('Protein Shake', 'Whey protein with water', 'snack', [['Whey protein', 1, 'scoop', 120, 25, 2, 1, 30]]),
  ];
}
