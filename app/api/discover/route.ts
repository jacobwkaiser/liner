import { NextResponse } from 'next/server';
import { readDb } from '@/lib/store';
import type { DiscoverItem } from '@/lib/types';
import { buildSharePayload } from '@/lib/share';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await readDb();
  const owner = { name: db.user.name, handle: db.user.handle, studioName: db.user.studioName };
  const items: DiscoverItem[] = [];
  for (const share of db.shares) {
    if (!share.active || !share.listed || share.passwordHash) continue;
    const payload = buildSharePayload(db, share, owner);
    if (!payload || payload.tracks.length === 0) continue;
    items.push({
      token: share.token,
      targetType: share.targetType,
      title: payload.project.title,
      description: payload.project.description,
      artwork: payload.project.artwork,
      creator: payload.owner,
      trackCount: payload.tracks.length,
      duration: payload.tracks.reduce((sum, t) => sum + t.duration, 0),
      plays: share.plays,
      listeners: share.listeners,
      passwordProtected: false,
      previewTracks: payload.tracks.slice(0, 3).map((t) => ({ title: t.title, duration: t.duration })),
      createdAt: share.createdAt,
    });
  }
  items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return NextResponse.json({ items });
}
