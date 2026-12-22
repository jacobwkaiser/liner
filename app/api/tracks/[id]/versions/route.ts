import { NextResponse } from 'next/server';
import { formatLongDuration } from '@/lib/format';
import { libraryErrorResponse, openLibrary, type OpenLibrary } from '@/lib/library';
import { mimeForFile, newId, sanitizeDb } from '@/lib/store';
import { cleanPeaks, readUpload, UploadError, type StoredUpload } from '@/lib/uploads';
import type { TrackVersion } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let library: OpenLibrary;
  let file: StoredUpload;
  let note: string;
  try {
    library = await openLibrary();
    const upload = await readUpload(request, library.account);
    file = upload.files[0];
    note = String(upload.fields.note ?? '').trim().slice(0, 240);
  } catch (err) {
    if (err instanceof UploadError) return NextResponse.json({ error: err.message }, { status: err.status });
    return libraryErrorResponse(err);
  }
  const { db } = library;
  const track = db.tracks.find((t) => t.id === id);
  if (!track) return NextResponse.json({ error: 'Track not found.' }, { status: 404 });

  const now = new Date().toISOString();
  const nextNumber = Math.max(0, ...track.versions.map((v) => v.number)) + 1;
  const versionId = newId('v');

  const durationRaw = Number(file.info.duration);
  const duration = Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : track.duration;
  const peaks = cleanPeaks(file.info.peaks);
  const audioUrl = file.audioUrl;
  const version: TrackVersion = {
    id: versionId,
    number: nextNumber,
    audioUrl,
    duration,
    size: file.size,
    peaks,
    createdAt: now,
    note: note || 'New version',
    originalFileName: file.name,
  };

  track.versions.push(version);
  track.currentVersionId = versionId;
  track.audioUrl = audioUrl;
  track.duration = duration;
  track.size = file.size;
  track.peaks = peaks;
  track.version = nextNumber;
  track.mime = file.type || mimeForFile(audioUrl);
  track.updatedAt = now;

  const project = db.projects.find((p) => p.id === track.projectId && !p.deletedAt);
  if (project) project.updatedAt = now;

  db.activity.unshift({
    id: newId('act'),
    kind: 'version',
    text: `You uploaded v${nextNumber} of “${track.title}”`,
    detail: note || `${formatLongDuration(duration)} · new version`,
    trackId: track.id,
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
