export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
export const MUSIC_BUCKET = 'music';
/** Gives up on a slow answer. Supabase's own retries can hold a page for half a minute. */
export function inTime<T>(task: Promise<T>, ms = 6000): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([task, new Promise<null>((done) => { timer = setTimeout(() => done(null), ms); })]).finally(() => clearTimeout(timer));
}
/** App address of a stored file. The rest of the URL is the file's path in the bucket. */
export const FILE_URL = '/api/file/';
