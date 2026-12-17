import { create } from 'zustand';

import { startOfDay } from '@/domain/dates';

/** The day Today is showing; new logs default onto it (V1 always logged to today). */
export const useViewDay = create<{ day: number; mode: 'day' | 'week'; dir: 'next' | 'prev' | 'none' }>(() => ({
  day: startOfDay(Date.now()).getTime(),
  mode: 'day',
  dir: 'none',
}));

export function setViewDay(day: Date | number) {
  const next = startOfDay(day).getTime();
  const cur = useViewDay.getState().day;
  useViewDay.setState({ day: next, dir: next > cur ? 'next' : next < cur ? 'prev' : 'none' });
}

export function setViewMode(mode: 'day' | 'week') {
  useViewDay.setState({ mode, dir: 'none' });
}
