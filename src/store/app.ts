import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { dedupeCorrections } from '@/domain/ai';
import { applyHealthBody, type BodySyncResult, type HealthBody } from '@/domain/body';
import { BUILT_IN_CATEGORIES, DEFAULT_PROFILE, seedSavedMeals, uid } from '@/domain/seed';
import type {
  AiModel,
  Category,
  Correction,
  FoodEntry,
  Ingredient,
  Profile,
  RoutePoint,
  SavedMeal,
  WeightEntry,
  Workout,
} from '@/domain/types';
import { deleteRoute, saveRoute, sqliteJSONStorage } from './storage';

type NewEntry = Omit<FoodEntry, 'id' | 'createdAt'>;

type AppState = {
  hydrated: boolean;
  onboarded: boolean;
  profile: Profile;
  entries: FoodEntry[];
  savedMeals: SavedMeal[];
  categories: Category[];
  workouts: Workout[];
  weights: WeightEntry[];
  corrections: Correction[];
  aiModel: AiModel;
  healthEnabled: boolean;
  /** Last time body data came from Apple Health, and what it filled in. */
  bodySync: BodySyncResult | null;

  addEntry: (entry: NewEntry) => FoodEntry;
  updateEntry: (id: string, patch: Partial<FoodEntry>) => void;
  deleteEntry: (id: string) => FoodEntry | undefined;
  restoreEntry: (entry: FoodEntry) => void;
  logSavedMeal: (id: string, eatenAt: number) => FoodEntry | undefined;
  relogEntry: (id: string, eatenAt: number) => FoodEntry | undefined;

  saveMeal: (meal: Omit<SavedMeal, 'id' | 'createdAt' | 'updatedAt' | 'logCount' | 'favorite'> & Partial<Pick<SavedMeal, 'id' | 'favorite'>>) => SavedMeal;
  deleteSavedMeal: (id: string) => SavedMeal | undefined;
  restoreSavedMeal: (meal: SavedMeal) => void;
  toggleFavorite: (id: string) => void;
  duplicateSavedMeal: (id: string) => SavedMeal | undefined;

  addCategory: (name: string, icon: string) => Category;
  updateCategory: (id: string, patch: Partial<Pick<Category, 'name' | 'icon'>>) => void;
  deleteCategory: (id: string) => void;

  addWorkout: (workout: Omit<Workout, 'id'>, route?: readonly RoutePoint[]) => Promise<Workout>;
  updateWorkout: (id: string, patch: Partial<Workout>) => void;
  deleteWorkout: (id: string) => Workout | undefined;
  restoreWorkout: (workout: Workout) => void;

  addWeight: (kg: number, at: number) => void;
  deleteWeight: (id: string) => void;

  setProfile: (patch: Partial<Profile>) => void;
  completeOnboarding: () => void;
  addCorrections: (list: Correction[]) => void;
  clearCorrections: () => void;
  setAiModel: (model: AiModel) => void;
  setHealthEnabled: (value: boolean) => void;
  applyHealthBodyData: (health: HealthBody, force?: boolean) => BodySyncResult;
};

const byTime = (a: FoodEntry, b: FoodEntry) => a.eatenAt - b.eatenAt;

/** Fresh ids so a logged copy never shares ingredient ids with its saved meal. */
function cloneIngredients(ings: readonly Ingredient[]): Ingredient[] {
  return ings.map((i) => ({ ...i, id: uid(), per: { ...i.per } }));
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      onboarded: false,
      profile: DEFAULT_PROFILE,
      entries: [],
      savedMeals: seedSavedMeals(),
      categories: [],
      workouts: [],
      weights: [],
      corrections: [],
      aiModel: 'claude-sonnet-5-5',
      healthEnabled: false,
      bodySync: null,

      addEntry: (input) => {
        const entry: FoodEntry = { ...input, id: uid(), createdAt: Date.now() };
        set((s) => ({ entries: [...s.entries, entry].sort(byTime) }));
        return entry;
      },
      updateEntry: (id, patch) =>
        set((s) => ({ entries: s.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)).sort(byTime) })),
      deleteEntry: (id) => {
        const entry = get().entries.find((e) => e.id === id);
        set((s) => ({ entries: s.entries.filter((e) => e.id !== id) }));
        return entry;
      },
      restoreEntry: (entry) => set((s) => ({ entries: [...s.entries.filter((e) => e.id !== entry.id), entry].sort(byTime) })),

      logSavedMeal: (id, eatenAt) => {
        const meal = get().savedMeals.find((m) => m.id === id);
        if (!meal) return undefined;
        const entry = get().addEntry({
          name: meal.name,
          note: meal.note,
          eatenAt,
          category: meal.category,
          ingredients: cloneIngredients(meal.ingredients),
          source: 'saved',
          savedMealId: meal.id,
        });
        set((s) => ({
          savedMeals: s.savedMeals.map((m) =>
            m.id === id ? { ...m, logCount: m.logCount + 1, lastLoggedAt: Date.now() } : m,
          ),
        }));
        return entry;
      },
      relogEntry: (id, eatenAt) => {
        const src = get().entries.find((e) => e.id === id);
        if (!src) return undefined;
        return get().addEntry({
          name: src.name,
          note: src.note,
          eatenAt,
          category: src.category,
          ingredients: cloneIngredients(src.ingredients),
          source: src.source,
          savedMealId: src.savedMealId,
        });
      },

      saveMeal: (input) => {
        const now = Date.now();
        const existing = input.id ? get().savedMeals.find((m) => m.id === input.id) : undefined;
        const meal: SavedMeal = existing
          ? { ...existing, ...input, id: existing.id, updatedAt: now }
          : {
              ...input,
              id: uid(),
              ingredients: cloneIngredients(input.ingredients),
              favorite: input.favorite ?? false,
              createdAt: now,
              updatedAt: now,
              logCount: 0,
            };
        set((s) => ({
          savedMeals: existing ? s.savedMeals.map((m) => (m.id === meal.id ? meal : m)) : [...s.savedMeals, meal],
        }));
        return meal;
      },
      deleteSavedMeal: (id) => {
        const meal = get().savedMeals.find((m) => m.id === id);
        set((s) => ({ savedMeals: s.savedMeals.filter((m) => m.id !== id) }));
        return meal;
      },
      restoreSavedMeal: (meal) => set((s) => ({ savedMeals: [...s.savedMeals.filter((m) => m.id !== meal.id), meal] })),
      toggleFavorite: (id) =>
        set((s) => ({ savedMeals: s.savedMeals.map((m) => (m.id === id ? { ...m, favorite: !m.favorite } : m)) })),
      duplicateSavedMeal: (id) => {
        const meal = get().savedMeals.find((m) => m.id === id);
        if (!meal) return undefined;
        return get().saveMeal({
          name: `${meal.name} copy`,
          note: meal.note,
          category: meal.category,
          ingredients: meal.ingredients,
        });
      },

      addCategory: (name, icon) => {
        const cat: Category = { id: uid(), name: name.trim(), icon, builtIn: false };
        set((s) => ({ categories: [...s.categories, cat] }));
        return cat;
      },
      updateCategory: (id, patch) =>
        set((s) => ({ categories: s.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
      deleteCategory: (id) =>
        set((s) => ({
          categories: s.categories.filter((c) => c.id !== id),
          savedMeals: s.savedMeals.map((m) => (m.category === id ? { ...m, category: 'snack' } : m)),
          entries: s.entries.map((e) => (e.category === id ? { ...e, category: 'snack' } : e)),
        })),

      addWorkout: async (input, route) => {
        const workout: Workout = { ...input, id: uid(), hasRoute: !!route && route.length > 1 };
        if (workout.hasRoute && route) await saveRoute(workout.id, route);
        set((s) => ({ workouts: [...s.workouts, workout].sort((a, b) => a.startedAt - b.startedAt) }));
        return workout;
      },
      updateWorkout: (id, patch) =>
        set((s) => ({
          workouts: s.workouts.map((w) => (w.id === id ? { ...w, ...patch } : w)).sort((a, b) => a.startedAt - b.startedAt),
        })),
      deleteWorkout: (id) => {
        const workout = get().workouts.find((w) => w.id === id);
        set((s) => ({ workouts: s.workouts.filter((w) => w.id !== id) }));
        return workout;
      },
      restoreWorkout: (workout) =>
        set((s) => ({
          workouts: [...s.workouts.filter((w) => w.id !== workout.id), workout].sort((a, b) => a.startedAt - b.startedAt),
        })),

      addWeight: (kg, at) => {
        const entry: WeightEntry = { id: uid(), kg, at, source: 'manual' };
        set((s) => {
          const weights = [...s.weights, entry].sort((a, b) => a.at - b.at);
          const newest = weights[weights.length - 1];
          return { weights, profile: { ...s.profile, weightKg: newest.kg } };
        });
      },
      deleteWeight: (id) =>
        set((s) => {
          const weights = s.weights.filter((w) => w.id !== id);
          const newest = weights[weights.length - 1];
          return { weights, profile: newest ? { ...s.profile, weightKg: newest.kg } : s.profile };
        }),

      setProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),
      completeOnboarding: () => set({ onboarded: true }),
      addCorrections: (list) =>
        set((s) => ({ corrections: dedupeCorrections([...list, ...s.corrections]).slice(0, 80) })),
      clearCorrections: () => set({ corrections: [] }),
      setAiModel: (aiModel) => set({ aiModel }),
      setHealthEnabled: (healthEnabled) => set({ healthEnabled }),
      applyHealthBodyData: (health, force) => {
        const { profile, weights, result } = applyHealthBody(get().profile, get().weights, health, { force });
        set({ profile, weights, bodySync: result });
        return result;
      },
    }),
    {
      name: 'myway-v2',
      version: 1,
      storage: sqliteJSONStorage,
      partialize: ({ hydrated: _h, ...rest }) => rest,
      // New profile fields get their defaults when an older saved state loads.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        return { ...current, ...p, profile: { ...DEFAULT_PROFILE, ...p.profile } };
      },
      onRehydrateStorage: () => () => {
        useApp.setState({ hydrated: true });
      },
    },
  ),
);

export function deleteWorkoutRoute(id: string) {
  return deleteRoute(id);
}

export function allCategories(custom: readonly Category[]): Category[] {
  return [...BUILT_IN_CATEGORIES, ...custom];
}

export function categoryName(id: string, custom: readonly Category[]): string {
  return allCategories(custom).find((c) => c.id === id)?.name ?? 'Meal';
}
