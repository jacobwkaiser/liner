/**
 * The Showcase star system: a small orbit that shows off your best work.
 * It holds your curated picks (pinned songs) first, then your top-rated songs.
 * The same picks are highlighted in Music stats.
 */
import { makeLook, type Customization } from './customize';
import { combinedRating } from './format';
import type { Track } from './types';

/** The most songs that orbit the Showcase star. */
export const SHOWCASE_LIMIT = 8;

/** A track counts as a top-rated pick when its combined rating is this high or more. */
export const LOVED_AVG = 4.5;
/** The lowest average that still earns a place in the Showcase. */
export const SHOWCASE_MIN_AVG = 4;

/** The songs for the Showcase star: pinned picks first, then the best-rated songs. */
export function showcaseTracks(tracks: Track[]): Track[] {
  const live = tracks.filter((t) => !t.deletedAt);
  const picks = live.filter((t) => t.pinned);
  const rated = live
    .filter((t) => {
      const r = combinedRating(t);
      return r.count > 0 && r.avg >= SHOWCASE_MIN_AVG;
    })
    .sort((a, b) => {
      const ra = combinedRating(a);
      const rb = combinedRating(b);
      return rb.avg - ra.avg || rb.count - ra.count || (b.plays || 0) - (a.plays || 0);
    });
  const out: Track[] = [];
  const seen = new Set<string>();
  for (const t of [...picks, ...rated]) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
    if (out.length >= SHOWCASE_LIMIT) break;
  }
  // Nothing pinned or rated yet: show the most played songs, so the star is never empty.
  if (out.length === 0) {
    return [...live].sort((a, b) => (b.plays || 0) - (a.plays || 0)).slice(0, Math.min(5, live.length));
  }
  return out;
}

/** The Showcase star's own fixed look, so it stands apart from your system and your friends. */
export const SHOWCASE_LOOK: Customization = makeLook({
  sun: {
    preset: 'gold',
    core: '#fff8d6',
    mid: '#ffd23f',
    edge: '#a86a00',
    glow: '#ffc93c',
    rings: true,
    rays: true,
    glowStrength: 1.2,
    pulse: 1.1,
  },
  orbits: {
    spread: 1.06,
    tilt: 1.08,
    speed: 0.95,
    shape: 'rounded',
    halo: true,
    labels: true,
    pathTint: '#ffe7a6',
    pathOpacity: 0.3,
    pathStyle: 'dashed',
    pathGlow: true,
  },
  sky: {
    background: '#08040c',
    nebulaTone: 'gilded',
    nebulaOpacity: 0.9,
    nebulaSpeed: 0.85,
    starTint: '#fff1d6',
    starDensity: 1.25,
    starBrightness: 1.08,
    shooting: 0.6,
    aurora: 0.3,
    twinkle: 1.05,
  },
  motion: { autoOrbit: true, autoSpeed: 0.35, depthBlur: 1.1 },
});
