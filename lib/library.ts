import fs from 'node:fs/promises';
import path from 'node:path';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { libraryChanges, rowsToDb, type CloudRows, type SharePasswords } from './cloudLibrary';
import { hashPassword, readDb, UPLOAD_DIR, writeDb } from './store';
import { FILE_URL, MUSIC_BUCKET, SUPABASE_URL } from './supabase/config';
import { currentUser, serverSupabase } from './supabase/server';
import type { Account, Db, Share } from './types';

/** The Maya demo is for testing only, so a published site never offers it. */
export const DEMO_ALLOWED = process.env.NODE_ENV !== 'production';
export const DEMO_COOKIE = 'orbit_demo';

export type OpenLibrary = {
  db: Db;
  account: Account;
  /** Sets a share password ('' or null removes it). Takes effect on save. */
  setPassword: (share: Share, password: string | null) => void;
  save: () => Promise<void>;
  /** Deletes stored files that nothing uses any more. */
  removeFiles: (urls: string[]) => Promise<void>;
};

export class LibraryError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function inDemo() {
  return DEMO_ALLOWED && (await cookies()).get(DEMO_COOKIE)?.value === '1';
}

/** Opens the library of whoever sent this request. */
export async function openLibrary(): Promise<OpenLibrary> {
  if (await inDemo()) {
    const db = await readDb();
    return {
      db,
      account: { id: 'demo', demo: true, onboarded: true, look: null },
      setPassword: (share, password) => {
        share.passwordHash = password ? hashPassword(password) : null;
      },
      save: () => writeDb(db),
      removeFiles: async (urls) => {
        // Only uploads made here. The demo's bundled songs and covers stay.
        const names = urls.map((url) => /^\/api\/(?:media|cover)\/((?:cover_)?up_[a-z0-9]+\.[a-z0-9]+)$/i.exec(url)?.[1]);
        await Promise.all(names.map((name) => name && fs.rm(path.join(/* turbopackIgnore: true */ UPLOAD_DIR, name), { force: true })));
      },
    };
  }

  if (!SUPABASE_URL) throw new LibraryError('Accounts are not set up here yet.', 401);
  const supabase = await serverSupabase();
  const user = await currentUser(supabase);
  if (!user) throw new LibraryError('Log in to open your orbit.', 401);
  const { data, error } = await supabase.rpc('load_library');
  if (error) {
    console.error('Could not load library:', error);
    throw new LibraryError('Your library could not be loaded. Try again.', 502);
  }
  const rows = data as CloudRows;
  if (!rows.profile) throw new LibraryError('This account no longer exists. Log in again.', 401);
  const db = rowsToDb(rows, user.email);
  const before = structuredClone(db);
  const passwords: SharePasswords = new Map();
  return {
    db,
    account: {
      id: user.id, demo: false, onboarded: !!rows.profile.onboarded_at,
      look: rows.profile.look ?? null,
    },
    setPassword: (share, password) => {
      passwords.set(share.id, password || null);
      share.passwordHash = password ? 'set' : null;
    },
    save: async () => {
      const kept = new Set(db.shares.map((s) => s.id));
      for (const id of passwords.keys()) if (!kept.has(id)) passwords.delete(id);
      const changes = libraryChanges(before, db, passwords);
      if (!changes) return;
      const result = await supabase.rpc('save_library', { changes });
      if (result.error) {
        console.error('Could not save library:', result.error);
        throw new LibraryError('That could not be saved. Try again.', 502);
      }
    },
    removeFiles: async (urls) => {
      const paths = urls.filter((url) => url.startsWith(FILE_URL)).map((url) => url.slice(FILE_URL.length));
      if (!paths.length) return;
      const result = await supabase.storage.from(MUSIC_BUCKET).remove(paths);
      if (result.error) console.error('Could not delete old files:', result.error);
    },
  };
}

export function libraryErrorResponse(err: unknown) {
  if (err instanceof LibraryError) return NextResponse.json({ error: err.message }, { status: err.status });
  console.error(err);
  return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 });
}
