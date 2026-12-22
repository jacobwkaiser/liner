import { NextResponse } from 'next/server';
import { demoShare, listenerId, shareGrant } from '@/lib/shareAccess';
import { newId, verifyPassword, writeDb } from '@/lib/store';
import { serverSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** A listener rates a shared track from 1 to 5 stars. */
export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  let body: { trackId?: string; stars?: number; password?: string };
  try {
    body = (await request.json()) as { trackId?: string; stars?: number; password?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const stars = Math.round(Number(body.stars));
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
    return NextResponse.json({ error: 'Choose 1 to 5 stars.' }, { status: 400 });
  }

  const demo = await demoShare(token);
  if (!demo) {
    const supabase = await serverSupabase();
    const { data, error } = await supabase.rpc('rate_share_track', {
      p_token: token, p_track: String(body.trackId ?? ''), p_stars: stars, p_listener: await listenerId(), p_grant: await shareGrant(token),
    });
    if (error) return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 502 });
    return NextResponse.json(data, { status: data.error ? 400 : 200 });
  }
  const { db, share } = demo;
  if (!share.active) {
    return NextResponse.json({ error: 'This link is no longer available.' }, { status: 404 });
  }
  if (share.passwordHash && !verifyPassword(body.password ?? '', share.passwordHash)) {
    return NextResponse.json({ error: 'This link is password protected.' }, { status: 401 });
  }

  let allowedTrackIds: string[] = [];
  if (share.targetType === 'project') {
    const project = db.projects.find((p) => p.id === share.targetId && !p.deletedAt);
    if (!project) return NextResponse.json({ error: 'This link is no longer available.' }, { status: 404 });
    allowedTrackIds = project.trackIds;
  } else {
    allowedTrackIds = [share.targetId];
  }

  const track = db.tracks.find((t) => t.id === body.trackId && !t.deletedAt && allowedTrackIds.includes(t.id));
  if (!track) {
    return NextResponse.json({ error: 'Track not found in this link.' }, { status: 404 });
  }

  const now = new Date().toISOString();
  track.ratingsSum = (track.ratingsSum ?? 0) + stars;
  track.ratingsCount = (track.ratingsCount ?? 0) + 1;
  if (stars === 5) track.ratingsFive = (track.ratingsFive ?? 0) + 1;
  db.activity.unshift({
    id: newId('act'),
    kind: 'note',
    text: `A listener rated “${track.title}” ${stars} out of 5 stars`,
    detail: 'From a share link',
    trackId: track.id,
    projectId: track.projectId ?? undefined,
    actor: 'A listener',
    createdAt: now,
    read: false,
  });
  db.activity = db.activity.slice(0, 80);
  db.updatedAt = now;

  await writeDb(db);
  return NextResponse.json({ ok: true, ratingsSum: track.ratingsSum, ratingsCount: track.ratingsCount, ratingsFive: track.ratingsFive ?? 0 });
}
