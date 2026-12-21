import type { User } from './types';

// Demo profiles personalize the shared library in this browser. They are not accounts.
export type Profile = Pick<User, 'name' | 'email' | 'handle'>;
export type Profiles = { saved: Profile[]; active: string | null };
const KEY = 'orbit.profiles.v1';

export function readProfiles(): Profiles {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Array.isArray(value?.saved)) {
      const saved = value.saved.filter((p: Profile) =>
        [p?.name, p?.handle, p?.email].every((field) => typeof field === 'string' && field.trim()),
      );
      return { saved, active: value.active };
    }
  } catch {
    // Missing or unavailable storage should never prevent a first visit.
  }
  return { saved: [], active: null };
}

export function saveProfiles(profiles: Profiles) {
  try {
    localStorage.setItem(KEY, JSON.stringify(profiles));
    return true;
  } catch {
    return false;
  }
}
