import { NextResponse } from 'next/server';
import { LibraryError, libraryErrorResponse, openLibrary } from '@/lib/library';
import { ensureShare } from '@/lib/share';
import { socialPage } from '@/lib/social';
import { newId, sanitizeDb } from '@/lib/store';
import { serverSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json(await socialPage(await openLibrary()));
  } catch (err) {
    return libraryErrorResponse(err);
  }
}

/** Posts a song or a blog entry, takes one of yours down, or reports someone else's. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const text = (key: string) => String(body[key] ?? '').trim();
    const library = await openLibrary();
    const { db, account } = library;
    const now = new Date().toISOString();

    const add = async (post: { shareId?: string; title: string; body: string }) => {
      const id = newId('po');
      if (account.demo) {
        db.demoPosts = [{ id, ...post, createdAt: now }, ...(db.demoPosts ?? [])];
        return library.save();
      }
      const { error } = await (await serverSupabase())
        .from('posts').insert({ id, share_id: post.shareId ?? null, title: post.title, body: post.body });
      if (error) {
        console.error('Could not save post:', error);
        throw new LibraryError('Your post could not be saved. Try again.', 502);
      }
    };
    const remove = async (column: 'id' | 'share_id', value: string) => {
      if (account.demo) {
        db.demoPosts = (db.demoPosts ?? []).filter((p) => (column === 'id' ? p.id : p.shareId) !== value);
        return library.save();
      }
      const { error } = await (await serverSupabase()).from('posts').delete().eq(column, value);
      if (error) throw new LibraryError('That could not be taken down. Try again.', 502);
    };

    switch (body.kind) {
      case 'song': {
        const track = db.tracks.find((t) => t.id === body.trackId && !t.deletedAt);
        if (!track) throw new LibraryError('Pick one of your songs first.', 400);
        const note = text('note');
        if (note.length > 280) throw new LibraryError('Keep your note under 280 characters.', 400);
        const { share, isNew } = ensureShare(db, 'track', track.id, now);
        // Posting is for listening. Downloads stay off unless the link already allowed them.
        if (isNew) share.allowDownload = false;
        if (share.passwordHash) {
          throw new LibraryError('This song’s link has a password, so it can’t go on the page. Remove the password first.', 400);
        }
        share.active = true;
        share.listed = true;
        await library.save();
        // Posting a song again moves it back to the top with the new note.
        await remove('share_id', share.id);
        await add({ shareId: share.id, title: '', body: note });
        break;
      }
      case 'blog': {
        const title = text('title');
        const entry = text('body');
        if (!title || title.length > 120) throw new LibraryError('Add a title (up to 120 characters).', 400);
        if (!entry || entry.length > 5000) throw new LibraryError('Write something first (up to 5,000 characters).', 400);
        await add({ title, body: entry });
        break;
      }
      case 'remove-song': {
        const share = db.shares.find((s) => s.token === body.token);
        if (!share) throw new LibraryError('That post is already gone.', 404);
        // The link keeps working. It just leaves the page.
        share.listed = false;
        await library.save();
        await remove('share_id', share.id);
        break;
      }
      case 'remove-blog':
        await remove('id', text('id'));
        break;
      case 'report-song':
      case 'report-blog': {
        if (account.demo) break;
        const { error } = await (await serverSupabase()).rpc(
          'report_social', body.kind === 'report-song' ? { p_token: text('token') } : { p_post: text('id') },
        );
        if (error) {
          console.error('Could not save report:', error);
          throw new LibraryError('Your report could not be sent. Try again.', 502);
        }
        break;
      }
      default:
        throw new LibraryError('Unknown request.', 400);
    }
    const fresh = await openLibrary();
    return NextResponse.json({ page: await socialPage(fresh), library: sanitizeDb(fresh.db) });
  } catch (err) {
    return libraryErrorResponse(err);
  }
}
