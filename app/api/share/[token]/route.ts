import { NextResponse } from 'next/server';
import { libraryErrorResponse } from '@/lib/library';
import { openShare } from '@/lib/shareAccess';

export const dynamic = 'force-dynamic';

/** Opens a share link. The password comes in the body so it never shows up in an address. */
export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const body = (await request.json().catch(() => ({}))) as { password?: unknown };
  const password = typeof body.password === 'string' ? body.password.slice(0, 200) : undefined;
  try {
    const opened = await openShare(token, password);
    if (opened.status === 'ok') return NextResponse.json(opened.payload);
    if (opened.status === 'missing') return NextResponse.json({ error: 'This link is no longer available.' }, { status: 404 });
    if (opened.status === 'slow') {
      return NextResponse.json({ error: 'Too many wrong passwords. Try again in 10 minutes.' }, { status: 429 });
    }
    const invalid = opened.status === 'invalid';
    return NextResponse.json({ locked: true, invalid, owner: opened.owner }, { status: invalid ? 401 : 200 });
  } catch (err) {
    return libraryErrorResponse(err);
  }
}
