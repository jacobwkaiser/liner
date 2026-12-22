import type { User } from './types';

// Demo profiles personalize the shared library in this browser. They are not accounts.
export type Profile = Pick<User, 'name' | 'email' | 'handle' | 'avatar' | 'flair' | 'fx'>;
export type Profiles = { saved: Profile[]; active: string | null };
const KEY = 'orbit.profiles.v1';

/** Keep only the fields a profile may carry, so old or odd data never breaks the page. */
function cleanProfile(p: Profile): Profile {
  const out: Profile = { name: p.name.trim(), handle: p.handle.trim(), email: p.email.trim() };
  if (typeof p.avatar === 'string' && p.avatar.startsWith('data:image/')) out.avatar = p.avatar;
  if (typeof p.flair === 'string' && p.flair) out.flair = p.flair;
  if (typeof p.fx === 'string' && p.fx) out.fx = p.fx;
  return out;
}

export function readProfiles(): Profiles {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Array.isArray(value?.saved)) {
      const saved = value.saved
        .filter((p: Profile) =>
          [p?.name, p?.handle, p?.email].every((field) => typeof field === 'string' && field.trim()),
        )
        .map(cleanProfile);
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
