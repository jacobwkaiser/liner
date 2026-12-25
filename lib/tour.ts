/**
 * The tutorial for new people. It is remembered in this browser only: signing up plans it, and it
 * picks up where it was after a reload. The account's `onboarded` mark belongs to the full version.
 */
export const STEPS = ['welcome', 'add', 'play', 'warp', 'visit', 'back', 'share', 'end'] as const;
export type TourStep = (typeof STEPS)[number];

const KEY = 'orbit.tour';

export function saveTour(userId: string, step: TourStep | null) {
  try {
    if (step) localStorage.setItem(KEY, JSON.stringify({ userId, step }));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage may be off. The tutorial still runs until the page is reloaded.
  }
}

/** Where this person is in the tutorial, or null when they have none to do. */
export function readTour(userId: string): TourStep | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { userId?: string; step?: TourStep } | null;
    return saved?.userId === userId && saved.step && STEPS.includes(saved.step) ? saved.step : null;
  } catch {
    return null;
  }
}
