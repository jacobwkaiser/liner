import { NextResponse } from 'next/server';
import { buildSharePayload, publicOwner } from '@/lib/share';
import { findShare, readDb, verifyPassword } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const db = await readDb();
  const share = findShare(db, token);
  if (!share || !share.active) {
    return NextResponse.json({ error: 'This link is no longer available.' }, { status: 404 });
  }
  const owner = publicOwner(db.user);
  if (share.passwordHash) {
    const password = new URL(request.url).searchParams.get('password') ?? '';
    if (!password) {
      return NextResponse.json({ locked: true, owner });
    }
    if (!verifyPassword(password, share.passwordHash)) {
      return NextResponse.json({ locked: true, invalid: true, owner }, { status: 401 });
    }
  }
  const payload = buildSharePayload(db, share, owner);
  if (!payload) {
    return NextResponse.json({ error: 'This link is no longer available.' }, { status: 404 });
  }
  return NextResponse.json(payload);
}
