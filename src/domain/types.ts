export type Nutrients = {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
};

export type Confidence = 'high' | 'medium' | 'low';

/**
 * Nutrition is stored per 1 unit, so changing `amount` rescales everything and a hand-edited
 * kcal value survives later quantity changes (V1 recomputed from the original AI numbers and
 * silently threw manual edits away).
 */
export type Ingredient = {
  id: string;
  name: string;
  amount: number;
  unit: string;
  per: Nutrients;
  gramsPerUnit?: number;
  confidence?: Confidence;
  /** What the AI originally said, so a correction can be learned on save. */
  ai?: { amount: number; unit: string; kcal: number };
};

export type BuiltInCategory = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type Category = {
  id: string;
  name: string;
  icon: string;
  builtIn: boolean;
};

export type EntrySource = 'ai-text' | 'ai-photo' | 'manual' | 'saved';

export type FoodEntry = {
  id: string;
  name: string;
  note?: string;
  eatenAt: number;
  category: string;
  ingredients: Ingredient[];
  source: EntrySource;
  savedMealId?: string;
  createdAt: number;
};

export type SavedMeal = {
  id: string;
  name: string;
  note?: string;
  category: string;
  ingredients: Ingredient[];
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
  lastLoggedAt?: number;
  logCount: number;
};

export type WorkoutType = 'walk' | 'run' | 'cycle' | 'strength' | 'hiit' | 'yoga' | 'swim' | 'other';
export type Intensity = 'low' | 'medium' | 'high';

/** What a photo of a machine display (treadmill, bike, rower…) or fitness-app screen showed. */
export type MachineReading = {
  machine: string;
  type?: WorkoutType;
  durationMin?: number;
  distanceKm?: number;
  /** Calories as the display shows them — usually gross (resting energy included). */
  displayKcal?: number;
  avgSpeed?: string;
  inclinePct?: number;
  level?: number;
  avgHeartRate?: number;
  confidence: number;
  notes?: string;
};

export type Workout = {
  id: string;
  type: WorkoutType;
  name: string;
  startedAt: number;
  endedAt: number;
  /** Moving time, pauses excluded. */
  activeSec: number;
  distanceM?: number;
  /** Part of `distanceM` estimated from steps because GPS had no fix there. */
  estimatedM?: number;
  kcal: number;
  steps?: number;
  elevationGainM?: number;
  intensity?: Intensity;
  source: 'tracked' | 'manual';
  hasRoute: boolean;
  notes?: string;
  /** File name of an attached photo (see services/workoutPhotos). */
  photo?: string;
  /** Stats read from that photo. */
  reading?: MachineReading;
};

/** [latitude, longitude, unix ms, altitude m | null] — compact so long routes stay small. */
export type RoutePoint = [number, number, number, number | null];

export type WeightEntry = {
  id: string;
  at: number;
  kg: number;
  source?: 'manual' | 'health';
  /** HealthKit sample id, so a weigh-in is imported once. */
  hkId?: string;
};

export type Sex = 'male' | 'female';

/** Body fields Apple Health can fill in. Weight is tracked through the weight log instead. */
export type BodyField = 'heightCm' | 'age' | 'sex';
export type FieldSource = 'health' | 'manual';
export type CalorieMode = 'smart' | 'fixed';
/** Everyday activity outside logged workouts. */
export type ActivityLevel = 'sedentary' | 'light' | 'active' | 'very';

export type Profile = {
  name: string;
  sex: Sex;
  age: number;
  /** From Apple Health's date of birth; when set (and age isn't overridden) age is derived from it. */
  birthDate?: number;
  /** Where each body field came from. 'manual' means the user typed it and Health won't overwrite it. */
  bodySource?: Partial<Record<BodyField, FieldSource>>;
  heightCm: number;
  weightKg: number;
  goalWeightKg: number;
  weeklyLossKg: number;
  proteinTarget: number;
  stepGoal: number;
  burnGoal: number;
  calorieMode: CalorieMode;
  fixedGoal: number;
  activityLevel: ActivityLevel;
  foodNotes: string;
};

export type Correction = {
  name: string;
  amount: number;
  unit: string;
  kcal: number;
  aiKcal: number;
  at: number;
};

export type AiModel = 'claude-opus-5-5' | 'claude-sonnet-5-5' | 'claude-haiku-5-5';

/** Where a day's step count came from. */
export type StepsSource = 'health' | 'pedometer' | 'none';

export type DayActivity = {
  steps: number;
  stepsSource?: StepsSource;
  /** Apple Health active energy so far that day; null when Health has none to share. */
  healthActiveKcal: number | null;
};
