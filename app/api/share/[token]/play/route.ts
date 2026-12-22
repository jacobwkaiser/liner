import { NextResponse } from 'next/server';
import { demoShare, listenerId, shareGrant } from '@/lib/shareAccess';
import { newId, verifyPassword, writeDb } from '@/lib/store';
import { serverSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  let body: { trackId?: string; password?: string };
  try {
    body = (await request.json()) as { trackId?: string; password?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const demo = await demoShare(token);
  if (!demo) {
    const supabase = await serverSupabase();
    const { data, error } = await supabase.rpc('record_share_play', {
      p_token: token, p_track: String(body.trackId ?? ''), p_listener: await listenerId(), p_grant: await shareGrant(token),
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
  let projectTitle = '';
  let projectId: string | undefined;
  if (share.targetType === 'project') {
    const project = db.projects.find((p) => p.id === share.targetId && !p.deletedAt);
    if (!project) return NextResponse.json({ error: 'This link is no longer available.' }, { status: 404 });
    allowedTrackIds = project.trackIds;
    projectTitle = project.title;
    projectId = project.id;
  } else {
    const track = db.tracks.find((t) => t.id === share.targetId && !t.deletedAt);
    if (!track) return NextResponse.json({ error: 'This link is no longer available.' }, { status: 404 });
    allowedTrackIds = [track.id];
    projectTitle = track.projectId
      ? db.projects.find((p) => p.id === track.projectId)?.title ?? 'Shared track'
      : 'Shared track';
    projectId = track.projectId ?? undefined;
  }

  const track = db.tracks.find((t) => t.id === body.trackId && !t.deletedAt && allowedTrackIds.includes(t.id));
  if (!track) {
    return NextResponse.json({ error: 'Track not found in this link.' }, { status: 404 });
  }

  const now = new Date().toISOString();
  share.plays += 1;
  share.listeners += 1;
  track.plays += 1;
  track.listeners += 1;
  db.activity.unshift({
    id: newId('act'),
    kind: 'listen',
    text: `A listener played “${track.title}”`,
    detail: share.targetType === 'project' ? projectTitle : 'Shared with a private link',
    trackId: track.id,
    projectId,
    actor: 'A listener',
    createdAt: now,
    read: false,
  });
  db.activity = db.activity.slice(0, 80);
  db.updatedAt = now;

  await writeDb(db);
  return NextResponse.json({ ok: true, plays: share.plays, listeners: share.listeners });
}
