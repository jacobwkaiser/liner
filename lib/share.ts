import { generateToken, newId } from './store';
import type { Db, PublicOwner, Share, SharePayload } from './types';

export function publicOwner(owner: { name: string; handle: string; studioName: string }): PublicOwner {
  return { name: owner.name, handle: owner.handle, studioName: owner.studioName };
}

export function buildSharePayload(db: Db, share: Share, owner: PublicOwner): SharePayload | null {
  const shareInfo: SharePayload['share'] = {
    id: share.id,
    token: share.token,
    targetType: share.targetType,
    allowDownload: share.allowDownload,
    listed: share.listed,
    createdAt: share.createdAt,
    plays: share.plays,
    listeners: share.listeners,
  };

  if (share.targetType === 'project') {
    const project = db.projects.find((p) => p.id === share.targetId && !p.deletedAt);
    if (!project) return null;
    const byId = new Map(db.tracks.map((t) => [t.id, t]));
    const tracks = project.trackIds
      .map((id) => byId.get(id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t) && !t!.deletedAt)
      .map((t) => ({
        id: t.id,
        title: t.title,
        duration: t.duration,
        audioUrl: t.audioUrl,
        peaks: t.peaks,
        version: t.version,
        artwork: t.artwork,
        bpm: t.bpm,
        musicalKey: t.musicalKey,
        ratingsSum: t.ratingsSum ?? 0,
        ratingsCount: t.ratingsCount ?? 0,
      }));
    return {
      locked: false,
      share: shareInfo,
      owner,
      project: {
        id: project.id,
        title: project.title,
        description: project.description,
        artwork: project.artwork,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
      },
      tracks,
    };
  }

  const track = db.tracks.find((t) => t.id === share.targetId && !t.deletedAt);
  if (!track) return null;
  const project = db.projects.find((p) => p.id === track.projectId && !p.deletedAt);
  return {
    locked: false,
    share: shareInfo,
    owner,
    project: {
      id: `single_${track.id}`,
      title: track.title,
      description: project ? `A track from “${project.title}”.` : 'A shared track from the studio.',
      artwork: track.artwork,
      createdAt: track.createdAt,
      updatedAt: track.updatedAt,
    },
    tracks: [
      {
        id: track.id,
        title: track.title,
        duration: track.duration,
        audioUrl: track.audioUrl,
        peaks: track.peaks,
        version: track.version,
        artwork: track.artwork,
        bpm: track.bpm,
        musicalKey: track.musicalKey,
        ratingsSum: track.ratingsSum ?? 0,
        ratingsCount: track.ratingsCount ?? 0,
      },
    ],
  };
}

/** The share link for a track or project, made if there is not one yet. */
export function ensureShare(db: Db, targetType: Share['targetType'], targetId: string, now: string) {
  const existing = db.shares.find((s) => s.targetType === targetType && s.targetId === targetId);
  if (existing) return { share: existing, isNew: false };
  let token = generateToken();
  while (db.shares.some((s) => s.token === token)) token = generateToken();
  const share: Share = {
    id: newId('sh'), token, targetType, targetId, passwordHash: null, allowDownload: true, listed: false, active: true,
    createdAt: now, plays: 0, listeners: 0,
  };
  db.shares.unshift(share);
  return { share, isNew: true };
}
