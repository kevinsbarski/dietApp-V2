import { create } from 'zustand';

import { isSameDay, withDate } from '@/domain/dates';
import type { EntrySource, Ingredient } from '@/domain/types';

export type MealDraft = {
  name: string;
  note?: string;
  category: string;
  eatenAt: number;
  ingredients: Ingredient[];
  aiNotes?: string;
  source: EntrySource;
};

/** Hand-off from the Log sheet to the review screen (not persisted). */
export const useDraft = create<{ draft: MealDraft | null; photoUri: string | null }>(() => ({
  draft: null,
  photoUri: null,
}));

/** Time for a new log: now, or now's clock on the day Today is showing. */
export function defaultLogTime(viewDay: number) {
  return isSameDay(viewDay, Date.now()) ? Date.now() : withDate(viewDay, Date.now());
}
