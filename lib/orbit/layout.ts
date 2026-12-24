/**
 * Where everything in a group's solar system goes. Each member gets a tilted band of orbits around the
 * sun, in their own color. Inside a band the oldest songs sit closest and the newest furthest out, so
 * the system grows outward as people add music.
 */
import type { Artist } from '@/lib/types';
import { clamp, lerp, rand, TAU, type SoundPrint } from './world';

export type GroupMember = {
  id: string;
  name: string;
  color: string;
  handle?: string;
  /** Left the group, but their songs stayed. */
  left?: boolean;
};
export type GroupSong = {
  id: string;
  title: string;
  memberId: string;
  art: string;
  url: string;
  seconds: number;
  versions: number;
  /** When it joined the group, in milliseconds. */
  addedAt: number;
  peaks: number[];
  /** Missing until someone's browser has listened to the song. */
  sound: SoundPrint | null;
  artists?: Artist[];
  /** The version playing now. */
  versionId?: string;
  /** Turns the cover's colors around the color wheel. Only the made-up sample songs use it. */
  hue?: number;
  /** A tiny copy of the cover, for drawing it small. */
  thumb?: string | null;
  /** Plays this week. Only the public orbit counts them. */
  plays?: number;
  /** Whether its owner lets people download it. */
  download?: boolean;
};
/** `open` is the public orbit, where being played decides how close a song sits to the sun. */
export type Group = { id: string; name: string; members: GroupMember[]; songs: GroupSong[]; open?: boolean };

export type Orbit = { R: number; angle: number; lean: number; node: number; arc: number; firm: number; heat: number };
export type Band = { member: GroupMember; from: number; to: number; lean: number; node: number; songs: number };
export type Layout = { orbits: Map<string, Orbit>; bands: Band[]; reach: number; sun: number; scale: number; full: number };

export const seedOf = (id: string) => {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) % 100000;
};

const DAY = 86400000;
/** 1 for a song added just now, settling towards 0 over about two months. */
export const freshness = (addedAt: number, now: number) => Math.exp(-Math.max(0, now - addedAt) / DAY / 20);

export function layOut(group: Group, now: number): Layout {
  if (group.open) return layOutOpen(group, now);
  const count = group.songs.length;
  /** How full the system is: 0 for a handful of songs, 1 for hundreds. */
  const full = clamp(Math.log(Math.max(3, count) / 3) / Math.log(100));
  const scale = lerp(1.4, 0.62, full), gap = lerp(1.55, 0.76, full), sun = lerp(0.95, 1.7, full);
  const orbits = new Map<string, Orbit>(), bands: Band[] = [];
  let R = sun * 1.6 + lerp(1.5, 1.1, full);
  for (const member of group.members) {
    const songs = group.songs.filter((s) => s.memberId === member.id).sort((a, b) => a.addedAt - b.addedAt);
    if (!songs.length) continue;
    const seed = seedOf(member.id);
    const lean = (0.05 + 0.24 * rand(seed, 1)) * (rand(seed, 2) > 0.5 ? 1 : -1), node = rand(seed, 3) * TAU;
    const from = R;
    // Longer orbits hold more songs, so the middle is no more crowded than the edge.
    const lanes: number[] = [];
    for (let left = songs.length, r = R; left > 0; r += gap) {
      const room = count <= 9 ? 1 : Math.max(2, Math.floor((TAU * r) / lerp(6.4, 1.75, full)));
      lanes.push(Math.min(left, room));
      left -= room;
    }
    // Share them out evenly, so the newest orbit is never left with a single song.
    const rooms = lanes.map((_, i) => R + i * gap), all = rooms.reduce((a, b) => a + b, 0);
    let used = 0, passed = 0;
    for (let lane = 0; lane < lanes.length; lane++) {
      passed += rooms[lane];
      const end = lane === lanes.length - 1 ? songs.length : Math.round((passed / all) * songs.length);
      const here = songs.slice(used, end);
      used = end;
      if (!here.length) continue;
      const start = rand(seed + lane * 7, 4) * TAU, share = TAU / here.length;
      here.forEach((song, i) => {
        const angle = start + i * share + (rand(seedOf(song.id), 5) - 0.5) * share * 0.4;
        orbits.set(song.id, { R, angle, lean, node, arc: share, firm: freshness(song.addedAt, now), heat: 0 });
      });
      // The line behind each planet reaches exactly back to the next one.
      here.forEach((song, i) => {
        const at = orbits.get(song.id) as Orbit, before = orbits.get(here[(i + here.length - 1) % here.length].id) as Orbit;
        at.arc = here.length === 1 ? TAU : (((at.angle - before.angle) % TAU) + TAU) % TAU;
      });
      R += gap;
    }
    bands.push({ member, from, to: R - gap, lean, node, songs: songs.length });
    R += gap * 0.45;
  }
  return { orbits, bands, reach: Math.max(R - gap * 1.45, sun * 3.4), sun, scale, full };
}

/** Most played this week first, then the newest. */
export const hottestFirst = (songs: GroupSong[]) =>
  [...songs].sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0) || b.addedAt - a.addedAt || a.id.localeCompare(b.id));

/** Orbits that lean the same way before the next few lean another. */
const LANES = 3;
/**
 * The public orbit. Everyone shares the same orbits: the songs played most this week circle closest to the
 * sun, then come the newest, and the rest drift outwards as they get older. The line behind each song is in
 * the color of whoever added it.
 */
function layOutOpen(group: Group, now: number): Layout {
  const songs = hottestFirst(group.songs), count = songs.length, colors = new Map(group.members.map((m) => [m.id, m]));
  const full = clamp(Math.log(Math.max(3, count) / 3) / Math.log(100));
  const scale = lerp(1.25, 0.6, full), gap = lerp(2, 0.95, full), sun = lerp(0.95, 1.8, full);
  // With only a few plays about, one of them should not make a song look like a hit.
  const most = Math.log1p(Math.max(5, songs[0]?.plays ?? 0));
  const orbits = new Map<string, Orbit>(), bands: Band[] = [];
  let R = sun * 1.6 + lerp(1.7, 1.3, full), used = 0;
  for (let lane = 0; used < count; lane++) {
    const room = count <= 9 ? 1 : Math.max(2, Math.floor((TAU * R) / lerp(8.6, 1.95, full))), tilt = Math.floor(lane / LANES);
    const lean = (0.03 + 0.07 * rand(tilt, 71)) * (tilt % 2 ? -1 : 1), node = rand(tilt, 72) * TAU;
    // Kept in the same order around the orbit whatever their rank, so a play or two never shuffles the sky.
    const here = songs.slice(used, used + room).sort((a, b) => rand(seedOf(a.id), 6) - rand(seedOf(b.id), 6)), share = TAU / here.length, start = rand(lane, 73) * TAU;
    used += here.length;
    here.forEach((song, i) => {
      const angle = start + (i + (rand(seedOf(song.id), 5) - 0.5) * 0.4) * share;
      orbits.set(song.id, { R, angle, lean, node, arc: share, firm: freshness(song.addedAt, now), heat: (Math.log1p(song.plays ?? 0) / most) ** 1.8 });
    });
    here.forEach((song, i) => {
      const at = orbits.get(song.id) as Orbit, before = orbits.get(here[(i + here.length - 1) % here.length].id) as Orbit;
      at.arc = here.length === 1 ? TAU : (((at.angle - before.angle) % TAU) + TAU) % TAU;
    });
    const member = colors.get(here[0].memberId) ?? group.members[0], band = bands[tilt];
    if (band) { band.to = R; band.songs += here.length; } else bands.push({ member, from: R, to: R, lean, node, songs: here.length });
    R += gap + (lane % LANES === LANES - 1 ? gap * 0.45 : 0);
  }
  const edge = bands.at(-1)?.to ?? 0;
  return { orbits, bands, reach: Math.max(edge, sun * 3.4), sun, scale, full };
}
