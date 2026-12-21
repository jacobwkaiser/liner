import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { formatLongDuration } from '@/lib/format';
import { audioExtension, mimeForFile, newId, readDb, sanitizeDb, writeDb, UPLOAD_DIR } from '@/lib/store';
import type { TrackVersion } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BYTES = 160 * 1024 * 1024;

function cleanPeaks(values: unknown): number[] {
  if (Array.isArray(values) && values.length >= 8) {
    return values.slice(0, 160).map((v) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(1, Math.max(0.06, n)) : 0.4;
    });
  }
  return Array.from({ length: 96 }, (_, i) => 0.28 + 0.3 * Math.abs(Math.sin(i * 0.43)));
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Could not read the upload.' }, { status: 400 });
  }

  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Choose an audio file for the new version.' }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'That file is larger than 150 MB.' }, { status: 413 });
  }
  if (!(file.type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|webm)$/i.test(file.name))) {
    return NextResponse.json({ error: 'That file is not a supported audio file.' }, { status: 415 });
  }

  let meta: Record<string, unknown> = {};
  try {
    meta = JSON.parse(String(form.get('meta') ?? '{}')) as Record<string, unknown>;
  } catch {
    meta = {};
  }
  const note = String(form.get('note') ?? '').trim().slice(0, 240);

  const db = await readDb();
  const track = db.tracks.find((t) => t.id === id);
  if (!track) return NextResponse.json({ error: 'Track not found.' }, { status: 404 });

  const now = new Date().toISOString();
  const nextNumber = Math.max(0, ...track.versions.map((v) => v.number)) + 1;
  const versionId = newId('v');
  const ext = audioExtension(file.name, file.type);
  const storedName = `ver_${track.id}_${nextNumber}_${versionId.slice(-4)}.${ext}`;
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.writeFile(path.join(UPLOAD_DIR, storedName), Buffer.from(await file.arrayBuffer()));

  const durationRaw = Number(meta.duration);
  const duration = Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : track.duration;
  const peaks = cleanPeaks(meta.peaks);
  const audioUrl = `/api/media/${storedName}`;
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
  track.mime = file.type || mimeForFile(storedName);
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

  await writeDb(db);
  return NextResponse.json(sanitizeDb(db));
}
