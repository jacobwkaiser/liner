import type { SocialSong, Track } from './types';

/** Someone else's song: it plays, but you cannot rate, edit or open it. */
export const isGuestTrack = (id: string) => id.startsWith('so_');

/** The id a posted song plays under. Your own songs keep theirs, so both places show as playing. */
export function playId(song: SocialSong, trackId: string) {
  return song.mine ? trackId : `so_${trackId}`;
}

/** Other people's posted songs, in the shape the player needs. */
export function guestTracks(songs: SocialSong[]): Track[] {
  const seen = new Set<string>();
  return songs.flatMap((song) => song.mine ? [] : song.tracks.flatMap((t): Track[] => {
    const id = playId(song, t.id);
    if (seen.has(id)) return [];
    seen.add(id);
    return [{
      ...t, id, artist: song.author.name, projectId: null, folderId: null, size: 0, mime: '', currentVersionId: '', versions: [],
      notes: '', plays: song.plays, listeners: 0, createdAt: song.postedAt, updatedAt: song.postedAt, deletedAt: null,
    }];
  }));
}
