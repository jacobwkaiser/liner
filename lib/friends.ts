import seed from '@/data/seed.json';
import type { Track } from './types';

/**
 * Placeholder friends for the galaxy view. There are no accounts or follows yet, so these are
 * made-up people whose tracks borrow the demo audio and covers. Swap this module for a real
 * "friends" API later; the home screen only needs a name, a spot in the galaxy and some tracks.
 */

export type SunPalette = {
  /** five stops of the sun's surface, light to dark */
  stops: [string, string, string, string, string];
  /** r,g,b of the glow and of the shaded edge */
  glow: string;
  shade: string;
};

export type Friend = {
  id: string;
  name: string;
  handle: string;
  /** where their system sits in the galaxy, in world units; yours is at 0,0,0 */
  pos: [number, number, number];
  sun: SunPalette;
  tracks: Track[];
};

const base = seed.tracks as unknown as Track[];

function make(friendId: string, name: string, n: number, baseIndex: number, title: string, coverIndex: number): Track {
  const b = base[baseIndex % base.length];
  const cover = base[coverIndex % base.length].artwork;
  return {
    ...b,
    id: `fr_${friendId}_${n}`,
    title,
    artist: name,
    artwork: cover,
    projectId: null,
    folderId: null,
    favorite: false,
    notes: '',
    plays: 0,
    listeners: 0,
    deletedAt: null,
    versions: [],
  };
}

function friend(
  id: string,
  name: string,
  handle: string,
  angle: number,
  radius: number,
  lift: number,
  sun: SunPalette,
  titles: [string, number, number][],
): Friend {
  return {
    id,
    name,
    handle,
    pos: [Math.cos(angle) * radius, lift, Math.sin(angle) * radius],
    sun,
    tracks: titles.map(([title, baseIndex, coverIndex], i) => make(id, name, i, baseIndex, title, coverIndex)),
  };
}

export const FRIENDS: Friend[] = [
  friend('jules', 'Jules Okafor', 'julesplays', 0.45, 64, 7, {
    stops: ['#f4f9ff', '#b6d4ff', '#6c9cff', '#3a62d8', '#1f3a9c'],
    glow: '120,170,255',
    shade: '20,40,130',
  }, [
    ['Paper Lanterns', 3, 5],
    ['Low Tide Radio', 6, 0],
    ['Glass Hours', 1, 7],
    ['Midnight Bus', 8, 2],
  ]),
  friend('priya', 'Priya Raman', 'priyaraman', 1.65, 78, -8, {
    stops: ['#fff3fd', '#f0b3ff', '#c35cf0', '#8f2fc4', '#5a1a8a'],
    glow: '205,125,255',
    shade: '70,20,120',
  }, [
    ['Saffron Static', 2, 1],
    ['Hum for Rain', 4, 6],
    ['Satellite Dream', 0, 3],
    ['Slow Bloom', 5, 8],
    ['Night Market', 7, 4],
  ]),
  friend('theo', 'Theo Lindqvist', 'theolind', 2.85, 58, 5, {
    stops: ['#f0fffb', '#9ff2de', '#3fcfb4', '#16917f', '#0b5a50'],
    glow: '70,225,200',
    shade: '8,70,62',
  }, [
    ['Cold Open', 7, 4],
    ['Northern Loop', 2, 2],
    ['Pine and Static', 5, 5],
    ['Thaw', 8, 1],
  ]),
  friend('noor', 'Noor Haddad', 'noorhaddad', 4.05, 82, -6, {
    stops: ['#fff3f0', '#ffb5ab', '#ff7466', '#d4432f', '#8a2216'],
    glow: '255,125,110',
    shade: '120,26,16',
  }, [
    ['Red Line', 0, 6],
    ['Dust Choir', 3, 0],
    ['Warm Wire', 6, 7],
    ['Last Train Home', 1, 3],
  ]),
  friend('eli', 'Eli Vargas', 'elivargas', 5.2, 70, 9, {
    stops: ['#fbffec', '#d3f58f', '#8bd23c', '#4f9a1c', '#2c5d0d'],
    glow: '190,240,110',
    shade: '36,84,10',
  }, [
    ['Green Room', 4, 8],
    ['Loose Change', 7, 1],
    ['Porch Light', 2, 4],
    ['Second Wind', 5, 2],
  ]),
];

export const FRIEND_TRACKS: Track[] = FRIENDS.flatMap((f) => f.tracks);
