import { NextResponse } from 'next/server';
import { inDemo, libraryErrorResponse } from '@/lib/library';
import { discoverItems } from '@/lib/shareAccess';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json({ items: await discoverItems(await inDemo()) });
  } catch (err) {
    return libraryErrorResponse(err);
  }
}
