'use client';

import { useMemo } from 'react';
import { clamp, cn } from '@/lib/format';

const FALLBACK_PEAKS = Array.from({ length: 96 }, (_, i) => {
  const arc = 0.42 + 0.35 * Math.sin((i / 96) * Math.PI);
  return 0.28 + 0.56 * arc * (0.55 + 0.45 * Math.abs(Math.sin(i * 0.39 + 0.6))) * (0.75 + 0.25 * Math.abs(Math.cos(i * 0.13)));
});

function resample(peaks: number[], bars: number): number[] {
  if (!peaks.length) return new Array(bars).fill(0.32);
  if (peaks.length === bars) return peaks;
  if (peaks.length < bars) {
    return Array.from({ length: bars }, (_, i) => peaks[Math.floor((i / bars) * peaks.length)] ?? 0.3);
  }
  const ratio = peaks.length / bars;
  const out: number[] = [];
  for (let i = 0; i < bars; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.max(start + 1, Math.floor((i + 1) * ratio));
    let max = 0;
    for (let j = start; j < end && j < peaks.length; j += 1) max = Math.max(max, peaks[j]);
    out.push(max);
  }
  return out;
}

export function Waveform({
  peaks,
  bars = 64,
  progress = 0,
  height = 36,
  tone = 'ink',
  className,
  markers,
}: {
  peaks: number[];
  bars?: number;
  progress?: number;
  height?: number;
  tone?: 'ink' | 'lime' | 'cream';
  className?: string;
  markers?: { a?: number | null; b?: number | null };
}) {
  const data = useMemo(() => resample(peaks?.length ? peaks : FALLBACK_PEAKS, bars), [peaks, bars]);
  return (
    <div className={cn('wave', `wave-${tone}`, className)} style={{ height }} aria-hidden="true">
      {markers?.a != null && (
        <span className="wave-marker wave-marker-a" style={{ left: `${clamp(markers.a * 100, 0, 100)}%` }} />
      )}
      {markers?.b != null && (
        <span className="wave-marker wave-marker-b" style={{ left: `${clamp(markers.b * 100, 0, 100)}%` }} />
      )}
      {data.map((v, i) => {
        const played = progress > 0 && (i + 0.45) / bars <= progress;
        return (
          <span
            key={i}
            className={cn('wave-bar', played && 'is-played')}
            style={{ height: `${Math.max(9, Math.round(clamp(v, 0.06, 1) * 100))}%` }}
          />
        );
      })}
    </div>
  );
}

export function Equalizer({ active = true }: { active?: boolean }) {
  return (
    <span className={cn('eq', active && 'is-active')} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
