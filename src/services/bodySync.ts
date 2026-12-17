import { ageFromBirthDate, type BodySyncResult } from '@/domain/body';
import { useApp } from '@/store/app';
import { readHealthBody } from './health';

let last = 0;
let inflight: Promise<BodySyncResult | null> | null = null;

/**
 * Pulls height, date of birth, sex and weigh-ins from Apple Health into the profile.
 * Returns null when Health isn't connected/available — the typed profile is then left as is.
 * `force` re-applies Health over fields the user had overridden ("Use Apple Health").
 */
export function syncBodyFromHealth(opts: { force?: boolean; minIntervalMs?: number } = {}): Promise<BodySyncResult | null> {
  if (inflight) return inflight;
  if (opts.minIntervalMs && Date.now() - last < opts.minIntervalMs) return Promise.resolve(null);
  inflight = (async () => {
    try {
      const body = await readHealthBody();
      if (!body) return null;
      last = Date.now();
      return useApp.getState().applyHealthBodyData(body, opts.force);
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** Keeps age right across birthdays even when Health isn't reachable today. */
export function refreshDerivedAge() {
  const { profile, setProfile } = useApp.getState();
  if (profile.bodySource?.age !== 'health' || profile.birthDate == null) return;
  const age = ageFromBirthDate(profile.birthDate);
  if (age !== profile.age) setProfile({ age });
}
