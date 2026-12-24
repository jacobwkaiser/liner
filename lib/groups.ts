/**
 * Groups: private solar systems that friends fill together. Everything here calls database functions
 * that check for themselves who is asking. See supabase/migrations/20261223000000_groups_and_artists.sql.
 */
import type { Group, GroupSong } from './orbit/layout';
import { measureSong } from './orbit/measure';
import type { SoundPrint } from './orbit/world';
import { browserSupabase } from './supabase/browser';
import type { Artist, Track } from './types';

/**
 * Groups are set aside: the public orbit took their place. Everything still works, so turning this on brings
 * back the Groups tab, invite links and group pages.
 */
export const GROUPS_ON: boolean = false;

export type Person = { name: string; handle: string };
export type GroupSummary = { id: string; name: string; mine: boolean; songs: number; colors: number[] };
export type GroupList = {
  groups: GroupSummary[];
  invites: { id: string; name: string; from: string; handle: string }[];
  /** Groups you left while letting your songs stay. */
  left: { id: string; name: string; songs: number }[];
  people: Person[];
};
export type OpenGroup = Group & {
  mine: boolean;
  /** The secret part of the invite link. Only its creator gets it. */
  token: string | null;
  invited: (Person & { id: string })[] | null;
};
export type GroupPeek = { id: string; name: string; from: string; joined: boolean; members: number };

/** One color per member, in the order they joined. */
const COLORS = ['#ffb84d', '#6ea6ff', '#ff78b4', '#58dcae', '#b48cff', '#ff8552', '#57d3ee', '#c3e04e', '#ff6b62', '#f4d9a0', '#8f9bff', '#7fe58a'];
export const memberColor = (n: number) => COLORS[n % COLORS.length];

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await browserSupabase().rpc(name, args);
  if (!error) return data as T;
  // P0001 is a message written for people. The rest are not.
  if (error.code === 'P0001') throw new Error(error.message);
  console.error(`Groups: ${name}`, error);
  throw new Error(error.code === 'PGRST202' ? 'Groups aren’t switched on yet.' : 'That didn’t work. Check your connection and try again.');
}

export const listGroups = () => call<GroupList>('list_groups');
export const createGroup = (name: string) => call<string>('create_group', { p_name: name });
export const renameGroup = (id: string, name: string) => call('rename_group', { p_group: id, p_name: name });
export const deleteGroup = (id: string) => call('delete_group', { p_group: id });
export const inviteToGroup = (id: string, handle: string) => call('invite_to_group', { p_group: id, p_handle: handle.replace(/^@/, '') });
export const answerInvite = (id: string, join: boolean) => call('answer_group_invite', { p_group: id, p_join: join });
export const peekLink = (token: string) => call<GroupPeek | null>('peek_group_link', { p_token: token });
export const joinByLink = (token: string) => call<string>('join_group_link', { p_token: token });
export const resetLink = (id: string) => call('reset_group_link', { p_group: id });
export const addGroupSongs = (id: string, tracks: string[]) => call<number>('add_group_songs', { p_group: id, p_tracks: tracks });
export const removeGroupSong = (id: string, track: string) => call('remove_group_song', { p_group: id, p_track: track });
export const removeMember = (id: string, user: string) => call('remove_group_member', { p_group: id, p_user: user });
export const leaveGroup = (id: string, takeSongs: boolean) => call('leave_group', { p_group: id, p_take_songs: takeSongs });
/** Changes whenever the group does. Null once you can no longer see it. */
export const groupStamp = (id: string) => call<string | null>('group_stamp', { p_group: id });

type GroupRow = Omit<OpenGroup, 'members' | 'songs'> & {
  members: { id: string; name: string; handle: string; color: number; creator: boolean; left: boolean }[];
  songs: (Omit<GroupSong, 'addedAt'> & { addedAt: string; artists: Artist[] })[];
};

/** Null when the group is gone or you are not in it. */
export async function openGroup(id: string): Promise<OpenGroup | null> {
  const row = await call<GroupRow | null>('open_group', { p_group: id });
  return row && {
    ...row,
    members: row.members.map((m) => ({ ...m, color: memberColor(m.color) })),
    songs: row.songs.map((s) => ({ ...s, addedAt: Date.parse(s.addedAt) })),
  };
}

/** A group's song in the shape the player uses. */
export function playable(song: GroupSong): Track {
  const at = new Date(song.addedAt).toISOString();
  return {
    id: song.id, title: song.title, artist: '', artists: song.artists, projectId: null, folderId: null, artwork: song.art, audioUrl: song.url,
    duration: song.seconds, size: 0, mime: '', peaks: song.peaks, version: song.versions, currentVersionId: song.versionId ?? '', versions: [],
    notes: '', bpm: null, musicalKey: '', plays: 0, listeners: 0, createdAt: at, updatedAt: at, deletedAt: null,
  };
}

/** A stand-in drawn from the waveform, for a song this browser cannot listen to. It is never saved. */
function roughPrint(song: GroupSong): SoundPrint {
  const peaks = song.peaks.length ? song.peaks : [0.5], top = Math.max(...peaks) || 1;
  const map = Array.from({ length: 160 * 24 }, (_, i) => {
    const v = peaks[Math.floor((Math.floor(i / 24) / 160) * peaks.length)] / top;
    return Math.round(Math.min(1, Math.max(0, 0.15 + v * 0.7 + Math.sin(i * 0.7 + v * 9) * 0.15)) * 35).toString(36);
  }).join('');
  return { map, hits: 0.2, bass: 0.9 };
}

/**
 * Listens to the songs nobody has listened to yet, one at a time, and saves what they sound like so it
 * never has to happen again. Your own songs come first.
 */
export async function measureMissing(songs: GroupSong[], me: string, signal: AbortSignal, found: (id: string, versionId: string, sound: SoundPrint) => void) {
  const waiting = songs.filter((s) => !s.sound && s.versionId).sort((a, b) => Number(b.memberId === me) - Number(a.memberId === me));
  for (const song of waiting) {
    const sound = await measureSong(song.url, signal).catch(() => null);
    if (signal.aborted) return;
    found(song.id, song.versionId!, sound ?? roughPrint(song));
    if (sound) await call('save_sound_print', { p_version: song.versionId, p_map: sound.map, p_hits: sound.hits, p_bass: sound.bass }).catch(() => undefined);
  }
}
