/**
 * Milestones, star points and unlocks for customization.
 *
 * Milestones use real library numbers, plus ratings from listeners only: your own rating
 * on your own song never counts toward a milestone or a star point. Locks apply to
 * customization only; every other part of orbit stays open to everyone.
 *
 * Listener stars earn star points. You can spend them to unlock a locked look early, or
 * to send a friend a flair or a reward (see GiftModal and lib/profileFlair.ts).
 */
import type { LibraryData, Project, StarLedger, Track } from './types';

/** Star points earned for every star a listener gives one of your songs. */
export const POINTS_PER_STAR = 2;

export type LibraryStats = {
  tracks: number;
  albums: number;
  plays: number;
  listeners: number;
  liveLinks: number;
  /** Tracks with your own 1–5 star rating. Never used for milestones. */
  rated: number;
  /** All star ratings from listeners on share links. Your own ratings do not count. */
  ratings: number;
  /** Sum of all listener stars. */
  listenerStars: number;
  /** Songs whose listener rating average is 4.5 or higher. */
  loved: number;
  /** How many listener ratings were 5 stars. */
  fiveStars: number;
  /** Songs with at least one listener rating. */
  ratedByListeners: number;
  /** Songs whose listener rating average is a perfect 5.0. */
  fiveStarSongs: number;
  /** Milestone ids unlocked early with star points. */
  unlocked: string[];
  /** Star points earned from listener stars. */
  pointsEarned: number;
  /** Star points spent on early unlocks and gifts. */
  pointsSpent: number;
  /** Star points you can spend now. */
  starPoints: number;
};

/** The only numbers a milestone goal can use. */
export type MilestoneMetric =
  | 'tracks'
  | 'albums'
  | 'plays'
  | 'listeners'
  | 'liveLinks'
  | 'ratings'
  | 'loved'
  | 'fiveStars'
  | 'ratedByListeners'
  | 'fiveStarSongs';

/** A look that can be locked. Palettes, nebulas and scenes carry their own id. */
export type FeatureId =
  | `palette:${string}`
  | `nebula:${string}`
  | `preset:${string}`
  | 'sun:companion'
  | 'sun:rings'
  | 'sun:rays'
  | 'sun:moon'
  | 'sky:aurora'
  | 'sky:milkyWay'
  | 'sky:meteorStorm'
  | 'sky:cosmicRift'
  | 'sun:eclipse'
  | 'orbits:pathGlow'
  | `flair:${string}`
  | `fx:${string}`
  | `trackFlair:${string}`
  | `albumFlair:${string}`
  | 'sun:flare'
  | 'sun:beams'
  | 'orbits:cometDust'
  | 'orbits:holo'
  | 'sky:starRain'
  | 'sky:pillars'
  | 'sky:solarWind';

export type MilestoneId =
  | 'first-light'
  | 'collector'
  | 'album-run'
  | 'on-repeat'
  | 'crowd'
  | 'word-of-mouth'
  | 'favorites'
  | 'playlist'
  | 'night-owl'
  | 'veteran'
  | 'good-ear'
  | 'five-star'
  | 'critical-darling'
  | 'cult-classic'
  | 'immortal'
  | 'legend'
  | 'first-fan'
  | 'getting-noticed'
  | 'chart-topper'
  | 'fan-club'
  | 'hype'
  | 'sellout';

export type MilestoneDef = {
  id: MilestoneId;
  name: string;
  /** The goal, written as a short instruction: "Add 10 tracks". */
  goal: string;
  /** What it unlocks. */
  reward: string;
  target: number;
  metric: MilestoneMetric;
  unit: string;
  /** Star points needed to unlock it early, before the goal is reached. */
  cost: number;
};

export const MILESTONES: MilestoneDef[] = [
  { id: 'first-light', name: 'First Light', goal: 'Add 1 track', reward: 'Neon sun palette', target: 1, metric: 'tracks', unit: 'tracks', cost: 100 },
  { id: 'collector', name: 'Collector', goal: 'Have 10 tracks', reward: 'Companion star', target: 10, metric: 'tracks', unit: 'tracks', cost: 150 },
  { id: 'album-run', name: 'Album Run', goal: 'Have 6 albums', reward: 'Halo rings', target: 6, metric: 'albums', unit: 'albums', cost: 150 },
  { id: 'on-repeat', name: 'On Repeat', goal: 'Reach 500 plays', reward: 'Light rays', target: 500, metric: 'plays', unit: 'plays', cost: 200 },
  { id: 'crowd', name: 'Growing Crowd', goal: 'Reach 250 listeners', reward: 'Orbiting moon', target: 250, metric: 'listeners', unit: 'listeners', cost: 200 },
  { id: 'word-of-mouth', name: 'Word of Mouth', goal: 'Have 10 live share links', reward: 'Orbit line glow', target: 10, metric: 'liveLinks', unit: 'live links', cost: 200 },
  { id: 'favorites', name: 'Rated', goal: 'Get 8 listener ratings', reward: 'Aurora sky', target: 8, metric: 'ratings', unit: 'ratings', cost: 120 },
  { id: 'playlist', name: 'Playlist Builder', goal: 'Have 15 tracks', reward: 'Twilight sun palette, Prism scene', target: 15, metric: 'tracks', unit: 'tracks', cost: 250 },
  { id: 'night-owl', name: 'Night Owl', goal: 'Reach 1,000 plays', reward: 'Milky Way band, Comet scene', target: 1000, metric: 'plays', unit: 'plays', cost: 300 },
  { id: 'veteran', name: 'Studio Veteran', goal: 'Have 20 tracks', reward: 'Gilded and Twilight nebulas, Binary scene', target: 20, metric: 'tracks', unit: 'tracks', cost: 400 },
  // Listener ratings: good ratings (loved songs) and lots of ratings
  { id: 'good-ear', name: 'Good Ear', goal: 'Have 5 songs loved by listeners (4.5+)', reward: 'Nova sun palette', target: 5, metric: 'loved', unit: 'loved songs', cost: 150 },
  { id: 'five-star', name: 'Five Star', goal: 'Get 12 listener ratings', reward: 'Prism halo and Nova sparks for your profile', target: 12, metric: 'ratings', unit: 'ratings', cost: 200 },
  { id: 'critical-darling', name: 'Critical Darling', goal: 'Have 8 songs loved by listeners (4.5+)', reward: 'Nova nebula, Meteor storm sky', target: 8, metric: 'loved', unit: 'loved songs', cost: 250 },
  { id: 'cult-classic', name: 'Cult Classic', goal: 'Get 30 listener ratings', reward: 'Cosmic rift sky, Meteor profile fx', target: 30, metric: 'ratings', unit: 'ratings', cost: 300 },
  { id: 'immortal', name: 'Immortal', goal: 'Get 60 listener ratings', reward: 'Eclipse sun, Eclipse profile ring', target: 60, metric: 'ratings', unit: 'ratings', cost: 400 },
  { id: 'legend', name: 'Legend', goal: 'Have 12 songs loved by listeners (4.5+)', reward: 'Black Sun and Rapture scenes, Legend halo, Warp fx', target: 12, metric: 'loved', unit: 'loved songs', cost: 500 },
  // Interaction milestones: unlock song and album cover flairs
  { id: 'first-fan', name: 'First Fan', goal: 'Get a 5-star rating from a listener', reward: 'Gold frame for songs and albums', target: 1, metric: 'fiveStars', unit: 'five-star ratings', cost: 80 },
  { id: 'getting-noticed', name: 'Getting Noticed', goal: 'Have 5 songs rated by listeners', reward: 'Star corners for songs, Gold ribbon for albums', target: 5, metric: 'ratedByListeners', unit: 'rated songs', cost: 120 },
  { id: 'chart-topper', name: 'Chart Topper', goal: 'Have 3 songs rated 5.0 by listeners', reward: 'Aurora glow for songs and albums', target: 3, metric: 'fiveStarSongs', unit: 'perfect songs', cost: 160 },
  { id: 'fan-club', name: 'Fan Club', goal: 'Get 10 five-star ratings from listeners', reward: 'Crown for songs and albums', target: 10, metric: 'fiveStars', unit: 'five-star ratings', cost: 220 },
  { id: 'hype', name: 'Hype', goal: 'Have 20 live share links', reward: 'Prism edge for songs, Holo sheen for albums', target: 20, metric: 'liveLinks', unit: 'live links', cost: 280 },
  { id: 'sellout', name: 'Sellout', goal: 'Get 25 five-star ratings from listeners', reward: 'Supernova for songs and albums', target: 25, metric: 'fiveStars', unit: 'five-star ratings', cost: 400 },
];

/**
 * Star shop: extra effects you can only buy with star points.
 * No milestone opens these; the only way to get one is to spend points earned from listener stars.
 */
export type StarShopItem = {
  id: string;
  feature: FeatureId;
  name: string;
  blurb: string;
  /** Star points to buy it. */
  cost: number;
};

export const STAR_SHOP: StarShopItem[] = [
  { id: 'shop:cometDust', feature: 'orbits:cometDust', name: 'Comet dust', blurb: 'Glowing dust trails behind every song cover in your orbit.', cost: 80 },
  { id: 'shop:solarFlare', feature: 'sun:flare', name: 'Solar flare', blurb: 'Burning loops of fire arc off your star and dance around it.', cost: 100 },
  { id: 'shop:starRain', feature: 'sky:starRain', name: 'Star rain', blurb: 'A slow rain of glittering stars falls across your sky.', cost: 120 },
  { id: 'shop:holoOrbits', feature: 'orbits:holo', name: 'Holo orbits', blurb: 'Your orbit lines flow with moving light.', cost: 140 },
  { id: 'shop:pulsarBeams', feature: 'sun:beams', name: 'Pulsar beams', blurb: 'Two bright beams sweep around your star like a lighthouse.', cost: 160 },
  { id: 'shop:lightPillars', feature: 'sky:pillars', name: 'Light pillars', blurb: 'Tall ribbons of light sway in the sky behind your system.', cost: 180 },
  { id: 'shop:solarWind', feature: 'sky:solarWind', name: 'Solar wind', blurb: 'Streams of light blow outward from your star across the galaxy.', cost: 220 },
];

/** Which milestone unlocks each look. Looks not listed here are always open, unless they are in the star shop. */
export const FEATURE_LOCKS: Partial<Record<FeatureId, MilestoneId>> = {
  'palette:neon': 'first-light',
  'sun:companion': 'collector',
  'sun:rings': 'album-run',
  'sun:rays': 'on-repeat',
  'sun:moon': 'crowd',
  'orbits:pathGlow': 'word-of-mouth',
  'sky:aurora': 'favorites',
  'palette:twilight': 'playlist',
  'preset:prism': 'playlist',
  'sky:milkyWay': 'night-owl',
  'preset:comet': 'night-owl',
  'nebula:gilded': 'veteran',
  'nebula:twilight': 'veteran',
  'preset:binary': 'veteran',
  // Rating milestones: good ratings and lots of ratings
  'palette:nova': 'good-ear',
  'flair:prism': 'five-star',
  'fx:nova': 'five-star',
  'nebula:nova': 'critical-darling',
  'sky:meteorStorm': 'critical-darling',
  'sky:cosmicRift': 'cult-classic',
  'fx:meteor': 'cult-classic',
  'sun:eclipse': 'immortal',
  'flair:eclipse': 'immortal',
  'preset:blacksun': 'legend',
  'preset:rapture': 'legend',
  'flair:legend': 'legend',
  'fx:warp': 'legend',
  // Profile avatar flair (frames) and fx (effects)
  'flair:gold': 'first-light',
  'flair:aurora': 'favorites',
  'flair:ember': 'word-of-mouth',
  'flair:crown': 'album-run',
  'flair:supernova': 'night-owl',
  'fx:glow': 'collector',
  'fx:sparkle': 'on-repeat',
  'fx:pulse': 'crowd',
  'fx:orbit': 'veteran',
  // Song and album cover flairs (interaction milestones)
  'trackFlair:gold': 'first-fan',
  'albumFlair:gold': 'first-fan',
  'trackFlair:stars': 'getting-noticed',
  'albumFlair:ribbon': 'getting-noticed',
  'trackFlair:aurora': 'chart-topper',
  'albumFlair:aurora': 'chart-topper',
  'trackFlair:crown': 'fan-club',
  'albumFlair:crown': 'fan-club',
  'trackFlair:prism': 'hype',
  'albumFlair:holo': 'hype',
  'trackFlair:nova': 'sellout',
  'albumFlair:nova': 'sellout',
};

const milestoneById = new Map(MILESTONES.map((m) => [m.id, m]));
const shopById = new Map(STAR_SHOP.map((s) => [s.id, s]));

/** Star points a milestone or a star shop item costs. */
function unlockCost(id: string): number {
  return milestoneById.get(id as MilestoneId)?.cost ?? shopById.get(id)?.cost ?? 0;
}

/** Anything with the library pieces the stats need: the API data or the raw database. */
export type StatsSource = {
  tracks: Track[];
  projects: Project[];
  shares: { active: boolean }[];
  stars?: StarLedger;
};

/** Listener stars for one track. */
function listenerAvg(track: Track): { avg: number; count: number } {
  const count = track.ratingsCount ?? 0;
  const sum = track.ratingsSum ?? 0;
  return { avg: count > 0 ? sum / count : 0, count };
}

export function libraryStats(data: StatsSource): LibraryStats {
  const tracks = data.tracks.filter((t) => !t.deletedAt);
  const albums = data.projects.filter((p) => !p.deletedAt);
  const liveLinks = data.shares.filter((s) => s.active).length;
  const listenerRatings = tracks.reduce((sum, t) => sum + (t.ratingsCount || 0), 0);
  const listenerStars = tracks.reduce((sum, t) => sum + (t.ratingsSum || 0), 0);
  const loved = tracks.filter((t) => {
    const r = listenerAvg(t);
    return r.count > 0 && r.avg >= 4.5;
  }).length;
  const fiveStars = tracks.reduce((sum, t) => sum + (t.ratingsFive || 0), 0);
  const ratedByListeners = tracks.filter((t) => (t.ratingsCount || 0) > 0).length;
  const fiveStarSongs = tracks.filter((t) => {
    const r = listenerAvg(t);
    return r.count > 0 && r.avg >= 4.995;
  }).length;
  const unlocked = data.stars?.unlocked ?? [];
  const gifts = data.stars?.gifts ?? [];
  const pointsEarned = listenerStars * POINTS_PER_STAR;
  const pointsSpent = gifts.reduce((sum, g) => sum + Math.max(0, g.cost || 0), 0) + unlocked.reduce((sum, id) => sum + unlockCost(id), 0);
  return {
    tracks: tracks.length,
    albums: albums.length,
    plays: tracks.reduce((sum, t) => sum + (t.plays || 0), 0),
    listeners: tracks.reduce((sum, t) => sum + (t.listeners || 0), 0),
    liveLinks,
    rated: tracks.filter((t) => (t.rating ?? 0) > 0).length,
    ratings: listenerRatings,
    listenerStars,
    loved,
    fiveStars,
    ratedByListeners,
    fiveStarSongs,
    unlocked: [...unlocked],
    pointsEarned,
    pointsSpent,
    starPoints: Math.max(0, pointsEarned - pointsSpent),
  };
}

export type MilestoneState = MilestoneDef & {
  current: number;
  done: boolean;
  /** True when it was unlocked early with star points instead of earned. */
  bought: boolean;
  /** 0..1 */
  pct: number;
};

export function milestoneStates(stats: LibraryStats): MilestoneState[] {
  return MILESTONES.map((m) => {
    const current = stats[m.metric];
    const reached = current >= m.target;
    const bought = !reached && stats.unlocked.includes(m.id);
    const done = reached || bought;
    return { ...m, current, done, bought, pct: reached ? 1 : Math.min(1, Math.max(0, current / m.target)) };
  });
}

export type FeatureLock = {
  locked: boolean;
  milestone?: MilestoneDef;
  current?: number;
  /** Set when the look is sold in the star shop instead of opened by a milestone. */
  shop?: StarShopItem;
};

/** Is this look locked for these numbers? If yes, shows the milestone and how close you are, or the star shop item. */
export function featureLock(feature: FeatureId, stats: LibraryStats): FeatureLock {
  const id = FEATURE_LOCKS[feature];
  if (id) {
    const milestone = milestoneById.get(id);
    if (milestone) {
      const current = stats[milestone.metric];
      if (current >= milestone.target || stats.unlocked.includes(milestone.id)) {
        return { locked: false, milestone, current };
      }
      return { locked: true, milestone, current };
    }
  }
  const shop = STAR_SHOP.find((s) => s.feature === feature);
  if (shop && !stats.unlocked.includes(shop.id)) return { locked: true, shop };
  return { locked: false };
}

/** "Add 10 tracks (9/10)" or "Unlock in the star shop (80 ★)" for lock hints. */
export function lockNote(lock: FeatureLock): string {
  if (!lock.locked) return '';
  if (lock.shop) return `Unlock in the star shop (${lock.shop.cost} ★)`;
  if (!lock.milestone) return '';
  return `${lock.milestone.goal} (${Math.min(lock.current ?? 0, lock.milestone.target)}/${lock.milestone.target})`;
}

export type { LibraryData };
