import { NextResponse } from 'next/server';
import { libraryErrorResponse, openLibrary } from '@/lib/library';
import { sanitizeDb } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { db, account } = await openLibrary();
    return NextResponse.json({ library: sanitizeDb(db), account });
  } catch (err) {
    return libraryErrorResponse(err);
  }
}
