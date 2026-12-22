import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { DEMO_ALLOWED, DEMO_COOKIE } from '@/lib/library';

/** Opens the Maya testing library. Not available on a published site. */
export async function POST() {
  if (!DEMO_ALLOWED) return NextResponse.json({ error: 'Not available.' }, { status: 404 });
  (await cookies()).set(DEMO_COOKIE, '1', { httpOnly: true, sameSite: 'lax', path: '/' });
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  (await cookies()).delete(DEMO_COOKIE);
  return NextResponse.json({ ok: true });
}
