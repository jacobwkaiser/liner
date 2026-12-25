import { NextResponse } from 'next/server';

/** Nothing to do here: `proxy.ts` saves the sign-in again, for longer than the browser can by itself. */
export function POST() {
  return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'private, no-store' } });
}
