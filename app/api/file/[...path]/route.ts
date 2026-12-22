import { NextResponse } from 'next/server';
import { shareHeaders } from '@/lib/shareAccess';
import { MUSIC_BUCKET } from '@/lib/supabase/config';
import { serverSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * A steady address for a private file. Checks that you may have it (your own, or on a share
 * link you opened), then sends you to a temporary address that stops working after an hour.
 */
export async function GET(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const filePath = (await ctx.params).path.join('/');
  const query = new URL(request.url).searchParams;
  const token = query.get('share');
  const supabase = await serverSupabase(token ? await shareHeaders(token) : {});
  const name = (query.get('download') ?? '').replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 120);
  const { data } = await supabase.storage
    .from(MUSIC_BUCKET)
    .createSignedUrl(filePath, 3600, query.has('download') ? { download: name || true } : undefined);
  if (!data?.signedUrl) return new Response('Not found', { status: 404 });
  return NextResponse.redirect(data.signedUrl, { status: 307, headers: { 'Cache-Control': 'private, max-age=300' } });
}
