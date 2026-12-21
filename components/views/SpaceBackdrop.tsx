'use client';

import { useEffect, useId, useRef } from 'react';

type Star = {
  x: number;
  y: number;
  r: number;
  a: number;
  speed: number;
  phase: number;
  depth: number;
  tint: string;
  drift: number;
};

const TINTS = ['255,255,255', '255,255,255', '195,212,255', '255,226,204'];

/**
 * The home screen's sky: slowly drifting stars, a nebula bent by a displacement filter,
 * a dark vignette and heavy film grain. Everything sits behind the covers.
 */
export function SpaceBackdrop() {
  const warp = useId();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0;
    let H = 0;
    let stars: Star[] = [];
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let raf = 0;
    let last = performance.now();
    const t0 = last;

    const build = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      const count = Math.round(Math.min(560, (W * H) / 1800));
      stars = Array.from({ length: count }, () => {
        const depth = Math.pow(Math.random(), 1.8);
        return {
          x: Math.random() * W,
          y: Math.random() * H,
          r: 0.5 + depth * 1.6,
          a: 0.5 + Math.random() * 0.5,
          speed: 0.5 + Math.random() * 2.2,
          phase: Math.random() * Math.PI * 2,
          depth,
          tint: TINTS[Math.floor(Math.random() * TINTS.length)],
          drift: 2 + depth * 9,
        };
      });
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = (now - t0) / 1000;
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      for (const s of stars) {
        if (!reduce) {
          s.x += s.drift * dt;
          if (s.x > W + 4) s.x = -4;
        }
        const tw = reduce ? 1 : 0.62 + 0.38 * Math.sin(t * s.speed + s.phase);
        const alpha = s.a * tw;
        const x = s.x + pointer.x * 16 * s.depth;
        const y = s.y + pointer.y * 12 * s.depth;
        ctx.fillStyle = `rgba(${s.tint},${alpha.toFixed(3)})`;
        if (s.r > 1.1) {
          ctx.beginPath();
          ctx.arc(x, y, s.r, 0, Math.PI * 2);
          ctx.fill();
          if (s.depth > 0.7) {
            const g = ctx.createRadialGradient(x, y, 0, x, y, s.r * 7);
            g.addColorStop(0, `rgba(${s.tint},${(alpha * 0.5).toFixed(3)})`);
            g.addColorStop(1, `rgba(${s.tint},0)`);
            ctx.fillStyle = g;
            ctx.fillRect(x - s.r * 7, y - s.r * 7, s.r * 14, s.r * 14);
          }
        } else {
          ctx.fillRect(x, y, s.r * 1.4, s.r * 1.4);
        }
      }
      if (!reduce) raf = requestAnimationFrame(draw);
    };

    const onMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * -2;
      pointer.ty = (e.clientY / window.innerHeight - 0.5) * -2;
    };
    const onResize = () => {
      build();
      if (reduce) draw(performance.now());
    };

    build();
    raf = requestAnimationFrame(draw);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <div className="space" aria-hidden="true">
      <svg className="space-defs" width="0" height="0" focusable="false">
        <filter id={warp} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.0045 0.0085" numOctaves="3" seed="11" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="130" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <div className="space-nebula">
        <div className="space-nebula-inner" style={{ filter: `url(#${warp})` }} />
      </div>
      <canvas ref={canvasRef} className="space-stars" />
      <div className="space-vignette" />
      <div className="space-grain-mask">
        <div className="space-grain space-grain-light" />
        <div className="space-grain space-grain-dark" />
      </div>
    </div>
  );
}

/** A thin layer of grain over everything, covers included, so the whole screen feels like film. */
export function SpaceGrainOverlay() {
  return (
    <div className="space-grain-mask is-top" aria-hidden="true">
      <div className="space-grain-top" />
    </div>
  );
}
