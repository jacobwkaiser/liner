import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { titleFromFilename } from '@/lib/format';
import { audioExtension, mimeForFile, newId, readDb, sanitizeDb, writeDb, UPLOAD_DIR } from '@/lib/store';
import type { Track, TrackVersion } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BYTES = 160 * 1024 * 1024;
const MAX_COVER_BYTES = 8 * 1024 * 1024;
const COVER_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

function cleanPeaks(values: unknown): number[] {
  if (Array.isArray(values) && values.length >= 8) {
    return values.slice(0, 160).map((v) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(1, Math.max(0.06, n)) : 0.4;
    });
  }
  return Array.from({ length: 96 }, (_, i) => 0.28 + 0.3 * Math.abs(Math.sin(i * 0.43)));
}

function allowedName(name: string, mime: string) {
  if (mime.startsWith('audio/') || mime === 'video/webm') return true;
  return /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|webm)$/i.test(name);
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Could not read the upload.' }, { status: 400 });
  }

  const files = form.getAll('files').filter((f): f is File => typeof f !== 'string' && f.size > 0);
  if (!files.length) {
    return NextResponse.json({ error: 'Choose at least one audio file.' }, { status: 400 });
  }

  let meta: Array<Record<string, unknown>> = [];
  try {
    meta = JSON.parse(String(form.get('meta') ?? '[]')) as Array<Record<string, unknown>>;
  } catch {
    meta = [];
  }

  const projectId = form.get('projectId') ? String(form.get('projectId')) : null;
  const folderInput = form.get('folderId') ? String(form.get('folderId')) : null;
  const db = await readDb();
  const now = new Date().toISOString();

  const project = projectId ? db.projects.find((p) => p.id === projectId && !p.deletedAt) : null;
  if (projectId && !project) {
    return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  }
  const folder = folderInput ? db.folders.find((f) => f.id === folderInput) : null;
  const discRaw = Math.round(Number(form.get('discNumber') ?? 1));
  const discNumber = project && Number.isFinite(discRaw) ? Math.min(12, Math.max(1, discRaw)) : 1;
  await fs.mkdir(UPLOAD_DIR, { recursive: true });

  const added: Track[] = [];

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const info = meta[i] ?? {};
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: `“${file.name}” is larger than 150 MB. Use a smaller file.` },
        { status: 413 },
      );
    }
    if (!allowedName(file.name, file.type)) {
      return NextResponse.json(
        { error: `“${file.name}” is not a supported audio file.` },
        { status: 415 },
      );
    }

    const trackId = newId('t');
    const versionId = newId('v');
    const ext = audioExtension(file.name, file.type);
    const storedName = `up_${trackId}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(path.join(UPLOAD_DIR, storedName), buffer);

    const durationRaw = Number(info.duration);
    const duration = Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : 0;
    const peaks = cleanPeaks(info.peaks);
    const title = (typeof info.title === 'string' && info.title.trim()) || titleFromFilename(file.name);
    const audioUrl = `/api/media/${storedName}`;
    let artwork = project?.artwork ?? '/covers/aurora.jpg';
    const coverEntry = form.get(`cover_${i}`);
    if (coverEntry && typeof coverEntry !== 'string' && coverEntry.size > 0) {
      const coverExt = COVER_EXT[coverEntry.type];
      if (!coverExt) {
        return NextResponse.json(
          { error: `Cover art for “${file.name}” must be a JPG, PNG, WebP or GIF image.` },
          { status: 415 },
        );
      }
      if (coverEntry.size > MAX_COVER_BYTES) {
        return NextResponse.json(
          { error: `Cover art for “${file.name}” is larger than 8 MB. Use a smaller image.` },
          { status: 413 },
        );
      }
      const coverName = `cover_${trackId}.${coverExt}`;
      await fs.writeFile(path.join(UPLOAD_DIR, coverName), Buffer.from(await coverEntry.arrayBuffer()));
      artwork = `/api/cover/${coverName}`;
    }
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
      discNumber,
      artwork,
      audioUrl,
      originalFileName: file.name,
      duration,
      size: file.size,
      mime: file.type || mimeForFile(storedName),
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
    project.discs = Math.max(project.discs ?? 1, discNumber);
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

  await writeDb(db);
  return NextResponse.json(sanitizeDb(db));
}
