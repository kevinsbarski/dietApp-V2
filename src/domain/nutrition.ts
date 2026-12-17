import type { Ingredient, Nutrients } from './types.ts';

export const ZERO: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

export function ingredientNutrients(ing: Ingredient): Nutrients {
  return {
    kcal: ing.per.kcal * ing.amount,
    protein: ing.per.protein * ing.amount,
    carbs: ing.per.carbs * ing.amount,
    fat: ing.per.fat * ing.amount,
  };
}

export function sumNutrients(ings: readonly Ingredient[]): Nutrients {
  return ings.reduce<Nutrients>((acc, ing) => {
    const n = ingredientNutrients(ing);
    return {
      kcal: acc.kcal + n.kcal,
      protein: acc.protein + n.protein,
      carbs: acc.carbs + n.carbs,
      fat: acc.fat + n.fat,
    };
  }, ZERO);
}

export function addNutrients(a: Nutrients, b: Nutrients): Nutrients {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat };
}

/** Builds an ingredient from totals at a given amount (what the AI and manual forms produce). */
export function fromTotals(
  base: Omit<Ingredient, 'per' | 'amount'> & { amount?: number },
  totals: Nutrients,
): Ingredient {
  const amount = base.amount && base.amount > 0 ? base.amount : 1;
  return {
    ...base,
    amount,
    per: {
      kcal: totals.kcal / amount,
      protein: totals.protein / amount,
      carbs: totals.carbs / amount,
      fat: totals.fat / amount,
    },
  };
}

/** Changing quantity keeps the per-unit density, so every nutrient scales proportionally. */
export function setAmount(ing: Ingredient, amount: number): Ingredient {
  return { ...ing, amount: Math.max(0, amount) };
}

/**
 * Editing a total (kcal, protein…) rewrites the per-unit density at the current amount,
 * so a later quantity change scales from the edited value.
 */
export function setTotal(ing: Ingredient, key: keyof Nutrients, total: number): Ingredient {
  const amount = ing.amount > 0 ? ing.amount : 1;
  const next: Ingredient = { ...ing, per: { ...ing.per, [key]: Math.max(0, total) / amount } };
  if (ing.amount <= 0) next.amount = 1;
  return next;
}

/** Stepper increment that feels right for the unit (V1: g/ml 10, oz 1, cup/tbsp/tsp 0.25, else 1). */
export function stepFor(unit: string): number {
  const u = unit.trim().toLowerCase();
  if (u === 'g' || u === 'ml') return 10;
  if (u === 'cup' || u === 'cups' || u === 'tbsp' || u === 'tsp') return 0.25;
  if (u === 'oz') return 1;
  return 0.5;
}

export function round(n: number, digits = 0): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

export function formatAmount(amount: number): string {
  if (Number.isInteger(amount)) return `${amount}`;
  const quarters: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };
  const whole = Math.floor(amount);
  const frac = round(amount - whole, 2).toString();
  if (quarters[frac]) return whole > 0 ? `${whole}${quarters[frac]}` : quarters[frac];
  return `${round(amount, 1)}`;
}

const PLURALIZABLE = new Set([
  'slice', 'piece', 'cup', 'egg', 'scoop', 'serving', 'can', 'bowl', 'glass', 'handful', 'bar',
  'wrap', 'pita', 'roll', 'tortilla', 'portion', 'plate', 'spoon', 'cookie', 'fruit', 'unit',
]);

/** "150 g", "2 slices", "½ cup". */
export function formatPortion(ing: Pick<Ingredient, 'amount' | 'unit'>): string {
  const unit = ing.unit.trim();
  if (!unit) return formatAmount(ing.amount);
  const plural = ing.amount > 1 && PLURALIZABLE.has(unit.toLowerCase());
  return `${formatAmount(ing.amount)} ${plural ? `${unit}s` : unit}`;
}

export function gramsOf(ing: Ingredient): number | undefined {
  const u = ing.unit.trim().toLowerCase();
  if (u === 'g') return ing.amount;
  if (ing.gramsPerUnit && ing.gramsPerUnit > 0) return ing.gramsPerUnit * ing.amount;
  return undefined;
}

export function kcalOf(ings: readonly Ingredient[]): number {
  return Math.round(sumNutrients(ings).kcal);
}
