import fs from 'node:fs/promises';
import path from 'node:path';
import { isAudioFile, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB } from './format';
import { audioExtension, newId, UPLOAD_DIR } from './store';
import { FILE_URL, MUSIC_BUCKET } from './supabase/config';
import { serverSupabase } from './supabase/server';
import type { Account } from './types';

const MAX_COVER_BYTES = 8 * 1024 * 1024;
const COVER_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

export class UploadError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** An audio file that is already stored, ready to be added to a library. */
export type StoredUpload = {
  name: string;
  type: string;
  size: number;
  audioUrl: string;
  coverUrl?: string;
  /** Title, duration and waveform peaks worked out in the browser. */
  info: Record<string, unknown>;
};

type Upload = { fields: Record<string, unknown>; files: StoredUpload[] };

export function cleanPeaks(values: unknown): number[] {
  if (Array.isArray(values) && values.length >= 8) {
    return values.slice(0, 160).map((v) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(1, Math.max(0.06, n)) : 0.4;
    });
  }
  return Array.from({ length: 96 }, (_, i) => 0.28 + 0.3 * Math.abs(Math.sin(i * 0.43)));
}

/**
 * Reads an upload. Accounts send files straight from the browser to private storage and then
 * tell us where they are. The demo sends the files themselves, which are saved on this computer.
 */
export async function readUpload(request: Request, account: Account): Promise<Upload> {
  const upload = account.demo ? await readDemoUpload(request) : await readStoredUpload(request, account.id);
  if (!upload.files.length) throw new UploadError('Choose at least one audio file.', 400);
  return upload;
}

async function readStoredUpload(request: Request, userId: string): Promise<Upload> {
  const fields = (await request.json().catch(() => null)) as (Record<string, unknown> & { files?: unknown }) | null;
  if (!fields || !Array.isArray(fields.files)) throw new UploadError('Could not read the upload.', 400);
  const bucket = (await serverSupabase()).storage.from(MUSIC_BUCKET);

  /** Only accepts a file that is really in this person's own folder. */
  const check = async (value: unknown, folder: string, kind: string) => {
    const filePath = String(value ?? '');
    const [owner, dir, file, ...rest] = filePath.split('/');
    if (owner !== userId || dir !== folder || rest.length || !/^[a-z0-9-]+\.[a-z0-9]{2,5}$/i.test(file ?? '')) {
      throw new UploadError('That file could not be found. Try the upload again.', 400);
    }
    const { data, error } = await bucket.info(filePath);
    if (error || !data) throw new UploadError('That file could not be found. Try the upload again.', 400);
    const type = data.contentType ?? '';
    if (!type.startsWith(kind) && !(kind === 'audio/' && type === 'video/webm')) {
      throw new UploadError('That file type is not supported.', 415);
    }
    return { url: `${FILE_URL}${filePath}`, type, size: data.size ?? 0 };
  };

  const files = await Promise.all(
    fields.files.slice(0, 50).map(async (raw): Promise<StoredUpload> => {
      const entry = (raw ?? {}) as Record<string, unknown>;
      const audio = await check(entry.path, 'audio', 'audio/');
      const cover = entry.coverPath ? await check(entry.coverPath, 'covers', 'image/') : null;
      return {
        name: String(entry.name ?? 'track').slice(0, 200),
        type: audio.type,
        size: audio.size,
        audioUrl: audio.url,
        coverUrl: cover?.url,
        info: (entry.info ?? {}) as Record<string, unknown>,
      };
    }),
  );
  return { fields, files };
}

async function readDemoUpload(request: Request): Promise<Upload> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new UploadError('Could not read the upload.', 400);
  }
  const incoming = [...form.getAll('files'), form.get('file')].filter((f): f is File => f instanceof File && f.size > 0);
  let meta: Record<string, unknown>[] = [];
  try {
    const parsed = JSON.parse(String(form.get('meta') ?? '[]'));
    meta = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    meta = [];
  }
  incoming.forEach((file) => {
    if (file.size > MAX_UPLOAD_BYTES) throw new UploadError(`“${file.name}” is larger than ${MAX_UPLOAD_MB} MB. Use a smaller file.`, 413);
    if (!isAudioFile(file) && file.type !== 'video/webm') throw new UploadError(`“${file.name}” is not a supported audio file.`, 415);
  });

  await fs.mkdir(/* turbopackIgnore: true */ UPLOAD_DIR, { recursive: true });
  const files: StoredUpload[] = [];
  for (const [i, file] of incoming.entries()) {
    const id = newId('up');
    const audioName = `${id}.${audioExtension(file.name, file.type)}`;
    let coverUrl: string | undefined;
    const cover = form.get(`cover_${i}`);
    if (cover instanceof File && cover.size > 0) {
      const ext = COVER_EXT[cover.type];
      if (!ext) throw new UploadError(`Cover art for “${file.name}” must be a JPG, PNG, WebP or GIF image.`, 415);
      if (cover.size > MAX_COVER_BYTES) throw new UploadError(`Cover art for “${file.name}” is larger than 8 MB. Use a smaller image.`, 413);
      await fs.writeFile(path.join(/* turbopackIgnore: true */ UPLOAD_DIR, `cover_${id}.${ext}`), Buffer.from(await cover.arrayBuffer()));
      coverUrl = `/api/cover/cover_${id}.${ext}`;
    }
    await fs.writeFile(path.join(/* turbopackIgnore: true */ UPLOAD_DIR, audioName), Buffer.from(await file.arrayBuffer()));
    files.push({ name: file.name, type: file.type, size: file.size, audioUrl: `/api/media/${audioName}`, coverUrl, info: meta[i] ?? {} });
  }
  const fields = Object.fromEntries(['projectId', 'folderId', 'note'].map((key) => [key, form.get(key)]));
  return { fields, files };
}
