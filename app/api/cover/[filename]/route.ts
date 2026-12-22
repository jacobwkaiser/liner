import fs from 'node:fs/promises';
import path from 'node:path';
import { DEMO_ALLOWED } from '@/lib/library';
import { cleanAudioFilename, UPLOAD_DIR } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IMAGE_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export async function GET(_request: Request, ctx: { params: Promise<{ filename: string }> }) {
  // Only the testing library keeps its files here. A published site never serves them.
  if (!DEMO_ALLOWED) return new Response('Not found', { status: 404 });
  const { filename } = await ctx.params;
  const safe = cleanAudioFilename(filename);
  const type = IMAGE_TYPES[path.extname(safe).toLowerCase()];
  if (!safe || safe !== filename || !safe.startsWith('cover_') || !type) {
    return new Response('Not found', { status: 404 });
  }
  try {
    const buffer = await fs.readFile(path.join(UPLOAD_DIR, safe));
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': type,
        'Content-Length': String(buffer.length),
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
