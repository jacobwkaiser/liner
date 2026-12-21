import { NextResponse } from 'next/server';
import { projectDiscCount } from '@/lib/format';
import {
  generateToken,
  hashPassword,
  newId,
  readDb,
  readSeed,
  sanitizeDb,
  writeDb,
} from '@/lib/store';
import { FRIENDS } from '@/lib/friends';
import { PROFILE_FLAIRS, PROFILE_FX, giftCost } from '@/lib/profileFlair';
import { flairDef, flairFeature } from '@/lib/flair';
import type { ActivityItem, Db, Project, Share, StarGift, Track, TrackVersion } from '@/lib/types';
import { MILESTONES, STAR_SHOP, featureLock, libraryStats, lockNote } from '@/lib/unlocks';

export const dynamic = 'force-dynamic';

class ActionError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function cleanString(value: unknown, max = 160) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function pushActivity(db: Db, now: string, item: Omit<ActivityItem, 'id' | 'createdAt' | 'read'>) {
  db.activity.unshift({ ...item, id: newId('act'), createdAt: now, read: false });
  db.activity = db.activity.slice(0, 80);
}

function cleanupFilesForTracks(db: Db, removed: Track[]) {
  const stillUsed = new Set<string>();
  for (const t of db.tracks) {
    for (const v of t.versions) stillUsed.add(v.audioUrl.split('/').pop() ?? '');
    stillUsed.add(t.audioUrl.split('/').pop() ?? '');
  }
  const unused = new Set<string>();
  for (const t of removed) {
    for (const v of t.versions) {
      const name = v.audioUrl.split('/').pop() ?? '';
      if (!stillUsed.has(name) && /^(up_|ver_)/.test(name)) unused.add(name);
    }
  }
  return unused;
}

async function removeUnusedUploads(names: Set<string>) {
  if (!names.size) return;
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const { UPLOAD_DIR } = await import('@/lib/store');
  await Promise.all(
    Array.from(names).map(async (name) => {
      try {
        await fs.unlink(path.join(UPLOAD_DIR, path.basename(name)));
      } catch {
        /* file already gone */
      }
    }),
  );
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  const action = String(body.action ?? '');
  let db = await readDb();
  const now = new Date().toISOString();
  let removedFiles = new Set<string>();

  try {
    switch (action) {
      case 'setRating': {
        // Your own 1–5 star rating. 0 clears it.
        const track = db.tracks.find((t) => t.id === body.trackId && !t.deletedAt);
        if (!track) throw new ActionError('Track not found.', 404);
        const stars = Math.round(Number(body.rating));
        track.rating = Number.isFinite(stars) && stars > 0 ? Math.min(5, Math.max(1, stars)) : 0;
        break;
      }

      case 'togglePinTrack': {
        const track = db.tracks.find((t) => t.id === body.trackId && !t.deletedAt);
        if (!track) throw new ActionError('Track not found.', 404);
        track.pinned = !track.pinned;
        break;
      }

      case 'togglePinProject': {
        const project = db.projects.find((p) => p.id === body.projectId && !p.deletedAt);
        if (!project) throw new ActionError('Project not found.', 404);
        project.pinned = !project.pinned;
        break;
      }

      case 'buyUnlock': {
        // Spend star points (earned from listener stars) to open a locked look early.
        const milestone = MILESTONES.find((m) => m.id === body.milestoneId);
        if (!milestone) throw new ActionError('Milestone not found.', 404);
        if (!db.stars) db.stars = { unlocked: [], gifts: [] };
        const stats = libraryStats(db);
        if (stats[milestone.metric] >= milestone.target) throw new ActionError('You already earned that milestone.');
        if (stats.unlocked.includes(milestone.id)) throw new ActionError('That look is already unlocked.');
        if (stats.starPoints < milestone.cost) {
          throw new ActionError(`You need ${milestone.cost - stats.starPoints} more star points.`);
        }
        db.stars.unlocked.push(milestone.id);
        pushActivity(db, now, {
          kind: 'note',
          text: `Unlocked ${milestone.name} with star points`,
          detail: `${milestone.reward} \u00b7 -${milestone.cost} star points`,
          actor: 'You',
        });
        break;
      }

      case 'buyStarItem': {
        // Spend star points on a star shop effect. Star points are the only way to get one.
        const item = STAR_SHOP.find((s) => s.id === body.itemId);
        if (!item) throw new ActionError('That star shop item does not exist.', 404);
        if (!db.stars) db.stars = { unlocked: [], gifts: [] };
        const stats = libraryStats(db);
        if (stats.unlocked.includes(item.id)) throw new ActionError('You already own that effect.');
        if (stats.starPoints < item.cost) {
          throw new ActionError(`You need ${item.cost - stats.starPoints} more star points.`);
        }
        db.stars.unlocked.push(item.id);
        pushActivity(db, now, {
          kind: 'note',
          text: `Bought ${item.name} from the star shop`,
          detail: `${item.blurb} \u00b7 -${item.cost} star points`,
          actor: 'You',
        });
        break;
      }

      case 'giftFlair': {
        // Send a friend a flair (frame) and/or a reward (effect), paid with star points.
        const friend = FRIENDS.find((f) => f.id === body.friendId);
        if (!friend) throw new ActionError('Friend not found.', 404);
        const flair = PROFILE_FLAIRS.find((f) => f.id === cleanString(body.flair, 30) && f.id !== 'none');
        const fx = PROFILE_FX.find((f) => f.id === cleanString(body.fx, 30) && f.id !== 'none');
        if (!flair && !fx) throw new ActionError('Pick a flair or a reward to send.');
        if (!db.stars) db.stars = { unlocked: [], gifts: [] };
        const cost = giftCost(flair?.id, fx?.id);
        const stats = libraryStats(db);
        if (stats.starPoints < cost) throw new ActionError(`You need ${cost - stats.starPoints} more star points.`);
        const gift: StarGift = {
          id: newId('gift'),
          friendId: friend.id,
          ...(flair ? { flair: flair.id } : {}),
          ...(fx ? { fx: fx.id } : {}),
          cost,
          at: now,
        };
        db.stars.gifts.push(gift);
        const names = [flair?.name, fx?.name].filter(Boolean).join(' and ');
        pushActivity(db, now, {
          kind: 'note',
          text: `Sent ${names} to ${friend.name}`,
          detail: `-${cost} star points`,
          actor: 'You',
        });
        break;
      }

      case 'setFlair': {
        // Pick a cover flair for one song or one album. 'none' removes it.
        const kind = body.targetType === 'project' || body.targetType === 'album' ? 'album' : 'track';
        const id = cleanString(body.id, 80);
        const flair = cleanString(body.flair, 30);
        if (kind === 'track') {
          const track = db.tracks.find((t) => t.id === id && !t.deletedAt);
          if (!track) throw new ActionError('Track not found.', 404);
          if (flair === 'none') {
            delete track.flair;
            break;
          }
          const def = flairDef('track', flair);
          if (!def) throw new ActionError('That song flair does not exist.');
          const lock = featureLock(flairFeature('track', def.id), libraryStats(db));
          if (lock.locked) throw new ActionError(`That flair is locked. ${lockNote(lock)}.`);
          track.flair = def.id;
          track.updatedAt = now;
        } else {
          const project = db.projects.find((p) => p.id === id && !p.deletedAt);
          if (!project) throw new ActionError('Project not found.', 404);
          if (flair === 'none') {
            delete project.flair;
            break;
          }
          const def = flairDef('album', flair);
          if (!def) throw new ActionError('That album flair does not exist.');
          const lock = featureLock(flairFeature('album', def.id), libraryStats(db));
          if (lock.locked) throw new ActionError(`That flair is locked. ${lockNote(lock)}.`);
          project.flair = def.id;
          project.updatedAt = now;
        }
        break;
      }

      case 'updateTrack': {
        const track = db.tracks.find((t) => t.id === body.trackId);
        if (!track) throw new ActionError('Track not found.', 404);
        const patch = (body.patch ?? {}) as Record<string, unknown>;
        if (typeof patch.title === 'string') {
          const title = cleanString(patch.title, 100);
          if (!title) throw new ActionError('A track needs a title.');
          track.title = title;
        }
        if ('projectId' in patch) {
          const nextId = patch.projectId ? String(patch.projectId) : null;
          if (nextId) {
            const nextProject = db.projects.find((p) => p.id === nextId && !p.deletedAt);
            if (!nextProject) throw new ActionError('Project not found.', 404);
            if (track.projectId !== nextId) {
              const old = db.projects.find((p) => p.id === track.projectId);
              if (old) {
                old.trackIds = old.trackIds.filter((id) => id !== track.id);
                old.updatedAt = now;
              }
              if (!nextProject.trackIds.includes(track.id)) nextProject.trackIds.push(track.id);
              nextProject.updatedAt = now;
            }
            track.projectId = nextId;
            track.artwork = nextProject.artwork;
            track.folderId = nextProject.folderId;
            // A track starts on Disc 1 when it moves to a new project.
            track.discNumber = 1;
          } else {
            const old = db.projects.find((p) => p.id === track.projectId);
            if (old) {
              old.trackIds = old.trackIds.filter((id) => id !== track.id);
              old.updatedAt = now;
            }
            track.projectId = null;
            track.discNumber = 1;
          }
        }
        if ('discNumber' in patch) {
          const rawDisc = Math.round(Number(patch.discNumber));
          const nextDisc = Number.isFinite(rawDisc) ? Math.min(12, Math.max(1, rawDisc)) : 1;
          track.discNumber = track.projectId ? nextDisc : 1;
          if (track.projectId) {
            const owner = db.projects.find((p) => p.id === track.projectId);
            if (owner) owner.discs = Math.max(owner.discs ?? 1, track.discNumber);
          }
        }
        if ('folderId' in patch) {
          const fid = patch.folderId ? String(patch.folderId) : null;
          if (fid && !db.folders.some((f) => f.id === fid)) throw new ActionError('Folder not found.');
          track.folderId = fid;
        }
        if (typeof patch.notes === 'string') track.notes = patch.notes.slice(0, 4000);
        if (typeof patch.musicalKey === 'string') track.musicalKey = patch.musicalKey.slice(0, 30);
        if (typeof patch.artwork === 'string') track.artwork = patch.artwork.slice(0, 300);
        if (typeof patch.rating === 'number') {
          const stars = Math.round(patch.rating);
          track.rating = Number.isFinite(stars) && stars > 0 ? Math.min(5, Math.max(1, stars)) : 0;
        }
        if ('bpm' in patch) {
          const bpm = patch.bpm === null || patch.bpm === '' ? null : Number(patch.bpm);
          track.bpm = bpm && Number.isFinite(bpm) && bpm > 20 && bpm < 300 ? Math.round(bpm) : null;
        }
        track.updatedAt = now;
        break;
      }

      case 'deleteTrack': {
        const track = db.tracks.find((t) => t.id === body.trackId);
        if (!track) throw new ActionError('Track not found.', 404);
        track.deletedAt = now;
        track.updatedAt = now;
        for (const share of db.shares) {
          if (share.targetType === 'track' && share.targetId === track.id) {
            share.active = false;
            share.listed = false;
          }
        }
        const project = db.projects.find((p) => p.id === track.projectId);
        if (project) project.updatedAt = now;
        break;
      }

      case 'restoreTrack': {
        const track = db.tracks.find((t) => t.id === body.trackId);
        if (!track) throw new ActionError('Track not found.', 404);
        track.deletedAt = null;
        track.updatedAt = now;
        break;
      }

      case 'purgeTrack': {
        const track = db.tracks.find((t) => t.id === body.trackId);
        if (!track) throw new ActionError('Track not found.', 404);
        if (!track.deletedAt) throw new ActionError('Move the track to Trash before deleting it forever.');
        const removed = db.tracks.filter((t) => t.id === track.id);
        db.tracks = db.tracks.filter((t) => t.id !== track.id);
        for (const project of db.projects) {
          project.trackIds = project.trackIds.filter((id) => id !== track.id);
        }
        for (const share of db.shares) {
          if (share.targetType === 'track' && share.targetId === track.id) {
            share.active = false;
            share.listed = false;
          }
        }
        removedFiles = cleanupFilesForTracks(db, removed);
        break;
      }

      case 'createProject': {
        const title = cleanString(body.title, 80);
        if (!title) throw new ActionError('Give your project a title.');
        const folderId = body.folderId ? String(body.folderId) : null;
        if (folderId && !db.folders.some((f) => f.id === folderId)) throw new ActionError('Folder not found.');
        const project: Project = {
          id: newId('p'),
          title,
          description: cleanString(body.description, 400),
          artwork: typeof body.artwork === 'string' && body.artwork ? body.artwork : '/covers/red-gate.jpg',
          folderId,
          trackIds: [],
          discs: 1,
          tags: Array.isArray(body.tags)
            ? body.tags.map((t) => cleanString(t, 24)).filter(Boolean).slice(0, 4)
            : [],
          credits: cleanString(body.credits, 100),
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
        db.projects.unshift(project);
        pushActivity(db, now, {
          kind: 'upload',
          text: `You started a new project, “${project.title}”`,
          detail: project.description || 'A blank canvas. Add a first track.',
          projectId: project.id,
          actor: 'You',
        });
        break;
      }

      case 'updateProject': {
        const project = db.projects.find((p) => p.id === body.projectId && !p.deletedAt);
        if (!project) throw new ActionError('Project not found.', 404);
        const patch = (body.patch ?? {}) as Record<string, unknown>;
        if (typeof patch.title === 'string') {
          const title = cleanString(patch.title, 80);
          if (!title) throw new ActionError('A project needs a title.');
          project.title = title;
        }
        if (typeof patch.description === 'string') project.description = patch.description.slice(0, 400);
        if (typeof patch.credits === 'string') project.credits = patch.credits.slice(0, 100);
        if (typeof patch.artwork === 'string' && patch.artwork) project.artwork = patch.artwork;
        if (Array.isArray(patch.tags)) {
          project.tags = patch.tags.map((t) => cleanString(t, 24)).filter(Boolean).slice(0, 4);
        }
        if ('folderId' in patch) {
          const fid = patch.folderId ? String(patch.folderId) : null;
          if (fid && !db.folders.some((f) => f.id === fid)) throw new ActionError('Folder not found.');
          project.folderId = fid;
        }
        project.updatedAt = now;
        break;
      }

      case 'addDisc': {
        const project = db.projects.find((p) => p.id === body.projectId && !p.deletedAt);
        if (!project) throw new ActionError('Project not found.', 404);
        const current = projectDiscCount(project, db.tracks);
        if (current >= 12) throw new ActionError('A project can have up to 12 discs.');
        project.discs = current + 1;
        project.updatedAt = now;
        break;
      }

      case 'deleteProject': {
        const project = db.projects.find((p) => p.id === body.projectId && !p.deletedAt);
        if (!project) throw new ActionError('Project not found.', 404);
        db.projects = db.projects.filter((p) => p.id !== project.id);
        for (const track of db.tracks) {
          if (track.projectId === project.id) {
            track.projectId = null;
            track.updatedAt = now;
          }
        }
        for (const share of db.shares) {
          if (share.targetType === 'project' && share.targetId === project.id) {
            share.active = false;
            share.listed = false;
          }
        }
        break;
      }

      case 'createFolder': {
        const name = cleanString(body.name, 40);
        if (!name) throw new ActionError('Give your folder a name.');
        if (db.folders.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
          throw new ActionError('A folder with that name already exists.');
        }
        db.folders.push({ id: newId('f'), name, createdAt: now });
        break;
      }

      case 'updateFolder': {
        const folder = db.folders.find((f) => f.id === body.folderId);
        if (!folder) throw new ActionError('Folder not found.', 404);
        const name = cleanString(body.name, 40);
        if (!name) throw new ActionError('Give your folder a name.');
        if (db.folders.some((f) => f.id !== folder.id && f.name.toLowerCase() === name.toLowerCase())) {
          throw new ActionError('A folder with that name already exists.');
        }
        folder.name = name;
        break;
      }

      case 'deleteFolder': {
        const folder = db.folders.find((f) => f.id === body.folderId);
        if (!folder) throw new ActionError('Folder not found.', 404);
        db.folders = db.folders.filter((f) => f.id !== folder.id);
        for (const project of db.projects) {
          if (project.folderId === folder.id) project.folderId = null;
        }
        for (const track of db.tracks) {
          if (track.folderId === folder.id) track.folderId = null;
        }
        break;
      }

      case 'createShare': {
        const targetType = body.targetType === 'track' ? 'track' : 'project';
        const targetId = String(body.targetId ?? '');
        const options = (body.options ?? {}) as Record<string, unknown>;
        let title = '';
        if (targetType === 'project') {
          const project = db.projects.find((p) => p.id === targetId && !p.deletedAt);
          if (!project) throw new ActionError('Project not found.', 404);
          title = project.title;
        } else {
          const track = db.tracks.find((t) => t.id === targetId && !t.deletedAt);
          if (!track) throw new ActionError('Track not found.', 404);
          title = track.title;
        }
        let share = db.shares.find((s) => s.targetType === targetType && s.targetId === targetId);
        let isNew = false;
        if (!share) {
          let token = generateToken();
          while (db.shares.some((s) => s.token === token)) token = generateToken();
          share = {
            id: newId('sh'),
            token,
            targetType,
            targetId,
            passwordHash: null,
            allowDownload: true,
            listed: false,
            active: true,
            createdAt: now,
            plays: 0,
            listeners: 0,
          };
          db.shares.unshift(share);
          isNew = true;
        }
        share.active = true;
        if (typeof options.allowDownload === 'boolean') share.allowDownload = options.allowDownload;
        if (typeof options.listed === 'boolean') share.listed = options.listed;
        if (typeof options.password === 'string') {
          share.passwordHash = options.password.length ? hashPassword(options.password) : null;
        }
        if (isNew) {
          pushActivity(db, now, {
            kind: 'share',
            text: `You shared “${title}” with a private link`,
            detail: share.passwordHash ? 'Password protected' : 'Anyone with the link can listen',
            trackId: targetType === 'track' ? targetId : undefined,
            projectId: targetType === 'project' ? targetId : db.tracks.find((t) => t.id === targetId)?.projectId ?? undefined,
            actor: 'You',
          });
        }
        break;
      }

      case 'updateShare': {
        const share = db.shares.find((s) => s.id === body.shareId);
        if (!share) throw new ActionError('Share link not found.', 404);
        const patch = (body.patch ?? {}) as Record<string, unknown>;
        if (typeof patch.allowDownload === 'boolean') share.allowDownload = patch.allowDownload;
        if (typeof patch.listed === 'boolean') share.listed = patch.listed;
        if (typeof patch.active === 'boolean') {
          share.active = patch.active;
          if (!share.active) share.listed = false;
        }
        if ('password' in patch) {
          if (patch.password === null || patch.password === '') {
            share.passwordHash = null;
          } else if (typeof patch.password === 'string') {
            share.passwordHash = hashPassword(patch.password);
          }
        }
        break;
      }

      case 'deleteShare': {
        const share = db.shares.find((s) => s.id === body.shareId);
        if (!share) throw new ActionError('Share link not found.', 404);
        db.shares = db.shares.filter((s) => s.id !== share.id);
        break;
      }

      case 'setActiveVersion': {
        const track = db.tracks.find((t) => t.id === body.trackId);
        if (!track) throw new ActionError('Track not found.', 404);
        const version = track.versions.find((v) => v.id === body.versionId);
        if (!version) throw new ActionError('Version not found.', 404);
        track.currentVersionId = version.id;
        track.audioUrl = version.audioUrl;
        track.duration = version.duration;
        track.size = version.size;
        track.peaks = version.peaks;
        track.version = version.number;
        track.updatedAt = now;
        break;
      }

      case 'markActivityRead': {
        if (body.id) {
          const item = db.activity.find((a) => a.id === body.id);
          if (item) item.read = true;
        } else {
          for (const item of db.activity) item.read = true;
        }
        break;
      }

      // Admin testing goodies. These only fill in demo numbers or unlock looks.
      case 'admin': {
        const mode = cleanString(body.mode, 40);
        const live = db.tracks.filter((t) => !t.deletedAt);
        if (mode === 'points' || mode === 'max') {
          if (!live.length) throw new ActionError('Add a song first, then try this.', 400);
          // 100 five-star ratings = 500 listener stars = 1,000 star points.
          const total = mode === 'points' ? 100 : live.length * 10;
          live.forEach((t, i) => {
            const add = mode === 'points' ? Math.floor(total / live.length) + (i < total % live.length ? 1 : 0) : 10;
            if (add <= 0) return;
            t.ratingsCount = (t.ratingsCount ?? 0) + add;
            t.ratingsSum = (t.ratingsSum ?? 0) + add * 5;
            t.ratingsFive = (t.ratingsFive ?? 0) + add;
          });
        } else if (mode === 'plays') {
          if (!live.length) throw new ActionError('Add a song first, then try this.', 400);
          live.forEach((t, i) => {
            t.plays = (t.plays ?? 0) + 900 + i * 137;
            t.listeners = (t.listeners ?? 0) + 120 + i * 11;
          });
        } else if (mode === 'unlock') {
          const stars = (db.stars ??= { unlocked: [], gifts: [] });
          const ids = [...MILESTONES.map((m) => m.id), ...STAR_SHOP.map((s) => s.id)];
          stars.unlocked = Array.from(new Set([...stars.unlocked, ...ids]));
        } else {
          throw new ActionError('Unknown admin goodie.', 400);
        }
        break;
      }

      case 'resetDemo': {
        const seed = await readSeed();
        await writeDb(seed);
        return NextResponse.json(sanitizeDb(seed));
      }

      default:
        throw new ActionError('Unknown action.', 400);
    }
  } catch (err) {
    if (err instanceof ActionError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('Action failed:', action, err);
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 });
  }

  db.updatedAt = now;
  await writeDb(db);
  if (removedFiles.size) await removeUnusedUploads(removedFiles);
  return NextResponse.json(sanitizeDb(db));
}
