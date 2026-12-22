import { NextResponse } from 'next/server';
import { LibraryError, libraryErrorResponse, openLibrary } from '@/lib/library';
import { sanitizeDb } from '@/lib/store';
import { currentUser, serverSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Saves the signed-in person's profile, look, or that they finished the tour. */
export async function PATCH(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const { db, account, save } = await openLibrary();
    const patch: Record<string, unknown> = {};

    if ('name' in body) {
      const name = String(body.name ?? '').trim();
      if (!name || name.length > 60) throw new LibraryError('Add your name (up to 60 characters).', 400);
      patch.name = name;
      patch.studio_name = `${name}'s studio`;
    }
    if ('handle' in body) {
      const handle = String(body.handle ?? '').trim().replace(/^@+/, '').toLowerCase();
      if (!/^[a-z0-9._-]{2,24}$/.test(handle)) {
        throw new LibraryError('Use 2 to 24 letters, numbers, dots, dashes or underscores for your handle.', 400);
      }
      patch.handle = handle;
    }
    if ('avatar' in body) {
      const avatar = body.avatar ? String(body.avatar) : null;
      if (avatar && (!/^data:image\/(png|jpeg|webp);base64,/.test(avatar) || avatar.length > 400_000)) {
        throw new LibraryError('That photo could not be used. Try another one.', 400);
      }
      patch.avatar = avatar;
    }
    if (body.look && typeof body.look === 'object') patch.look = body.look;
    if (body.onboarded === true) patch.onboarded_at = new Date().toISOString();

    if (Object.keys(patch).length && !account.demo) {
      const supabase = await serverSupabase();
      const user = await currentUser(supabase);
      const { error } = await supabase.from('profiles').update(patch).eq('id', user?.id ?? '');
      if (error?.code === '23505') throw new LibraryError('That handle is taken. Try another one.', 409);
      if (error) {
        console.error('Could not save profile:', error);
        throw new LibraryError('Your profile could not be saved. Try again.', 502);
      }
    }
    const user = db.user;
    if ('name' in patch) Object.assign(user, { name: patch.name, studioName: patch.studio_name });
    if ('handle' in patch) user.handle = patch.handle as string;
    if ('avatar' in patch) user.avatar = (patch.avatar as string | null) ?? undefined;
    if (account.demo && Object.keys(patch).length) await save();
    return NextResponse.json(sanitizeDb(db));
  } catch (err) {
    return libraryErrorResponse(err);
  }
}
