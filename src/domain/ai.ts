import { formatPortion, fromTotals, gramsOf, ingredientNutrients, round } from './nutrition.ts';
import { uid } from './seed.ts';
import type { Confidence, Correction, Ingredient, MachineReading, SavedMeal, WorkoutType } from './types.ts';

export type MealAnalysis = {
  name: string;
  summary: string;
  notes: string;
  ingredients: Ingredient[];
};

/**
 * Tool definitions are sent with `strict: true`: the API then guarantees the input matches the schema,
 * which needs `additionalProperties: false` on every object, every property required, and no numeric
 * or length constraints (`minItems` 0 or 1 only). Strict mode doesn't guarantee enum capitalization,
 * so the parsers below compare enums case-insensitively.
 */
export const MEAL_TOOL = {
  name: 'record_meal',
  description: 'Record the nutritional breakdown of the meal, one entry per ingredient.',
  strict: true,
  input_schema: {
    type: 'object',
    properties: {
      meal_name: {
        type: 'string',
        description: "Short meal name, 2–5 words, in the same language as the user's description.",
      },
      summary: {
        type: 'string',
        description: 'One sentence describing the meal, different from the name, same language.',
      },
      ingredients: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Ingredient name, same language as the user.' },
            amount: { type: 'number', description: 'Quantity in `unit` (150 for 150 g, 2 for 2 slices).' },
            unit: {
              type: 'string',
              description: 'g, ml, slice, piece, cup, tbsp, tsp, scoop, serving… Use g when the user gave grams.',
            },
            grams: { type: 'number', description: 'Estimated total weight in grams (or ml) of this ingredient.' },
            kcal: { type: 'number', description: 'Total kcal for this amount.' },
            protein_g: { type: 'number' },
            carbs_g: { type: 'number' },
            fat_g: { type: 'number' },
            confidence: {
              type: 'string',
              enum: ['high', 'medium', 'low'],
              description: 'low when the portion or the item itself is a guess.',
            },
          },
          required: ['name', 'amount', 'unit', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'confidence'],
          additionalProperties: false,
        },
      },
      notes: {
        type: 'string',
        description: 'Assumptions you made (portion sizes, cooking fat), one short sentence. Empty if none.',
      },
    },
    required: ['meal_name', 'summary', 'ingredients', 'notes'],
    additionalProperties: false,
  },
} as const;

export const SYSTEM_PROMPT = `You are a precise nutrition analyst inside a personal calorie tracker. The user is losing weight and wants accurate numbers, not optimistic ones.

Method:
1. Split the meal into separate ingredients. Include the hidden ones a dish normally contains — cooking oil or butter, sauces, dressings, tahini, sugar in drinks — each as its own ingredient, with confidence "low" or "medium" if you are assuming it.
2. Use the portions the user states. If none are given, assume a typical home portion for one adult and say so in notes.
3. Use grams as the unit when the user gave grams or the food is normally weighed. Otherwise use a natural unit (slice, piece, cup, tbsp) and still fill "grams" with your weight estimate.
4. Keep kcal consistent with the macros: kcal ≈ 4 × protein + 4 × carbs + 9 × fat (+ 7 × alcohol).
5. Use standard food-composition values (USDA, Israeli Ministry of Health tables). When the text is Hebrew or names Israeli foods, use Israeli products and portions (cottage 5%, pita, hummus, schnitzel, shakshuka…).
6. The user's personal reference values and corrections below are verified by them. When an ingredient matches one, use their numbers scaled to the amount, over your general knowledge.

Language: meal_name, summary and ingredient names in the same language as the user's description (Hebrew stays Hebrew). If there is only a photo and no text, use English.

Always answer by calling the record_meal tool.`;

/** One line per reference, e.g. "Bread — 1 slice (30 g) = 80 kcal · P3 C15 F1". */
function referenceLine(ing: Ingredient): string {
  const n = ingredientNutrients(ing);
  const g = gramsOf(ing);
  const grams = g && ing.unit !== 'g' ? ` (${round(g)} g)` : '';
  return `${ing.name} — ${formatPortion(ing)}${grams} = ${round(n.kcal)} kcal · P${round(n.protein)} C${round(n.carbs)} F${round(n.fat)}`;
}

export function buildPersonalContext(input: {
  savedMeals: readonly SavedMeal[];
  corrections: readonly Correction[];
  foodNotes: string;
  maxReferences?: number;
}): string {
  const max = input.maxReferences ?? 60;
  const seen = new Set<string>();
  const refs: string[] = [];
  const meals = [...input.savedMeals].sort((a, b) => (b.lastLoggedAt ?? b.updatedAt) - (a.lastLoggedAt ?? a.updatedAt));
  for (const meal of meals) {
    for (const ing of meal.ingredients) {
      const key = ing.name.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      refs.push(`- ${referenceLine(ing)}`);
      if (refs.length >= max) break;
    }
    if (refs.length >= max) break;
  }

  const corrections = dedupeCorrections(input.corrections)
    .slice(0, 40)
    .map((c) => `- ${c.name}: ${formatPortion(c)} = ${round(c.kcal)} kcal (you had estimated ${round(c.aiKcal)})`);

  const parts: string[] = [];
  if (refs.length) parts.push(`PERSONAL REFERENCE VALUES (from the user's saved meals):\n${refs.join('\n')}`);
  if (corrections.length) parts.push(`USER CORRECTIONS (the user fixed earlier estimates to these — trust them):\n${corrections.join('\n')}`);
  const notes = input.foodNotes.trim();
  if (notes) parts.push(`FOOD NOTES FROM THE USER:\n${notes}`);
  return parts.join('\n\n');
}

/** Newest correction per ingredient name wins. */
export function dedupeCorrections(list: readonly Correction[]): Correction[] {
  const byName = new Map<string, Correction>();
  for (const c of [...list].sort((a, b) => b.at - a.at)) {
    const key = c.name.trim().toLowerCase();
    if (!byName.has(key)) byName.set(key, c);
  }
  return [...byName.values()];
}

export function buildUserText(description: string, hasPhoto: boolean): string {
  const text = description.trim();
  if (hasPhoto) {
    return text
      ? `Here is a photo of my meal. Identify every food item and estimate portions from the photo. Extra details from me: ${text}`
      : 'Here is a photo of my meal. Identify every food item and estimate portions from the photo.';
  }
  return `What I ate: ${text}`;
}

function num(v: unknown): number {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

/**
 * Validates the tool input into a draft. Tolerant of loose types (strings for numbers), drops
 * nameless items, derives kcal from macros when the model left it out.
 */
export function parseMealToolInput(input: unknown): MealAnalysis {
  const obj = (Array.isArray(input) ? input[0] : input) as Record<string, unknown> | null;
  if (!obj || typeof obj !== 'object') throw new Error('invalid-response');
  const rawIngredients = Array.isArray(obj.ingredients) ? obj.ingredients : [];
  const ingredients: Ingredient[] = [];
  for (const raw of rawIngredients) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const name = str(r.name);
    if (!name) continue;
    const protein = num(r.protein_g ?? r.protein);
    const carbs = num(r.carbs_g ?? r.carbs);
    const fat = num(r.fat_g ?? r.fat);
    let kcal = num(r.kcal ?? r.calories);
    if (kcal === 0 && protein + carbs + fat > 0) kcal = 4 * protein + 4 * carbs + 9 * fat;
    const amount = num(r.amount) || 1;
    const unit = str(r.unit) || 'serving';
    const grams = num(r.grams);
    const conf = str(r.confidence).toLowerCase() as Confidence;
    const ing = fromTotals(
      {
        id: uid(),
        name,
        amount,
        unit,
        gramsPerUnit: unit === 'g' ? undefined : grams > 0 ? grams / amount : undefined,
        confidence: conf === 'high' || conf === 'medium' || conf === 'low' ? conf : undefined,
      },
      { kcal, protein, carbs, fat },
    );
    ing.ai = { amount, unit, kcal };
    ingredients.push(ing);
  }
  if (ingredients.length === 0) throw new Error('invalid-response');
  return {
    name: str(obj.meal_name) || str(obj.name) || ingredients[0].name,
    summary: str(obj.summary),
    notes: str(obj.notes),
    ingredients,
  };
}

/**
 * When the user saves an AI ingredient whose kcal-per-unit they changed by more than 5%,
 * remember it so the next prompt uses their value.
 */
export function correctionsFrom(ings: readonly Ingredient[], now = Date.now()): Correction[] {
  const out: Correction[] = [];
  for (const ing of ings) {
    if (!ing.ai || ing.ai.amount <= 0) continue;
    const aiPerUnit = ing.ai.kcal / ing.ai.amount;
    const perUnit = ing.per.kcal;
    if (ing.unit !== ing.ai.unit) continue;
    if (aiPerUnit === 0 && perUnit === 0) continue;
    const diff = Math.abs(perUnit - aiPerUnit) / Math.max(aiPerUnit, 1e-6);
    if (diff <= 0.05) continue;
    out.push({
      name: ing.name,
      amount: ing.amount,
      unit: ing.unit,
      kcal: perUnit * ing.amount,
      aiKcal: aiPerUnit * ing.amount,
      at: now,
    });
  }
  return out;
}

// ─── Workout photo (machine display) ─────────────────────────────────────────

const WORKOUT_TYPES: readonly WorkoutType[] = ['walk', 'run', 'cycle', 'strength', 'hiit', 'yoga', 'swim', 'other'];

export const WORKOUT_TOOL = {
  name: 'record_workout_display',
  description: 'Record the workout statistics visible on a gym machine display or fitness-app screen.',
  strict: true,
  input_schema: {
    type: 'object',
    properties: {
      machine: {
        type: 'string',
        description: 'Machine or app shown, e.g. Treadmill, Elliptical, Stationary bike, Rowing machine, Stair climber, Fitness app. "Unknown" if it is not a workout display.',
      },
      workout_type: {
        type: 'string',
        enum: WORKOUT_TYPES,
        description: 'Treadmill: "run" if the average speed is 8 km/h (5 mph) or more, else "walk". Bikes: "cycle". Elliptical, rower, stairs: "other".',
      },
      duration_min: { type: 'number', description: 'Workout time in minutes (convert mm:ss or h:mm:ss). 0 if not shown.' },
      distance_km: { type: 'number', description: 'Distance in km; convert miles (× 1.60934). 0 if not shown.' },
      calories: { type: 'number', description: 'Calories exactly as displayed. 0 if not shown.' },
      avg_speed: { type: 'string', description: 'Average speed or pace with the unit shown (e.g. "6.2 km/h", "8:30 min/mi"). Empty if not shown.' },
      incline_pct: { type: 'number', description: 'Incline/grade in %. 0 if not shown.' },
      level: { type: 'number', description: 'Resistance or level. 0 if not shown.' },
      avg_heart_rate: { type: 'number', description: 'Average heart rate in bpm. 0 if not shown.' },
      confidence: { type: 'number', description: '0–1: how sure you are of the readings. Below 0.5 if blurry or partly hidden; 0 if this is not a workout display.' },
      notes: { type: 'string', description: 'Anything else useful that is visible, one short sentence. Empty if none.' },
    },
    required: ['machine', 'workout_type', 'duration_min', 'distance_km', 'calories', 'avg_speed', 'incline_pct', 'level', 'avg_heart_rate', 'confidence', 'notes'],
    additionalProperties: false,
  },
} as const;

export const WORKOUT_SYSTEM_PROMPT = `You read workout statistics from photos of gym machine displays (treadmill, elliptical, bike, rower, stair climber) and fitness-app screenshots.

Rules:
- Report only numbers you can actually see. Use 0 (or an empty string) for anything not shown — never estimate a missing value.
- Read "summary" or "total" screens over live values when both are visible.
- Times like 32:15 are minutes:seconds (32.25 min); 1:05:00 is hours:minutes:seconds (65 min).
- Convert miles to km; keep speed/pace as text with the unit shown.
- If the photo is not a workout display, set machine to "Unknown" and confidence to 0.

Always answer by calling the record_workout_display tool.`;

/** Validates the tool input. Throws when the photo isn't a readable workout display. */
export function parseWorkoutToolInput(input: unknown): MachineReading {
  const obj = (Array.isArray(input) ? input[0] : input) as Record<string, unknown> | null;
  if (!obj || typeof obj !== 'object') throw new Error('invalid-response');
  const machine = str(obj.machine);
  const confidence = Math.min(1, num(obj.confidence));
  if (!machine || machine.toLowerCase() === 'unknown' || confidence < 0.3) throw new Error('unreadable');
  const type = str(obj.workout_type).toLowerCase() as WorkoutType;
  const opt = (v: unknown) => num(v) || undefined;
  return {
    machine,
    type: WORKOUT_TYPES.includes(type) ? type : undefined,
    durationMin: opt(obj.duration_min),
    distanceKm: opt(obj.distance_km),
    displayKcal: opt(obj.calories),
    avgSpeed: str(obj.avg_speed) || undefined,
    inclinePct: opt(obj.incline_pct),
    level: opt(obj.level),
    avgHeartRate: opt(obj.avg_heart_rate),
    confidence,
    notes: str(obj.notes) || undefined,
  };
}
