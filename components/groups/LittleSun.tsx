'use client';

import { useEffect, useRef } from 'react';
import { memberColor } from '@/lib/groups';
import { BAYER, rand } from '@/lib/orbit/world';

const W = 84, H = 60;

/** A group as a tiny pixel sun, with one ring per member and a few of its songs going round. */
export function LittleSun({ colors, songs, seed }: { colors: number[]; songs: number; seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g) return;
    const rings = colors.slice(0, 5), planets = Math.min(26, songs), tilt = rand(seed, 3) * 0.5 - 0.25;
    const image = g.createImageData(W, H), d = image.data;
    const dot = (x: number, y: number, hex: string, a: number) => {
      const px = Math.round(x), py = Math.round(y), o = (py * W + px) * 4;
      if (px < 0 || py < 0 || px >= W || py >= H) return;
      for (let i = 0; i < 3; i++) d[o + i] = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
      d[o + 3] = a * 255;
    };
    const spot = (ring: number, angle: number) => {
      const r = 17 + ring * 5.2, x = Math.cos(angle) * r, y = Math.sin(angle) * r * 0.42;
      return { x: W / 2 + x, y: H / 2 + y + x * tilt * (1 - ring * 0.12), front: Math.sin(angle) > 0 };
    };
    const draw = (t: number) => {
      d.fill(0);
      const pass = (front: boolean) => {
        rings.forEach((c, ring) => {
          for (let i = 0; i < 150; i++) {
            const p = spot(ring, (i / 150) * Math.PI * 2);
            if (p.front === front && i % 3) dot(p.x, p.y, memberColor(c), 0.5);
          }
        });
        for (let i = 0; i < planets; i++) {
          const ring = i % rings.length, p = spot(ring, rand(seed + i, 7) * Math.PI * 2 + t / (5 + ring * 3)), big = rand(seed + i, 8) > 0.5;
          if (p.front !== front) continue;
          const c = memberColor(rings[ring]);
          dot(p.x, p.y, '#ffffff', 1); dot(p.x + 1, p.y, c, 1); dot(p.x, p.y + 1, c, 1); dot(p.x + 1, p.y + 1, c, 0.6);
          if (big) { dot(p.x - 1, p.y, c, 1); dot(p.x, p.y - 1, c, 1); }
        }
      };
      pass(false);
      for (let y = -16; y <= 16; y++) {
        for (let x = -16; x <= 16; x++) {
          const r = Math.hypot(x, y), grain = BAYER[(y & 3) * 4 + (x & 3)];
          if (r > 15.5) continue;
          const wave = Math.sin(x * 0.5 + t * 0.7 + seed) * 1.6 + Math.sin(x * 0.23 - t * 0.4) * 1.4;
          if (r > 11) { if ((15.5 - r) / 9 > grain) dot(W / 2 + x, H / 2 + y, '#d8641c', 1); continue; }
          dot(W / 2 + x, H / 2 + y, y > wave + 1 ? (y > wave + 5 + grain * 3 ? '#a93213' : '#d4501c') : x + y < -7 + grain * 4 ? '#ffd98c' : '#f39436', 1);
        }
      }
      pass(true);
      g.putImageData(image, 0, 0);
    };
    draw(0);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => { if (!document.hidden) draw(performance.now() / 1000); }, 110);
    return () => clearInterval(timer);
  }, [colors, songs, seed]);
  return <canvas ref={ref} width={W} height={H} aria-hidden="true" />;
}
