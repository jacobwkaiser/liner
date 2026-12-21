'use client';

import { LayoutGrid, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { cn } from '@/lib/format';
import type { LibraryData } from '@/lib/types';
import { Logo } from '../Logo';

type StageViewProps = {
  data: LibraryData;
  currentId: string | null;
  isPlaying: boolean;
  onAddTrack: () => void;
  onOpenTrack: (trackId: string) => void;
  onOpenLibrary: () => void;
};

/** Stable 0..1 pseudo-random numbers from a string, so each cover keeps its own orbit. */
function seeded(id: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967295;
}

export function StageView({ data, currentId, isPlaying, onAddTrack, onOpenTrack, onOpenLibrary }: StageViewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const tracks = useMemo(() => data.tracks.filter((t) => !t.deletedAt), [data.tracks]);

  // Each track gets its own depth and orbit. Far = small, soft and faint; near = larger and sharper.
  const orbits = useMemo(
    () =>
      tracks.map((track, index) => {
        const depth = 0.15 + 0.85 * seeded(track.id, 1);
        return {
          id: track.id,
          depth,
          angle0: ((index + seeded(track.id, 2) * 0.6) / Math.max(tracks.length, 1)) * Math.PI * 2,
          rx: 0.2 + 0.3 * seeded(track.id, 3),
          ry: 0.18 + 0.3 * seeded(track.id, 4),
          speed: (0.018 + 0.03 * seeded(track.id, 5)) * (seeded(track.id, 6) > 0.5 ? 1 : -1),
          bob: 6 + 10 * seeded(track.id, 7),
          phase: seeded(track.id, 8) * Math.PI * 2,
          size: 38 + 116 * depth * depth,
        };
      }),
    [tracks],
  );

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let raf = 0;
    const start = performance.now();

    const place = (time: number) => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      const cx = w / 2;
      const cy = h / 2;
      for (const o of orbits) {
        const el = itemRefs.current.get(o.id);
        if (!el) continue;
        const a = o.angle0 + time * o.speed;
        const x = cx + Math.cos(a) * o.rx * w + pointer.x * (8 + 36 * o.depth);
        const y = cy + Math.sin(a) * o.ry * h + Math.sin(time * 0.35 + o.phase) * o.bob + pointer.y * (8 + 36 * o.depth);
        el.style.transform = `translate3d(${x - o.size / 2}px, ${y - o.size / 2}px, 0)`;
      }
    };

    if (reduce) {
      place(0);
      const onResize = () => place(0);
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }

    const tick = (now: number) => {
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      place((now - start) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const onMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * -2;
      pointer.ty = (e.clientY / window.innerHeight - 0.5) * -2;
    };
    window.addEventListener('pointermove', onMove);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, [orbits]);

  return (
    <div className="stage" ref={stageRef}>
      <div className="stage-glow" aria-hidden="true" />
      <div className="stage-grain" aria-hidden="true" />

      {orbits.map((o) => {
        const track = tracks.find((t) => t.id === o.id);
        if (!track) return null;
        const live = currentId === track.id && isPlaying;
        return (
          <button
            key={o.id}
            type="button"
            ref={(el) => {
              if (el) itemRefs.current.set(o.id, el);
              else itemRefs.current.delete(o.id);
            }}
            className={cn('stage-item', live && 'is-live')}
            style={{
              width: o.size,
              height: o.size,
              zIndex: Math.round(o.depth * 10),
              opacity: 0.5 + 0.5 * o.depth,
              filter: `blur(${((1 - o.depth) * 3).toFixed(2)}px)`,
            }}
            onClick={() => onOpenTrack(track.id)}
            aria-label={`Open ${track.title}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={track.artwork} alt="" draggable={false} />
            <span className="stage-item-title">{track.title}</span>
          </button>
        );
      })}

      <header className="stage-top">
        <Logo />
        <button type="button" className="glass glass-round" onClick={onOpenLibrary} aria-label="Open library" title="Library">
          <LayoutGrid size={17} />
        </button>
      </header>

      <div className="stage-center">
        <button type="button" className="glass glass-round stage-add" onClick={onAddTrack} aria-label="Add track">
          <Plus size={34} strokeWidth={1.6} />
        </button>
        <span className="stage-add-label">Add track</span>
      </div>
    </div>
  );
}
