import type { OpenLibrary } from './library';
import { buildSharePayload, publicOwner } from './share';
import { toPayload, type ShareInfo } from './shareAccess';
import { serverSupabase } from './supabase/server';
import type { SharePayload, SocialPage, SocialPost, SocialSong } from './types';

type CloudSong = ShareInfo & { note: string; postedAt: string; mine: boolean; tags: string[] };

function toSong(payload: SharePayload, extra: Pick<SocialSong, 'note' | 'postedAt' | 'mine' | 'tags'>): SocialSong {
  return {
    ...extra,
    token: payload.share.token,
    title: payload.project.title,
    trackCount: payload.share.targetType === 'project' ? payload.tracks.length : 1,
    artwork: payload.project.artwork,
    plays: payload.share.plays,
    author: { name: payload.owner.name, handle: payload.owner.handle },
    tracks: payload.tracks,
  };
}

/** Everything on the social page. */
export async function socialPage({ db, account }: OpenLibrary): Promise<SocialPage> {
  if (account.demo) return demoPage(db);
  const { data, error } = await (await serverSupabase()).rpc('list_social');
  if (error) throw error;
  const page = data as { songs: CloudSong[]; posts: SocialPost[] };
  return {
    songs: page.songs.flatMap((info) => {
      const payload = toPayload(info);
      return payload?.tracks.length ? [toSong(payload, info)] : [];
    }),
    posts: page.posts,
  };
}

/** The testing library's own posts. Nobody else is in there. */
function demoPage(db: OpenLibrary['db']): SocialPage {
  const owner = publicOwner(db.user);
  const posts = db.demoPosts ?? [];
  const mine = db.shares.filter((s) => s.active && s.listed && !s.passwordHash).flatMap((share) => {
    const payload = buildSharePayload(db, share, owner);
    if (!payload?.tracks.length) return [];
    const post = posts.find((p) => p.shareId === share.id);
    const projectId = share.targetType === 'project' ? share.targetId : db.tracks.find((t) => t.id === share.targetId)?.projectId;
    return [toSong(payload, {
      note: post?.body ?? '', postedAt: post?.createdAt ?? share.createdAt, mine: true,
      tags: (db.projects.find((p) => p.id === projectId)?.tags ?? []).map((t) => t.toLowerCase()),
    })];
  });
  const newest = (a: string, b: string) => b.localeCompare(a);
  return {
    songs: mine.sort((a, b) => newest(a.postedAt, b.postedAt)),
    posts: posts
      .filter((p) => !p.shareId)
      .map((p) => ({
        id: p.id, title: p.title, body: p.body, createdAt: p.createdAt, mine: true, author: { name: owner.name, handle: owner.handle },
      }))
      .sort((a, b) => newest(a.createdAt, b.createdAt)),
  };
}
