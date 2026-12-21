import type { DiscoverItem, LibraryData, LockedSharePayload, SharePayload } from './types';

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

export async function apiLibrary(): Promise<LibraryData> {
  const res = await fetch('/api/library', { cache: 'no-store' });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(await failMessage(res, data));
  return data as LibraryData;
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

export function apiUpload(form: FormData, onProgress?: (percent: number) => void): Promise<LibraryData> {
  return xhrUpload('/api/upload', form, onProgress);
}

export function apiUploadVersion(
  trackId: string,
  form: FormData,
  onProgress?: (percent: number) => void,
): Promise<LibraryData> {
  return xhrUpload(`/api/tracks/${encodeURIComponent(trackId)}/versions`, form, onProgress);
}

export async function apiShare(token: string, password?: string): Promise<ShareResult> {
  const query = password ? `?password=${encodeURIComponent(password)}` : '';
  const res = await fetch(`/api/share/${encodeURIComponent(token)}${query}`, { cache: 'no-store' });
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

export function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : 'Something went wrong. Try again.';
}
