import type { ActivityItem, Db, Folder, Project, Share, Track, TrackVersion } from './types';

/**
 * Turns database rows into the library shape the app uses, and back. Saving compares the
 * library before and after a change, so only the rows that changed are sent.
 */
type Row = Record<string, any>;

export type CloudRows = {
  profile: Row | null;
  folders: Row[];
  projects: Row[];
  tracks: Row[];
  versions: Row[];
  shares: Row[];
  activity: Row[];
};

const iso = (value: string) => new Date(value).toISOString();
const isoOrNull = (value: string | null) => (value ? iso(value) : null);

export function rowsToDb(rows: CloudRows, email: string): Db {
  const profile = rows.profile ?? {};
  const versions = new Map<string, TrackVersion[]>();
  for (const v of rows.versions) {
    const list = versions.get(v.track_id) ?? [];
    list.push({
      id: v.id, number: v.number, audioUrl: v.audio_url, duration: v.duration, size: v.size, peaks: v.peaks,
      createdAt: iso(v.created_at), note: v.note ?? undefined, originalFileName: v.original_file_name ?? undefined,
    });
    versions.set(v.track_id, list);
  }
  const now = new Date().toISOString();
  return {
    user: {
      name: profile.name ?? '', handle: profile.handle ?? '', email, studioName: profile.studio_name ?? '',
      avatar: profile.avatar ?? undefined,
    },
    folders: rows.folders.map((f): Folder => ({ id: f.id, name: f.name, createdAt: iso(f.created_at) })),
    projects: rows.projects.map((p): Project => ({
      id: p.id, title: p.title, description: p.description, artwork: p.artwork, folderId: p.folder_id, trackIds: p.track_ids,
      tags: p.tags, credits: p.credits, pinned: p.pinned,
      createdAt: iso(p.created_at), updatedAt: iso(p.updated_at), deletedAt: isoOrNull(p.deleted_at),
    })),
    tracks: rows.tracks.map((t): Track => ({
      id: t.id, title: t.title, artist: t.artist, projectId: t.project_id, folderId: t.folder_id,
      artwork: t.artwork, audioUrl: t.audio_url, originalFileName: t.original_file_name ?? undefined, duration: t.duration,
      size: t.size, mime: t.mime, peaks: t.peaks, version: t.version, currentVersionId: t.current_version_id,
      versions: versions.get(t.id) ?? [], notes: t.notes, rating: t.rating, ratingsSum: t.ratings_sum,
      ratingsCount: t.ratings_count, ratingsFive: t.ratings_five, pinned: t.pinned, bpm: t.bpm,
      musicalKey: t.musical_key, plays: t.plays, listeners: t.listeners,
      createdAt: iso(t.created_at), updatedAt: iso(t.updated_at), deletedAt: isoOrNull(t.deleted_at),
    })),
    shares: rows.shares.map((s): Share => ({
      id: s.id, token: s.token, targetType: s.target_type, targetId: s.target_id,
      // The real password hash never leaves the database. This only marks that there is one.
      passwordHash: s.has_password ? 'set' : null,
      allowDownload: s.allow_download, listed: s.listed, active: s.active, createdAt: iso(s.created_at),
      plays: s.plays, listeners: s.listeners,
    })),
    activity: rows.activity.map((a): ActivityItem => ({
      id: a.id, kind: a.kind, text: a.text, detail: a.detail ?? undefined, trackId: a.track_id ?? undefined,
      projectId: a.project_id ?? undefined, actor: a.actor, createdAt: iso(a.created_at), read: a.read,
    })),
    createdAt: profile.created_at ? iso(profile.created_at) : now,
    updatedAt: now,
  };
}

// Plays, listeners, ratings and passwords are left out on purpose: the database refuses
// to take those from the app. See supabase/migrations. The database still has columns for discs
// and flair, which the app no longer uses, so they are always saved with their empty values.
function dbToRows(db: Db): Record<'folders' | 'projects' | 'tracks' | 'versions' | 'shares' | 'activity', Row[]> {
  return {
    folders: db.folders.map((f) => ({ id: f.id, name: f.name, created_at: f.createdAt })),
    projects: db.projects.map((p) => ({
      id: p.id, title: p.title, description: p.description, artwork: p.artwork, folder_id: p.folderId, track_ids: p.trackIds,
      discs: 1, tags: p.tags, credits: p.credits, flair: null, pinned: !!p.pinned,
      created_at: p.createdAt, updated_at: p.updatedAt, deleted_at: p.deletedAt,
    })),
    tracks: db.tracks.map((t) => ({
      id: t.id, title: t.title, artist: t.artist, project_id: t.projectId, folder_id: t.folderId, disc_number: 1,
      artwork: t.artwork, audio_url: t.audioUrl, original_file_name: t.originalFileName ?? null, duration: t.duration,
      size: t.size, mime: t.mime, peaks: t.peaks, version: t.version, current_version_id: t.currentVersionId, notes: t.notes,
      rating: t.rating ?? 0, flair: null, pinned: !!t.pinned, bpm: t.bpm, musical_key: t.musicalKey,
      created_at: t.createdAt, updated_at: t.updatedAt, deleted_at: t.deletedAt,
    })),
    versions: db.tracks.flatMap((t) => t.versions.map((v) => ({
      id: v.id, track_id: t.id, number: v.number, audio_url: v.audioUrl, duration: v.duration, size: v.size, peaks: v.peaks,
      note: v.note ?? null, original_file_name: v.originalFileName ?? null, created_at: v.createdAt,
    }))),
    shares: db.shares.map((s) => ({
      id: s.id, token: s.token, target_type: s.targetType, target_id: s.targetId, allow_download: s.allowDownload,
      listed: s.listed, active: s.active, created_at: s.createdAt,
    })),
    activity: db.activity.map((a) => ({
      id: a.id, kind: a.kind, text: a.text, detail: a.detail ?? null, track_id: a.trackId ?? null, project_id: a.projectId ?? null,
      actor: a.actor, read: a.read, created_at: a.createdAt,
    })),
  };
}

export type SharePasswords = Map<string, string | null>;

/** What changed between two copies of a library, in the shape `save_library` expects. */
export function libraryChanges(before: Db, after: Db, passwords: SharePasswords): Record<string, unknown> | null {
  const from = dbToRows(before);
  const to = dbToRows(after);
  const changes: Record<string, unknown> = {};
  const removed: Record<string, string[]> = {};
  for (const table of Object.keys(to) as (keyof typeof to)[]) {
    const old = new Map(from[table].map((row) => [row.id as string, JSON.stringify(row)]));
    const changed = to[table].filter((row) => old.get(row.id) !== JSON.stringify(row));
    const kept = new Set(to[table].map((row) => row.id));
    const gone = from[table].filter((row) => !kept.has(row.id)).map((row) => row.id as string);
    if (changed.length) changes[table] = changed;
    if (gone.length) removed[table] = gone;
  }
  if (Object.keys(removed).length) changes.removed = removed;
  if (passwords.size) changes.passwords = Array.from(passwords, ([id, password]) => ({ id, password }));
  return Object.keys(changes).length ? changes : null;
}
