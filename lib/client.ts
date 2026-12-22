import { audioExtension } from './audioFiles';
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB } from './format';
import { browserSupabase } from './supabase/browser';
import { MUSIC_BUCKET, SUPABASE_KEY, SUPABASE_URL } from './supabase/config';
import type { Account, DiscoverItem, LibraryData, LockedSharePayload, SharePayload, SocialPage } from './types';

export type ShareResult =
  | { httpStatus: number; data: SharePayload | LockedSharePayload; error?: string }
  | { httpStatus: number; data: null; error: string };

async function parseJson(response: Response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function failMessage(response: Response, data: { error?: string } | null) {
  if (data?.error) return data.error;
  if (response.status === 413) return 'That file is too large.';
  return `Request failed (${response.status}).`;
}

// Whose library is open. Accounts upload straight to private storage; the demo does not.
let account: Account | null = null;

/** The signed-in person's library, or null when nobody is signed in. */
export async function apiLibrary(): Promise<{ library: LibraryData; account: Account } | null> {
  const res = await fetch('/api/library', { cache: 'no-store' });
  if (res.status === 401) return null;
  const data = await parseJson(res);
  if (!res.ok) throw new Error(await failMessage(res, data));
  account = data.account as Account;
  return data as { library: LibraryData; account: Account };
}

/** Saves part of your profile, your look, or that the tour is done. */
export async function apiProfile(patch: Record<string, unknown>, keepalive = false): Promise<LibraryData> {
  const res = await fetch('/api/profile', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
    keepalive,
  });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(await failMessage(res, data));
  return data as LibraryData;
}

/** Opens (or leaves) the Maya testing library. */
export async function apiDemo(open: boolean) {
  await fetch('/api/demo', { method: open ? 'POST' : 'DELETE' });
}

export async function apiAction(action: string, payload: Record<string, unknown> = {}): Promise<LibraryData> {
  const res = await fetch('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }),
  });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(await failMessage(res, data));
  return data as LibraryData;
}

function xhrUpload(url: string, form: FormData, onProgress?: (percent: number) => void): Promise<LibraryData> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.responseType = 'text';
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    xhr.onabort = () => reject(new Error('Upload cancelled.'));
    xhr.onload = () => {
      let data: (LibraryData & { error?: string }) | null = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && data) {
        onProgress?.(100);
        resolve(data);
      } else {
        reject(new Error(data?.error || `Upload failed (${xhr.status}).`));
      }
    };
    xhr.send(form);
  });
}

/** Sends one file to your own private folder and returns where it landed. */
async function storeFile(file: File, folder: 'audio' | 'covers', onLoaded: (bytes: number) => void): Promise<string> {
  const { data } = await browserSupabase().auth.getSession();
  if (!data.session || !account) throw new Error('You are logged out. Log in and try again.');
  const ext = folder === 'audio' ? audioExtension(file.name, file.type) : file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  const path = `${account.id}/${folder}/${crypto.randomUUID()}.${ext}`;
  const type = folder === 'audio' && !/^(audio\/|video\/webm)/.test(file.type) ? AUDIO_TYPES[ext] ?? 'audio/mpeg' : file.type;
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${SUPABASE_URL}/storage/v1/object/${MUSIC_BUCKET}/${path}`);
    xhr.setRequestHeader('Authorization', `Bearer ${data.session!.access_token}`);
    xhr.setRequestHeader('apikey', SUPABASE_KEY);
    xhr.setRequestHeader('Content-Type', type);
    xhr.upload.onprogress = (event) => onLoaded(event.loaded);
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      if (xhr.status === 413 || /too large|exceeded the maximum/i.test(xhr.responseText)) {
        return reject(new Error(`“${file.name}” is larger than ${MAX_UPLOAD_MB} MB. Use a smaller file.`));
      }
      reject(new Error(`“${file.name}” could not be uploaded (${xhr.status}).`));
    };
    xhr.send(file);
  });
  return path;
}

const AUDIO_TYPES: Record<string, string> = {
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg',
  opus: 'audio/ogg', flac: 'audio/flac', webm: 'audio/webm',
};

/** Uploads the files, then adds them to the library. Cleans up if anything goes wrong. */
async function cloudUpload(url: string, form: FormData, onProgress?: (percent: number) => void): Promise<LibraryData> {
  const audio = [...form.getAll('files'), form.get('file')].filter((f): f is File => f instanceof File);
  const covers = audio.map((_, i) => form.get(`cover_${i}`)).map((c) => (c instanceof File ? c : null));
  const tooBig = audio.find((f) => f.size > MAX_UPLOAD_BYTES);
  if (tooBig) throw new Error(`“${tooBig.name}” is larger than ${MAX_UPLOAD_MB} MB. Use a smaller file.`);
  const parsed = JSON.parse(String(form.get('meta') ?? '[]'));
  const meta = Array.isArray(parsed) ? parsed : [parsed];

  const total = [...audio, ...covers].reduce((sum, f) => sum + (f?.size ?? 0), 0) || 1;
  let done = 0;
  const stored: string[] = [];
  const send = async (file: File, folder: 'audio' | 'covers') => {
    const path = await storeFile(file, folder, (bytes) => {
      onProgress?.(Math.min(99, Math.round(((done + Math.min(bytes, file.size)) / total) * 100)));
    });
    done += file.size;
    stored.push(path);
    return path;
  };

  try {
    const files = [];
    for (const [i, file] of audio.entries()) {
      const path = await send(file, 'audio');
      const cover = covers[i];
      files.push({ path, name: file.name, info: meta[i] ?? {}, coverPath: cover ? await send(cover, 'covers') : undefined });
    }
    const fields = Object.fromEntries(['projectId', 'folderId', 'note'].map((key) => [key, form.get(key)]));
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, files }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new Error(await failMessage(res, data));
    onProgress?.(100);
    return data as LibraryData;
  } catch (err) {
    if (stored.length) void browserSupabase().storage.from(MUSIC_BUCKET).remove(stored);
    throw err;
  }
}

export function apiUpload(form: FormData, onProgress?: (percent: number) => void): Promise<LibraryData> {
  return (account?.demo ? xhrUpload : cloudUpload)('/api/upload', form, onProgress);
}

export function apiUploadVersion(
  trackId: string,
  form: FormData,
  onProgress?: (percent: number) => void,
): Promise<LibraryData> {
  return (account?.demo ? xhrUpload : cloudUpload)(`/api/tracks/${encodeURIComponent(trackId)}/versions`, form, onProgress);
}

export async function apiShare(token: string, password?: string): Promise<ShareResult> {
  const res = await fetch(`/api/share/${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await parseJson(res);
  if (!res.ok && !(res.status === 401 && data?.locked)) {
    return { httpStatus: res.status, data: null, error: data?.error || 'This link is no longer available.' };
  }
  return { httpStatus: res.status, data: data as SharePayload | LockedSharePayload, error: data?.error };
}

export async function apiRecordPlay(
  token: string,
  trackId: string,
  password?: string,
): Promise<{ plays: number; listeners: number }> {
  const res = await fetch(`/api/share/${encodeURIComponent(token)}/play`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trackId, password }),
  });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(data?.error || 'Could not record the listen.');
  return data as { plays: number; listeners: number };
}

export async function apiRateShare(
  token: string,
  trackId: string,
  stars: number,
  password?: string,
): Promise<{ ratingsSum: number; ratingsCount: number }> {
  const res = await fetch(`/api/share/${encodeURIComponent(token)}/rate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trackId, stars, password }),
  });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(data?.error || 'Could not send your rating.');
  return data as { ratingsSum: number; ratingsCount: number };
}

export async function apiDiscover(): Promise<DiscoverItem[]> {
  const res = await fetch('/api/discover', { cache: 'no-store' });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(data?.error || 'Could not load Discover.');
  return (data?.items ?? []) as DiscoverItem[];
}

type SocialChange =
  | { kind: 'song'; trackId: string; note: string }
  | { kind: 'blog'; title: string; body: string }
  | { kind: 'remove-song'; token: string }
  | { kind: 'remove-blog'; id: string }
  | { kind: 'report-song'; token: string }
  | { kind: 'report-blog'; id: string };

export async function apiSocial(): Promise<SocialPage> {
  const res = await fetch('/api/social', { cache: 'no-store' });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(await failMessage(res, data));
  return data as SocialPage;
}

/** Posts to the social page, or takes something of yours down. */
export async function apiSocialChange(change: SocialChange): Promise<{ page: SocialPage; library: LibraryData }> {
  const res = await fetch('/api/social', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(await failMessage(res, data));
  return data as { page: SocialPage; library: LibraryData };
}

/** The address that saves a file to disk under a readable name. */
export function downloadUrl(url: string, name: string) {
  if (!url.startsWith('/api/file/')) return url;
  const ext = url.split('?')[0].split('.').pop();
  return `${url}${url.includes('?') ? '&' : '?'}download=${encodeURIComponent(`${name}.${ext}`)}`;
}

export function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : 'Something went wrong. Try again.';
}
