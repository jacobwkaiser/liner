import { cookies } from 'next/headers';
import { DEMO_ALLOWED } from './library';
import { buildSharePayload, publicOwner } from './share';
import { findShare, readDb, verifyPassword } from './store';
import { FILE_URL, SUPABASE_URL } from './supabase/config';
import { serverSupabase } from './supabase/server';
import type { DiscoverItem, PublicOwner, PublicTrack, SharePayload } from './types';

/**
 * Everything a listener does with a share link. The database checks the link and its password;
 * unlocking one gives this browser a pass, kept in a cookie that page scripts cannot read.
 */
export type OpenedShare =
  | { status: 'missing' }
  | { status: 'locked' | 'invalid' | 'slow'; owner: PublicOwner }
  | { status: 'ok'; payload: SharePayload };

const grantCookie = (token: string) => `orbit_share_${token.replace(/[^\w-]/g, '')}`;
const LISTENER_COOKIE = 'orbit_listener';
const secure = process.env.NODE_ENV === 'production';

export async function shareGrant(token: string) {
  return (await cookies()).get(grantCookie(token))?.value ?? null;
}

export async function shareHeaders(token: string): Promise<Record<string, string>> {
  const grant = await shareGrant(token);
  const safe = token.replace(/[^\w-]/g, '');
  return grant ? { 'x-orbit-share': safe, 'x-orbit-grant': grant } : { 'x-orbit-share': safe };
}

/** A random id for this browser, so one listener is not counted again and again. */
export async function listenerId() {
  const store = await cookies();
  const saved = store.get(LISTENER_COOKIE)?.value;
  if (saved && /^[0-9a-f-]{36}$/.test(saved)) return saved;
  const id = crypto.randomUUID();
  store.set(LISTENER_COOKIE, id, { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 60 * 60 * 24 * 365 });
  return id;
}

/** The demo's share links live in its file, not in the database. */
export async function demoShare(token: string) {
  if (!DEMO_ALLOWED) return null;
  const db = await readDb();
  const share = findShare(db, token);
  return share ? { db, share } : null;
}

const shared = (url: string, token: string) => (url.startsWith(FILE_URL) ? `${url}?share=${encodeURIComponent(token)}` : url);

export type ShareInfo = {
  share: SharePayload['share'] & { targetId: string };
  owner: PublicOwner;
  project: SharePayload['project'] | null;
  albumTitle: string | null;
  tracks: (PublicTrack & { createdAt: string; updatedAt: string })[];
};

export function toPayload(info: ShareInfo): SharePayload | null {
  const { token } = info.share;
  const first = info.tracks[0];
  const project = info.project ?? (first && info.share.targetType === 'track' ? {
    id: `single_${first.id}`,
    title: first.title,
    description: info.albumTitle ? `A track from “${info.albumTitle}”.` : 'A shared track from the studio.',
    artwork: first.artwork,
    createdAt: first.createdAt,
    updatedAt: first.updatedAt,
  } : null);
  if (!project) return null;
  return {
    locked: false,
    share: info.share,
    owner: info.owner,
    project: { ...project, artwork: shared(project.artwork, token) },
    tracks: info.tracks.map(({ createdAt: _c, updatedAt: _u, ...t }) => ({
      ...t, audioUrl: shared(t.audioUrl, token), artwork: shared(t.artwork, token),
    })),
  };
}

export async function openShare(token: string, password?: string): Promise<OpenedShare> {
  const demo = await demoShare(token);
  if (demo) {
    const { db, share } = demo;
    const owner = publicOwner(db.user);
    if (!share.active) return { status: 'missing' };
    if (share.passwordHash && !password) return { status: 'locked', owner };
    if (!verifyPassword(password ?? '', share.passwordHash)) return { status: 'invalid', owner };
    const payload = buildSharePayload(db, share, owner);
    return payload ? { status: 'ok', payload } : { status: 'missing' };
  }
  if (!SUPABASE_URL) return { status: 'missing' };

  const supabase = await serverSupabase();
  const { data, error } = await supabase.rpc('open_share', {
    p_token: token, p_password: password ?? null, p_grant: await shareGrant(token),
  });
  if (error) throw error;
  if (data.status !== 'ok') return data as OpenedShare;
  if (data.grant) {
    (await cookies()).set(grantCookie(token), data.grant, { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 60 * 60 * 12 });
  }
  const payload = toPayload(data as ShareInfo);
  return payload ? { status: 'ok', payload } : { status: 'missing' };
}

function toDiscoverItem(payload: SharePayload): DiscoverItem {
  return {
    token: payload.share.token,
    targetType: payload.share.targetType,
    title: payload.project.title,
    description: payload.project.description,
    artwork: payload.project.artwork,
    creator: payload.owner,
    trackCount: payload.tracks.length,
    duration: payload.tracks.reduce((sum, t) => sum + t.duration, 0),
    plays: payload.share.plays,
    listeners: payload.share.listeners,
    passwordProtected: false,
    previewTracks: payload.tracks.slice(0, 3).map((t) => ({ title: t.title, duration: t.duration })),
    createdAt: payload.share.createdAt,
  };
}

/** Links their owners chose to list. Never includes password-protected ones. */
export async function discoverItems(demo: boolean): Promise<DiscoverItem[]> {
  let payloads: (SharePayload | null)[] = [];
  if (demo) {
    const db = await readDb();
    payloads = db.shares
      .filter((s) => s.active && s.listed && !s.passwordHash)
      .map((s) => buildSharePayload(db, s, publicOwner(db.user)));
  } else if (SUPABASE_URL) {
    const { data, error } = await (await serverSupabase()).rpc('list_discover');
    if (error) throw error;
    payloads = (data as ShareInfo[]).map(toPayload);
  }
  return payloads
    .filter((p): p is SharePayload => !!p && p.tracks.length > 0)
    .map(toDiscoverItem)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
