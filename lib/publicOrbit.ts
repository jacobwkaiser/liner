/**
 * The orbit: one public solar system that everyone's songs can join. Everything here calls database functions
 * that check for themselves who is asking. See supabase/migrations/20261224000000_public_orbit.sql.
 */
import type { GroupMember, GroupSong } from './orbit/layout';
import { browserSupabase } from './supabase/browser';
import type { Track } from './types';

export type OrbitSongs = { songs: GroupSong[]; people: GroupMember[] };
export type OrbitNow = OrbitSongs & {
  /** Every song in the orbit, including older ones that are only found by searching. */
  total: number;
  stamp: string;
  /** True for whoever may take songs down, with how many songs are reported. */
  admin: boolean;
  reports: number;
};
export type ReportReason = 'mine' | 'spam' | 'other';
export type OrbitReports = {
  reports: { id: string; title: string; art: string; personId: string; name: string; handle: string; why: { reason: ReportReason; note: string; at: string }[] }[];
  removed: { id: string; title: string; name: string; handle: string }[];
  blocked: { id: string; name: string; handle: string }[];
};

const COLORS = ['#ffb84d', '#6ea6ff', '#ff78b4', '#58dcae', '#b48cff', '#ff8552', '#57d3ee', '#c3e04e', '#ff6b62', '#f4d9a0', '#8f9bff', '#7fe58a'];
/** Everyone's own color. After the first twelve they step around the color wheel, so neighbours still differ. */
export function personColor(n: number) {
  if (n < COLORS.length) return COLORS[n];
  const h = (n * 137.508) % 360, l = 0.64 + 0.09 * ((n % 3) - 1), a = 0.78 * Math.min(l, 1 - l);
  return `#${[0, 8, 4].map((k) => {
    const q = (k + h / 30) % 12;
    return Math.round((l - a * Math.max(-1, Math.min(q - 3, 9 - q, 1))) * 255).toString(16).padStart(2, '0');
  }).join('')}`;
}

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await browserSupabase().rpc(name, args);
  if (!error) return data as T;
  // P0001 is a message written for people. The rest are not.
  if (error.code === 'P0001') throw new Error(error.message);
  console.error(`Orbit: ${name}`, error);
  throw new Error(error.code === 'PGRST202' ? 'The orbit isn’t switched on yet.' : 'That didn’t work. Check your connection and try again.');
}

type Rows = {
  songs: (Omit<GroupSong, 'addedAt' | 'sound'> & { addedAt: string })[];
  people: { id: string; name: string; handle: string; color: number }[];
};
const read = (rows: Rows): OrbitSongs => ({
  songs: rows.songs.map((s) => ({ ...s, addedAt: Date.parse(s.addedAt), sound: null })),
  people: rows.people.map((p) => ({ ...p, color: personColor(p.color) })),
});

/** Pass what is already on screen, so its tiny covers are not fetched again. */
export async function openOrbit(before?: GroupSong[]): Promise<OrbitNow> {
  const now = await call<Rows & Omit<OrbitNow, 'songs' | 'people'>>('open_orbit', { p_thumbs: !before?.length });
  const fresh = read(now);
  if (before?.length) {
    const had = new Map(before.map((s) => [s.id, s]));
    fresh.songs = fresh.songs.map((s) => ({ ...s, thumb: had.get(s.id)?.art === s.art ? had.get(s.id)?.thumb : null }));
  }
  return { ...now, ...fresh };
}
export const searchOrbit = async (words: string) => read(await call<Rows>('search_orbit', { p_words: words }));
export const orbitNews = () => call<{ stamp: string; plays: Record<string, number> }>('orbit_news');
export const recordPlay = (id: string) => call<number>('record_orbit_play', { p_track: id });
export const reportSong = (id: string, reason: ReportReason, note: string) => call('report_orbit_song', { p_track: id, p_reason: reason, p_note: note });
export const setDownload = (id: string, download: boolean) => call('set_orbit_download', { p_track: id, p_download: download });
export const removeSong = (id: string) => call('remove_orbit_song', { p_track: id });
export const listReports = () => call<OrbitReports>('list_orbit_reports');
export const clearReports = (id: string) => call('clear_orbit_reports', { p_track: id });
export const restoreSong = (id: string) => call('restore_orbit_song', { p_track: id });
export const blockPerson = (id: string, block: boolean) => call('block_orbit_person', { p_user: id, p_block: block });

/** A tiny copy of a cover, so a sky full of songs does not fetch hundreds of large pictures. */
async function tinyCover(url: string) {
  try {
    const img = new Image(), n = 64, cv = document.createElement('canvas');
    img.crossOrigin = 'anonymous';
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight), g = cv.getContext('2d') as CanvasRenderingContext2D;
    cv.width = cv.height = n;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, n, n);
    return cv.toDataURL('image/jpeg', 0.75);
  } catch {
    // The full cover is used instead.
    return null;
  }
}
export async function addOrbitSongs(tracks: Track[], download: boolean) {
  const songs: { id: string; thumb: string | null }[] = [];
  for (const t of tracks) songs.push({ id: t.id, thumb: await tinyCover(t.artwork) });
  return call<number>('add_orbit_songs', { p_songs: songs, p_download: download });
}
