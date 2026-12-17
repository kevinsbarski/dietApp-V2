import type { WorkoutType } from '@/domain/types';
import type { IconName } from './ui';

export const WORKOUT_META: Record<WorkoutType, { label: string; icon: IconName }> = {
  walk: { label: 'Walk', icon: 'figure.walk' },
  run: { label: 'Run', icon: 'figure.run' },
  cycle: { label: 'Cycle', icon: 'figure.outdoor.cycle' },
  strength: { label: 'Strength', icon: 'dumbbell' },
  hiit: { label: 'HIIT', icon: 'figure.highintensity.intervaltraining' },
  yoga: { label: 'Yoga', icon: 'figure.yoga' },
  swim: { label: 'Swim', icon: 'figure.pool.swim' },
  other: { label: 'Other', icon: 'figure.mixed.cardio' },
};

export const WORKOUT_TYPES: WorkoutType[] = ['walk', 'run', 'strength', 'cycle', 'hiit', 'yoga', 'swim', 'other'];

export const CATEGORY_ICON: Record<string, IconName> = {
  breakfast: 'sunrise',
  lunch: 'sun.max',
  dinner: 'moon',
  snack: 'carrot',
};
