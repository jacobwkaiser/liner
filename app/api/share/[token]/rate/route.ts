import { NextResponse } from 'next/server';
import { findShare, newId, readDb, verifyPassword, writeDb } from '@/lib/store';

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

  const db = await readDb();
  const share = findShare(db, token);
  if (!share || !share.active) {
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
