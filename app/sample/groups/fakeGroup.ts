import type { Group, GroupSong } from '@/lib/orbit/layout';
import { rand } from '@/lib/orbit/world';
import sounds from './sounds.json';

/** Made-up people and songs. The nine demo recordings stand in for all of the audio. */
const PEOPLE: [string, string][] = [
  ['You', '#ffb84d'], ['Jules', '#6ea6ff'], ['Priya', '#ff78b4'], ['Theo', '#58dcae'], ['Noor', '#b48cff'], ['Eli', '#ff8552'],
  ['Mara', '#57d3ee'], ['Kit', '#c3e04e'], ['Sam', '#ff6b62'], ['Luz', '#f4d9a0'], ['Remy', '#8f9bff'], ['Dev', '#7fe58a'],
];
const SHARE = [24, 17, 13, 11, 9, 8, 6, 5, 4, 3, 2, 2];
const FIRST = ['Velvet', 'Neon', 'Paper', 'Slow', 'Salt', 'Cold', 'Glass', 'Burnt', 'Quiet', 'Copper', 'Night', 'Lemon', 'Soft', 'Empty', 'Static', 'Winter', 'Blue', 'Second', 'Broken', 'Golden', 'Plastic', 'Hollow', 'Late', 'Dusty'];
const LAST = ['Hours', 'Rooms', 'Static', 'Motel', 'Bloom', 'Tape', 'Garden', 'Signal', 'Summer', 'Teeth', 'Parade', 'Highway', 'Letters', 'Machine', 'Weather', 'Mirror', 'Arcade', 'Kitchen', 'Halo', 'Drive', 'Ghost', 'Ceiling', 'Orchard'];
const EXTRA = ['', '', '', '', '', ' (demo)', ' v2', ' interlude', ' (rough)', ' pt. 2'];
const DAY = 86400000;
const pick = <T,>(list: T[], n: number) => list[Math.floor(n * list.length) % list.length];

export function fakeSong(i: number, memberId: string, addedAt: number): GroupSong {
  const sound = sounds[(i * 4 + (i / 9 | 0)) % sounds.length], a = i + 3;
  return {
    id: `song-${i}`,
    title: `${pick(FIRST, rand(a, 21))} ${pick(LAST, rand(a, 22))}${pick(EXTRA, rand(a, 23))}`,
    memberId,
    art: sound.art,
    url: sound.url,
    seconds: sound.seconds * (0.7 + rand(a, 24) * 3.4),
    versions: rand(a, 25) > 0.66 ? 2 + Math.floor(rand(a, 26) * 3) : 1,
    addedAt,
    peaks: sound.peaks,
    // Covers repeat, so most get their colors turned around the wheel.
    hue: i < 9 ? 0 : Math.round(rand(a, 27) * 360),
    sound: sound.sound,
  };
}

export function fakeGroup(count: number): Group {
  const people = PEOPLE.slice(0, count < 4 ? 2 : count < 40 ? 5 : count < 150 ? 8 : 12);
  const members = people.map(([name, color], i) => ({ id: `member-${i}`, name, color }));
  const total = SHARE.slice(0, members.length).reduce((a, b) => a + b, 0), now = Date.now();
  const songs = Array.from({ length: count }, (_, i) => {
    let at = count < 4 ? (i === 1 ? SHARE[0] + 1 : 0) : rand(i, 31) * total, who = 0;
    while (who < members.length - 1 && at >= SHARE[who]) at -= SHARE[who++];
    const days = count < 4 ? [0.2, 3, 16][i] : 200 * rand(i, 32) ** 2.1;
    return fakeSong(i, members[who].id, now - days * DAY);
  });
  return { id: `sample-${count}`, name: 'Basement Club', members, songs };
}
