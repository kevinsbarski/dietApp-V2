import { Directory, File, Paths } from 'expo-file-system';

import { uid } from '@/domain/seed';

/**
 * Workout photos live in the app's Documents folder (the picker's copy is in Caches, which iOS
 * may purge). Only the file name is stored with the workout — the container path changes between
 * app updates, so the full URI is rebuilt when needed.
 */
function folder(): Directory {
  const dir = new Directory(Paths.document, 'workout-photos');
  if (!dir.exists) dir.create({ idempotent: true, intermediates: true });
  return dir;
}

/** Copies a picked photo into permanent storage and returns its file name. */
export function keepWorkoutPhoto(sourceUri: string): string {
  const name = `${uid()}.jpg`;
  new File(sourceUri).copySync(new File(folder(), name));
  return name;
}

export function workoutPhotoUri(name: string): string {
  return new File(folder(), name).uri;
}

export function deleteWorkoutPhoto(name: string) {
  try {
    const file = new File(folder(), name);
    if (file.exists) file.delete();
  } catch {
    // already gone
  }
}
