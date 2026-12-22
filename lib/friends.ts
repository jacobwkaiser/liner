import seed from '@/data/seed.json';
import { makeLook, type Customization, type OrbitSettings, type SkySettings, type SunSettings } from './customize';
import type { Track } from './types';

/**
 * Placeholder friends for the galaxy view. There are no accounts or follows yet, so these are
 * made-up people whose tracks borrow the demo audio and covers. Swap this module for a real
 * "friends" API later; the home screen only needs a name, a spot in the galaxy and some tracks.
 *
 * Each friend also picked their own look for their system: star, orbits and sky. Your
 * customizations never touch these. When you visit a friend, their system and sky show
 * exactly what they chose.
 */

export type Friend = {
  id: string;
  name: string;
  handle: string;
  /** where their system sits in the galaxy, in world units; yours is at 0,0,0 */
  pos: [number, number, number];
  /** the look this friend chose for their own system and sky */
  look: Customization;
  tracks: Track[];
  /** the track this friend is listening to right now */
  nowPlayingId: string;
};

const base = seed.tracks as unknown as Track[];

function make(friendId: string, name: string, n: number, baseIndex: number, title: string, coverIndex: number): Track {
  const b = base[baseIndex % base.length];
  const cover = base[coverIndex % base.length].artwork;
  // Fixed demo numbers per friend track, so zooming into a friend's star shows real stats.
  const rnd = (k: number) => {
    let h = 2166136261;
    const s = `${friendId}:${n}:${k}`;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return (h >>> 0) / 4294967296;
  };
  const plays = 60 + Math.round(rnd(1) * 1400);
  const listeners = Math.round(8 + rnd(2) * 180);
  const ratingsCount = 2 + Math.round(rnd(3) * 22);
  const avg = 3.5 + rnd(4) * 1.5; // 3.5 to 5.0 stars from listeners
  const ratingsSum = Math.round(avg * ratingsCount);
  const ratingsFive = Math.max(0, Math.min(ratingsCount, Math.round(ratingsCount * Math.max(0, (avg - 3.4) / 1.6))));
  return {
    ...b,
    id: `fr_${friendId}_${n}`,
    title,
    artist: name,
    artwork: cover,
    projectId: null,
    folderId: null,
    favorite: false,
    rating: 0,
    ratingsSum,
    ratingsCount,
    ratingsFive,
    notes: '',
    plays,
    listeners,
    deletedAt: null,
    versions: [],
  };
}

/** Turn a glow written as "r,g,b" into a hex colour. */
function rgbHex(rgb: string): string {
  return `#${rgb
    .split(',')
    .map((n) => Math.min(255, Math.max(0, Math.round(Number(n.trim())))).toString(16).padStart(2, '0'))
    .join('')}`;
}

/** Build a friend's chosen look from their sun stops (light to dark), glow and their picks. */
function friendLook(
  stops: [string, string, string, string, string],
  glow: string,
  picks: { sun?: Partial<SunSettings>; orbits: Partial<OrbitSettings>; sky: Partial<SkySettings> },
): Customization {
  return makeLook({
    sun: { preset: 'custom', core: stops[0], mid: stops[2], edge: stops[4], glow: rgbHex(glow), ...picks.sun },
    orbits: picks.orbits,
    sky: picks.sky,
  });
}

function friend(
  id: string,
  name: string,
  handle: string,
  angle: number,
  radius: number,
  lift: number,
  look: Customization,
  titles: [string, number, number][],
  /** index of the track this friend is listening to now */
  nowPlaying: number,
): Friend {
  const tracks = titles.map(([title, baseIndex, coverIndex], i) => make(id, name, i, baseIndex, title, coverIndex));
  return {
    id,
    name,
    handle,
    pos: [Math.cos(angle) * radius, lift, Math.sin(angle) * radius],
    look,
    tracks,
    nowPlayingId: tracks[Math.min(tracks.length - 1, Math.max(0, nowPlaying))].id,
  };
}

export const FRIENDS: Friend[] = [
  friend(
    'jules',
    'Jules Okafor',
    'julesplays',
    0.45,
    64,
    7,
    friendLook(['#f4f9ff', '#b6d4ff', '#6c9cff', '#3a62d8', '#1f3a9c'], '120,170,255', {
      sun: { size: 1.04, glowStrength: 1.15, churn: 0.85, pulse: 0.9 },
      orbits: {
        spread: 1.06,
        planetSize: 1.02,
        tilt: 1.02,
        speed: 0.8,
        pathOpacity: 0.26,
        pathWidth: 1.1,
        pathTint: '#9cc8ff',
        pathStyle: 'dashed',
        shape: 'circle',
        halo: true,
        labels: true,
      },
      sky: {
        background: '#020812',
        nebulaTone: 'lagoon',
        nebulaOpacity: 1.05,
        nebulaSpeed: 0.8,
        starDensity: 1.25,
        starBrightness: 1.05,
        starTint: '#bfe4ff',
        twinkle: 0.95,
        shooting: 0.2,
        grain: 0.85,
        vignette: 1,
      },
    }),
    [
      ['Paper Lanterns', 3, 5],
      ['Low Tide Radio', 6, 0],
      ['Glass Hours', 1, 7],
      ['Midnight Bus', 8, 2],
    ],
    1,
  ),
  friend(
    'priya',
    'Priya Raman',
    'priyaraman',
    1.65,
    78,
    -8,
    friendLook(['#fff3fd', '#f0b3ff', '#c35cf0', '#8f2fc4', '#5a1a8a'], '205,125,255', {
      sun: { size: 1.08, glowStrength: 1.2, churn: 1.1, pulse: 1.2, rings: true },
      orbits: {
        spread: 1.05,
        planetSize: 1.06,
        tilt: 1.1,
        speed: 1.05,
        pathOpacity: 0.28,
        pathWidth: 1,
        pathTint: '#e0a8ff',
        pathStyle: 'dotted',
        shape: 'rounded',
        halo: true,
        labels: true,
      },
      sky: {
        background: '#0b0410',
        nebulaTone: 'orchid',
        nebulaOpacity: 1.08,
        nebulaSpeed: 1,
        starDensity: 1.15,
        starBrightness: 1.05,
        starTint: '#ffd6ec',
        twinkle: 1.08,
        shooting: 0.35,
        grain: 0.95,
        vignette: 1.02,
      },
    }),
    [
      ['Saffron Static', 2, 1],
      ['Hum for Rain', 4, 6],
      ['Satellite Dream', 0, 3],
      ['Slow Bloom', 5, 8],
      ['Night Market', 7, 4],
    ],
    2,
  ),
  friend(
    'theo',
    'Theo Lindqvist',
    'theolind',
    2.85,
    58,
    5,
    friendLook(['#f0fffb', '#9ff2de', '#3fcfb4', '#16917f', '#0b5a50'], '70,225,200', {
      sun: { size: 0.98, glowStrength: 1.12, churn: 1.25, pulse: 1.05, rays: true },
      orbits: {
        spread: 1.1,
        planetSize: 0.98,
        tilt: 1.15,
        speed: 0.92,
        pathOpacity: 0.3,
        pathWidth: 1.05,
        pathTint: '#9ff2de',
        pathStyle: 'dotted',
        shape: 'circle',
        halo: true,
        labels: true,
      },
      sky: {
        background: '#020b0a',
        nebulaTone: 'jade',
        nebulaOpacity: 1.1,
        nebulaSpeed: 0.9,
        starDensity: 1.35,
        starBrightness: 1.08,
        starTint: '#c8ffee',
        twinkle: 1.1,
        shooting: 0.55,
        grain: 0.72,
        vignette: 0.95,
      },
    }),
    [
      ['Cold Open', 7, 4],
      ['Northern Loop', 2, 2],
      ['Pine and Static', 5, 5],
      ['Thaw', 8, 1],
    ],
    1,
  ),
  friend(
    'noor',
    'Noor Haddad',
    'noorhaddad',
    4.05,
    82,
    -6,
    friendLook(['#fff3f0', '#ffb5ab', '#ff7466', '#d4432f', '#8a2216'], '255,125,110', {
      sun: { size: 1.12, glowStrength: 1.35, churn: 1.45, pulse: 1.3, rays: true },
      orbits: {
        spread: 1.07,
        planetSize: 1.04,
        tilt: 1.06,
        speed: 1.35,
        pathOpacity: 0.26,
        pathWidth: 1.2,
        pathTint: '#ffb08a',
        pathStyle: 'dashed',
        shape: 'rounded',
        halo: true,
        labels: true,
      },
      sky: {
        background: '#0a0204',
        nebulaTone: 'ember',
        nebulaOpacity: 1.12,
        nebulaSpeed: 1.2,
        starDensity: 1.15,
        starBrightness: 1.08,
        starTint: '#ffd9b0',
        twinkle: 1.05,
        shooting: 0.45,
        grain: 1.05,
        vignette: 1.05,
      },
    }),
    [
      ['Red Line', 0, 6],
      ['Dust Choir', 3, 0],
      ['Warm Wire', 6, 7],
      ['Last Train Home', 1, 3],
    ],
    0,
  ),
  friend(
    'eli',
    'Eli Vargas',
    'elivargas',
    5.2,
    70,
    9,
    friendLook(['#fbffec', '#d3f58f', '#8bd23c', '#4f9a1c', '#2c5d0d'], '190,240,110', {
      sun: { size: 1, glowStrength: 1.05, churn: 0.95, pulse: 1.15, rings: true },
      orbits: {
        spread: 1.03,
        planetSize: 1.03,
        tilt: 0.98,
        speed: 0.85,
        pathOpacity: 0.22,
        pathWidth: 1.15,
        pathTint: '#d3f58f',
        pathStyle: 'solid',
        shape: 'square',
        halo: true,
        labels: true,
      },
      sky: {
        background: '#050a08',
        nebulaTone: 'frost',
        nebulaOpacity: 0.5,
        nebulaSpeed: 0.85,
        starDensity: 1.1,
        starBrightness: 1,
        starTint: '#e6ffc8',
        twinkle: 1,
        shooting: 0.25,
        grain: 0.9,
        vignette: 0.95,
      },
    }),
    [
      ['Green Room', 4, 8],
      ['Loose Change', 7, 1],
      ['Porch Light', 2, 4],
      ['Second Wind', 5, 2],
    ],
    2,
  ),
];

export const FRIEND_TRACKS: Track[] = FRIENDS.flatMap((f) => f.tracks);
