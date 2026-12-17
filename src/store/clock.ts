import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { startOfDay } from '@/domain/dates';

/**
 * Today's date as state, so screens never read the clock during render (keeps them pure for the
 * React Compiler) and still roll over at midnight or when the app returns from the background.
 */
const useClock = create<{ today: number }>(() => ({ today: startOfDay(Date.now()).getTime() }));

function tick() {
  const today = startOfDay(Date.now()).getTime();
  if (today !== useClock.getState().today) useClock.setState({ today });
}

export function useToday(): number {
  return useClock((s) => s.today);
}

/** Mounted once at the root. */
export function useClockSync() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const next = new Date(startOfDay(Date.now()));
      next.setDate(next.getDate() + 1);
      timer = setTimeout(() => {
        tick();
        schedule();
      }, next.getTime() - Date.now() + 1000);
    };
    schedule();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') tick();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, []);
}
