'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type IntroViewProps = {
  onDone: () => void;
};

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  delay: number;
  phase: number;
};

const MAX_PARTICLES = 14000;
const LEAVE_MS = 2300;

/**
 * The first screen: a big wordmark over the ambient background. It leans toward the
 * pointer while you hover; one click turns the letters into particles that drift away
 * while the background fades into the home screen underneath.
 */
export function IntroView({ onDone }: IntroViewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const target = useRef({ x: 0, y: 0 });
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);
  const leavingRef = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  // Hover motion: ease toward the pointer so it feels weighted, not glued.
  useEffect(() => {
    const root = rootRef.current;
    const word = wordRef.current;
    if (!root || !word) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cur = { x: 0, y: 0 };
    let raf = 0;
    const tick = () => {
      cur.x += (target.current.x - cur.x) * 0.075;
      cur.y += (target.current.y - cur.y) * 0.075;
      if (!reduce) {
        word.style.transform = `translate3d(${cur.x * 22}px, ${cur.y * 14}px, 0) rotateY(${cur.x * 7}deg) rotateX(${-cur.y * 5}deg)`;
      }
      root.style.setProperty('--px', cur.x.toFixed(4));
      root.style.setProperty('--py', cur.y.toFixed(4));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleMove = useCallback((e: React.PointerEvent) => {
    if (leavingRef.current) return;
    target.current = {
      x: (e.clientX / window.innerWidth - 0.5) * 2,
      y: (e.clientY / window.innerHeight - 0.5) * 2,
    };
  }, []);

  const handleLeave = useCallback(() => {
    target.current = { x: 0, y: 0 };
  }, []);

  const dissolve = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const word = wordRef.current;
    const canvas = canvasRef.current;
    if (reduce || !word || !canvas) {
      window.setTimeout(() => doneRef.current(), 600);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      window.setTimeout(() => doneRef.current(), 600);
      return;
    }

    // Draw the word exactly where it is now, then read its pixels.
    const rect = word.getBoundingClientRect();
    const cs = getComputedStyle(word);
    const fontSize = parseFloat(cs.fontSize);
    const color = cs.color;
    ctx.scale(dpr, dpr);
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    ctx.letterSpacing = cs.letterSpacing;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    ctx.fillText(word.textContent ?? '', cx, cy);

    const x0 = Math.max(0, Math.floor((rect.left - 20) * dpr));
    const y0 = Math.max(0, Math.floor((rect.top - 20) * dpr));
    const w0 = Math.min(canvas.width - x0, Math.ceil((rect.width + 40) * dpr));
    const h0 = Math.min(canvas.height - y0, Math.ceil((rect.height + 40) * dpr));
    const img = ctx.getImageData(x0, y0, w0, h0);

    const step = Math.max(2, Math.round(3 * dpr));
    const spots: Array<[number, number]> = [];
    for (let py = 0; py < h0; py += step) {
      for (let px = 0; px < w0; px += step) {
        if (img.data[(py * w0 + px) * 4 + 3] > 140) spots.push([(x0 + px) / dpr, (y0 + py) / dpr]);
      }
    }
    const keep = Math.min(1, MAX_PARTICLES / Math.max(1, spots.length));
    const minX = Math.min(...spots.map((s) => s[0]));
    const spanX = Math.max(1, Math.max(...spots.map((s) => s[0])) - minX);
    const unit = fontSize / 240;
    const particles: Particle[] = [];
    for (const [x, y] of spots) {
      if (Math.random() > keep) continue;
      const wind = 50 + Math.random() * 150;
      particles.push({
        x,
        y,
        vx: (wind + (Math.random() - 0.4) * 90) * unit,
        vy: (-30 - Math.random() * 190) * unit,
        size: (1.1 + Math.random() * 1.9) * (step / dpr / 3 + 0.35),
        life: 0.9 + Math.random() * 0.9,
        // a wave sweeps across the word from left to right
        delay: ((x - minX) / spanX) * 0.5 + Math.random() * 0.14,
        phase: Math.random() * Math.PI * 2,
      });
    }

    setGone(true);
    const start = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const t = (now - start) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = color;
      for (const p of particles) {
        const u = t - p.delay;
        if (u < 0) {
          ctx.globalAlpha = 1;
          ctx.fillRect(p.x, p.y, p.size, p.size);
          continue;
        }
        const k = u / p.life;
        if (k >= 1) continue;
        // ease the push so letters first loosen, then lift off
        const push = u * (0.4 + 0.6 * Math.min(1, u * 1.6));
        const x = p.x + p.vx * push + Math.sin(u * 3.2 + p.phase) * 9 * u * unit;
        const y = p.y + p.vy * push + Math.cos(u * 2.6 + p.phase) * 6 * u * unit;
        ctx.globalAlpha = Math.pow(1 - k, 1.4);
        const s = p.size * (1 - k * 0.45);
        ctx.fillRect(x, y, s, s);
      }
      ctx.globalAlpha = 1;
      if (t * 1000 < LEAVE_MS) {
        raf = requestAnimationFrame(frame);
      } else {
        doneRef.current();
      }
    };
    raf = requestAnimationFrame(frame);
    cleanupRef.current = () => cancelAnimationFrame(raf);
  }, []);

  const cleanupRef = useRef<() => void>(() => {});
  useEffect(() => () => cleanupRef.current(), []);

  return (
    <div
      ref={rootRef}
      className={`intro${leaving ? ' is-leaving' : ''}`}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
    >
      <div className="intro-bg" aria-hidden="true">
        <div className="intro-glow" />
        <div className="stage-grain" />
      </div>
      <button type="button" className="intro-button" onClick={dissolve} aria-label="Enter liner" disabled={leaving}>
        <span ref={wordRef} className={`intro-word${gone ? ' is-gone' : ''}`}>
          liner
        </span>
      </button>
      <canvas ref={canvasRef} className="intro-canvas" aria-hidden="true" />
    </div>
  );
}
