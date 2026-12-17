import Storage from 'expo-sqlite/kv-store';
import { createJSONStorage } from 'zustand/middleware';

import type { RoutePoint } from '@/domain/types';

/** SQLite-backed key-value store; survives restarts and app updates. */
export const sqliteJSONStorage = createJSONStorage(() => ({
  getItem: (key: string) => Storage.getItem(key),
  setItem: (key: string, value: string) => Storage.setItem(key, value),
  removeItem: (key: string) => Storage.removeItem(key),
}));

/** Routes live under their own keys so the main state blob stays small. */
const routeKey = (id: string) => `route:${id}`;

export async function saveRoute(id: string, points: readonly RoutePoint[]): Promise<void> {
  await Storage.setItem(routeKey(id), JSON.stringify(points));
}

export async function loadRoute(id: string): Promise<RoutePoint[]> {
  const raw = await Storage.getItem(routeKey(id));
  if (!raw) return [];
  try {
    return JSON.parse(raw) as RoutePoint[];
  } catch {
    return [];
  }
}

export async function deleteRoute(id: string): Promise<void> {
  await Storage.removeItem(routeKey(id));
}

export function getItemSync(key: string): string | null {
  return Storage.getItemSync(key);
}

export function setItemSync(key: string, value: string): void {
  Storage.setItemSync(key, value);
}

export function removeItemSync(key: string): void {
  Storage.removeItemSync(key);
}
