'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/format';

const FIRST_LOOK_MS = 3000;
const LEAVE_MS = 500;
const OPEN_MS = 120;

/**
 * The player's place at the bottom of the window. It shows in full when music starts, then shrinks
 * to its cover, title, buttons and waveform when the mouse is elsewhere (`is-compact`).
 * Touch screens and narrow windows always get the full player.
 */
export function PlayerDock({ className, children }: { className?: string; children: ReactNode }) {
  const [compact, setCompact] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const dragging = useRef(false);
  const inside = useRef(false);

  const later = useCallback((next: boolean, ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCompact(next), ms);
  }, []);

  useEffect(() => {
    later(true, FIRST_LOOK_MS);
    // Dragging along the waveform can leave the player. Wait for the mouse to let go.
    const release = () => {
      if (!dragging.current) return;
      dragging.current = false;
      if (!inside.current) later(true, LEAVE_MS);
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.clearTimeout(timer.current);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, [later]);

  return (
    <div
      className={cn('player-dock-wrap', compact && 'is-compact', className)}
      onPointerEnter={() => {
        inside.current = true;
        later(false, OPEN_MS);
      }}
      onPointerLeave={() => {
        inside.current = false;
        if (!dragging.current) later(true, LEAVE_MS);
      }}
      onPointerDown={() => {
        dragging.current = true;
      }}
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) later(false, 0);
      }}
      onBlur={(e) => {
        if (!inside.current && !e.currentTarget.contains(e.relatedTarget)) later(true, LEAVE_MS);
      }}
    >
      {children}
    </div>
  );
}
