import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Db, LibraryData, Share } from './types';

export const DATA_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const DB_PATH = path.join(DATA_DIR, 'db.json');
export const SEED_PATH = path.join(DATA_DIR, 'seed.json');

/** Old libraries kept a single on/off favorite star. Treat it as a 5 star rating. */
function migrateDb(db: Db): Db {
  for (const track of db.tracks) {
    if (track.favorite && !track.rating) track.rating = 5;
  }
  return db;
}

export async function readDb(): Promise<Db> {
  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    return migrateDb(JSON.parse(raw) as Db);
  } catch {
    const raw = await fs.readFile(SEED_PATH, 'utf8');
    return migrateDb(JSON.parse(raw) as Db);
  }
}

export async function writeDb(db: Db): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${DB_PATH}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2), 'utf8');
  await fs.rename(tmp, DB_PATH);
}

export function newId(prefix: string) {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function generateToken() {
  return crypto.randomBytes(7).toString('base64url');
}

export function hashPassword(password: string) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

export function verifyPassword(password: string, hash: string | null) {
  if (!hash) return true;
  return hashPassword(password) === hash;
}

export function findShare(db: Db, token: string): Share | undefined {
  return db.shares.find((s) => s.token === token);
}

export function sanitizeDb(db: Db): LibraryData {
  return {
    ...db,
    shares: db.shares.map(({ passwordHash, ...rest }) => ({
      ...rest,
      hasPassword: Boolean(passwordHash),
    })),
  };
}

export { audioExtension } from './audioFiles';

export function mimeForFile(filename: string) {
  const ext = path.extname(filename).toLowerCase();
  const map: Record<string, string> = {
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac',
    '.ogg': 'audio/ogg',
    '.oga': 'audio/ogg',
    '.opus': 'audio/ogg',
    '.flac': 'audio/flac',
    '.webm': 'audio/webm',
  };
  return map[ext] ?? 'application/octet-stream';
}

export function cleanAudioFilename(filename: string) {
  return path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '');
}
