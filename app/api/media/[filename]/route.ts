import fs from 'node:fs/promises';
import path from 'node:path';
import { DEMO_ALLOWED } from '@/lib/library';
import { cleanAudioFilename, mimeForFile, UPLOAD_DIR } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, ctx: { params: Promise<{ filename: string }> }) {
  // Only the testing library keeps its files here. A published site never serves them.
  if (!DEMO_ALLOWED) return new Response('Not found', { status: 404 });
  const { filename } = await ctx.params;
  const safe = cleanAudioFilename(filename);
  if (!safe || safe !== filename || safe.includes('..')) {
    return new Response('Not found', { status: 404 });
  }
  const filePath = path.join(UPLOAD_DIR, safe);
  let stat;
  try {
    stat = await fs.stat(filePath);
  } catch {
    return new Response('Not found', { status: 404 });
  }

  const baseHeaders: Record<string, string> = {
    'Content-Type': mimeForFile(safe),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600',
    'Content-Disposition': 'inline',
  };

  const range = request.headers.get('range');
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (match) {
      const size = stat.size;
      let start: number;
      let end: number;
      if (match[1] === '' && match[2] !== '') {
        const suffix = Number(match[2]);
        start = Math.max(0, size - suffix);
        end = size - 1;
      } else {
        start = match[1] === '' ? 0 : Number(match[1]);
        end = match[2] === '' ? size - 1 : Math.min(size - 1, Number(match[2]));
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
        return new Response('Range not satisfiable', {
          status: 416,
          headers: { 'Content-Range': `bytes */${size}` },
        });
      }
      const handle = await fs.open(filePath, 'r');
      try {
        const length = end - start + 1;
        const chunk = Buffer.alloc(length);
        await handle.read(chunk, 0, length, start);
        return new Response(new Uint8Array(chunk), {
          status: 206,
          headers: {
            ...baseHeaders,
            'Content-Range': `bytes ${start}-${end}/${size}`,
            'Content-Length': String(length),
          },
        });
      } finally {
        await handle.close();
      }
    }
  }

  const buffer = await fs.readFile(filePath);
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: { ...baseHeaders, 'Content-Length': String(buffer.length) },
  });
}
