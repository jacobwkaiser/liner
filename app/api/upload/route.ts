import { NextResponse } from 'next/server';
import { titleFromFilename } from '@/lib/format';
import { libraryErrorResponse, openLibrary, type OpenLibrary } from '@/lib/library';
import { mimeForFile, newId, sanitizeDb } from '@/lib/store';
import { cleanPeaks, readUpload, UploadError, type StoredUpload } from '@/lib/uploads';
import type { Track, TrackVersion } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  let library: OpenLibrary;
  let fields: Record<string, unknown>;
  let files: StoredUpload[];
  try {
    library = await openLibrary();
    ({ fields, files } = await readUpload(request, library.account));
  } catch (err) {
    if (err instanceof UploadError) return NextResponse.json({ error: err.message }, { status: err.status });
    return libraryErrorResponse(err);
  }

  const projectId = fields.projectId ? String(fields.projectId) : null;
  const folderInput = fields.folderId ? String(fields.folderId) : null;
  const { db } = library;
  const now = new Date().toISOString();

  const project = projectId ? db.projects.find((p) => p.id === projectId && !p.deletedAt) : null;
  if (projectId && !project) {
    return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  }
  const folder = folderInput ? db.folders.find((f) => f.id === folderInput) : null;

  const added: Track[] = [];

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const { info, audioUrl } = file;
    const trackId = newId('t');
    const versionId = newId('v');

    const durationRaw = Number(info.duration);
    const duration = Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : 0;
    const peaks = cleanPeaks(info.peaks);
    const title = (typeof info.title === 'string' && info.title.trim()) || titleFromFilename(file.name);
    const artwork = file.coverUrl ?? project?.artwork ?? '/covers/aurora.jpg';
    const version: TrackVersion = {
      id: versionId,
      number: 1,
      audioUrl,
      duration,
      size: file.size,
      peaks,
      createdAt: now,
      note: 'Original upload',
      originalFileName: file.name,
    };
    const track: Track = {
      id: trackId,
      title: title.slice(0, 100),
      artist: db.user.name,
      projectId: project?.id ?? null,
      folderId: folder?.id ?? project?.folderId ?? null,
      artwork,
      audioUrl,
      originalFileName: file.name,
      duration,
      size: file.size,
      mime: file.type || mimeForFile(audioUrl),
      peaks,
      version: 1,
      currentVersionId: versionId,
      versions: [version],
      notes: '',
      favorite: false,
      bpm: null,
      musicalKey: '',
      plays: 0,
      listeners: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    added.push(track);
  }

  db.tracks.unshift(...added);
  if (project) {
    project.trackIds.push(...added.map((t) => t.id));
    project.updatedAt = now;
  }

  db.activity.unshift({
    id: newId('act'),
    kind: 'upload',
    text:
      added.length === 1
        ? `You uploaded “${added[0].title}”`
        : `You uploaded ${added.length} tracks`,
    detail: project ? `Added to “${project.title}”` : 'Saved to your library',
    trackId: added.length === 1 ? added[0].id : undefined,
    projectId: project?.id,
    actor: 'You',
    createdAt: now,
    read: false,
  });
  db.activity = db.activity.slice(0, 80);
  db.updatedAt = now;

  try {
    await library.save();
  } catch (err) {
    return libraryErrorResponse(err);
  }
  return NextResponse.json(sanitizeDb(db));
}
