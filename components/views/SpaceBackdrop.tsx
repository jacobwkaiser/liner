'use client';

import { useEffect, useId, useRef, type CSSProperties } from 'react';
import { DEFAULT_CUSTOMIZATION, NEBULA_TONES, nebulaBackground, type SkySettings } from '@/lib/customize';

type Star = {
  x: number;
  y: number;
  r: number;
  a: number;
  speed: number;
  phase: number;
  depth: number;
  tint: number;
  drift: number;
};

type Streak = {
  x: number;
  y: number;
  dx: number;
  dy: number;
  t: number;
  dur: number;
  len: number;
  tint: string;
};

type SpaceBackdropProps = {
  sky?: SkySettings;
  parallax?: number;
  /** Slow device mode: draw the stars once and leave them still. */
  lite?: boolean;
};

/** Build a few star tints around the chosen colour: pure white, the tint, a pale and a warm version. */
function starTints(hex: string): string[] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return ['255,255,255', '255,255,255', '195,212,255', '255,226,204'];
  const [r, g, b] = [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  const to = (n: number) => Math.round(Math.min(255, Math.max(0, n)));
  return [
    '255,255,255',
    `${to(r * 0.7 + 255 * 0.3)}, ${to(g * 0.7 + 255 * 0.3)}, ${to(b * 0.7 + 255 * 0.3)}`,
    `${to(r * 0.55 + 190 * 0.45)}, ${to(g * 0.55 + 205 * 0.45)}, ${to(b * 0.55 + 255 * 0.45)}`,
    `${to(r * 0.75 + 255 * 0.25)}, ${to(g * 0.75 + 230 * 0.25)}, ${to(b * 0.75 + 200 * 0.25)}`,
  ];
}

/** The brightest stars twinkle live; the rest are baked into a cached picture. */
const TWINKLE_DEPTH = 0.78;

/**
 * The home screen's sky: slowly drifting stars, an occasional shooting star, a nebula bent
 * by a displacement filter, a dark vignette and film grain. Everything sits behind the covers.
 * Colours and density follow the customization settings.
 */
export function SpaceBackdrop({ sky = DEFAULT_CUSTOMIZATION.sky, parallax = 1, lite = false }: SpaceBackdropProps = {}) {
  const warp = useId();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const parallaxRef = useRef(parallax);
  parallaxRef.current = parallax;
  // Read in the draw loop so turning on lite mode just stops the loop without
  // rebuilding the star field (which made the stars jump when zooming out).
  const liteRef = useRef(lite);
  liteRef.current = lite;

  const { starDensity, starBrightness, starTint, twinkle, shooting, meteorStorm = 0, cosmicRift = 0 } = sky;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 1.5x is plenty for tiny star dots and saves a lot of pixels on high-DPI screens.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const PAD = 24; // extra sky above and below, so pointer parallax never shows a gap
    let W = 0;
    let H = 0;
    let stars: Star[] = [];
    let twinklers: Star[] = [];
    let field: HTMLCanvasElement | null = null;
    let streaks: Streak[] = [];
    let spawnIn = 0.8;
    let drift = 0;
    const tints = starTints(starTint);
    const tintCss = tints.map((t) => `rgb(${t})`);
    // Small pre-painted sprites: drawing them is much cheaper than building a gradient per star.
    const sprite = (size: number, paint: (g: CanvasRenderingContext2D, s: number) => void) => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d');
      if (g) paint(g, size);
      return c;
    };
    const dotSprites = tints.map((t) =>
      sprite(24, (g, s) => {
        g.fillStyle = `rgb(${t})`;
        g.beginPath();
        g.arc(s / 2, s / 2, s * 0.46, 0, Math.PI * 2);
        g.fill();
      }),
    );
    const glowSprites = tints.map((t) =>
      sprite(64, (g, s) => {
        const r = s / 2;
        const grad = g.createRadialGradient(r, r, 0, r, r, r);
        grad.addColorStop(0, `rgba(${t},1)`);
        grad.addColorStop(1, `rgba(${t},0)`);
        g.fillStyle = grad;
        g.fillRect(0, 0, s, s);
      }),
    );
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let raf = 0;
    let last = performance.now();
    const t0 = last;

    // One star, drawn with the shared sprites.
    const paintStar = (g: CanvasRenderingContext2D, s: Star, x: number, y: number, alpha: number) => {
      g.globalAlpha = alpha;
      if (s.r > 1.1) {
        g.drawImage(dotSprites[s.tint], x - s.r, y - s.r, s.r * 2, s.r * 2);
        if (s.depth > 0.7) {
          g.globalAlpha = alpha * 0.5;
          g.drawImage(glowSprites[s.tint], x - s.r * 7, y - s.r * 7, s.r * 14, s.r * 14);
        }
      } else {
        g.fillStyle = tintCss[s.tint];
        g.fillRect(x, y, s.r * 1.4, s.r * 1.4);
      }
    };

    const build = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      const count = Math.round(Math.min(900, Math.max(40, ((W * H) / 1800) * starDensity)));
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
          tint: Math.floor(Math.random() * tints.length),
          drift: 2 + depth * 9,
        };
      });
      twinklers = stars.filter((s) => s.depth > TWINKLE_DEPTH);
      // Bake every steady star into one picture. Each frame only has to copy this picture
      // a couple of times, instead of drawing hundreds of separate stars again.
      field = document.createElement('canvas');
      field.width = Math.round(W * dpr);
      field.height = Math.round((H + PAD * 2) * dpr);
      const fg = field.getContext('2d');
      if (fg) {
        fg.setTransform(dpr, 0, 0, dpr, 0, 0);
        for (const s of stars) {
          if (s.depth > TWINKLE_DEPTH) continue;
          const alpha = Math.min(1, Math.max(0, s.a * starBrightness));
          if (alpha < 0.005) continue;
          paintStar(fg, s, s.x, s.y + PAD, alpha);
        }
        fg.globalAlpha = 1;
      }
    };

    const launch = () => {
      // Streaks start in the upper and left sky, then fall to the right and down.
      const fromLeft = Math.random() < 0.45;
      const x = fromLeft ? -W * 0.05 : Math.random() * W * 0.85;
      const y = fromLeft ? Math.random() * H * 0.45 : -H * 0.05;
      const dist = Math.min(W, H) * (0.34 + Math.random() * 0.34);
      const angle = (Math.random() * 0.22 + 0.34) * Math.PI; // ~61°..101° below the horizon? flipped below
      const dx = Math.cos(angle) * dist * 1.15;
      const dy = Math.abs(Math.sin(angle)) * dist * 0.8 + H * 0.12;
      streaks.push({
        x,
        y,
        dx,
        dy,
        t: 0,
        dur: 0.55 + Math.random() * 0.5,
        len: dist * (0.35 + Math.random() * 0.25),
        tint: tints[Math.random() < 0.6 ? 0 : 1],
      });
    };

    const draw = (now: number) => {
      // 30 fps is plenty for slow drift and twinkles, and halves the canvas cost.
      if (!reduce && !liteRef.current && now - last < 28) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = (now - t0) / 1000;
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      const px = pointer.x * 16 * parallaxRef.current;
      const py = pointer.y * 12 * parallaxRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (!reduce) drift += dt * 6;
      if (field) {
        const off = W > 0 ? -(drift % W) : 0;
        ctx.globalAlpha = 1;
        // Three copies cover the screen at any drift and pointer offset.
        ctx.drawImage(field, off - W + px, -PAD + py, W, H + PAD * 2);
        ctx.drawImage(field, off + px, -PAD + py, W, H + PAD * 2);
        ctx.drawImage(field, off + W + px, -PAD + py, W, H + PAD * 2);
      }

      // The brightest stars twinkle and drift on top of the baked field.
      for (const s of twinklers) {
        if (!reduce) {
          s.x += s.drift * dt;
          if (s.x > W + 4) s.x = -4;
        }
        const x = s.x + px * s.depth;
        const y = s.y + py * s.depth;
        const wobble = 0.62 + 0.38 * Math.sin(t * s.speed + s.phase);
        const tw = reduce ? 1 : 1 - (1 - wobble) * Math.min(1.4, twinkle);
        const alpha = Math.min(1, Math.max(0, s.a * tw * starBrightness));
        if (alpha < 0.005) continue;
        paintStar(ctx, s, x, y, alpha);
      }
      ctx.globalAlpha = 1;

      if (!reduce) {
        if (shooting > 0 || meteorStorm > 0) {
          spawnIn -= dt;
          if (spawnIn <= 0) {
            launch();
            spawnIn = (0.35 + Math.random() * 1.9) / (0.35 + shooting * 1.9 + meteorStorm * 2.2);
          }
        }
        if (streaks.length) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.lineCap = 'round';
          streaks = streaks.filter((st) => {
            st.t += dt;
            const p = Math.min(1, st.t / st.dur);
            if (p >= 1) return false;
            const headX = st.x + st.dx * p;
            const headY = st.y + st.dy * p;
            const dl = Math.hypot(st.dx, st.dy) || 1;
            const tailX = headX - (st.dx / dl) * st.len;
            const tailY = headY - (st.dy / dl) * st.len;
            const fade = Math.sin(Math.PI * p);
            const grad = ctx.createLinearGradient(tailX, tailY, headX, headY);
            grad.addColorStop(0, `rgba(${st.tint},0)`);
            grad.addColorStop(0.75, `rgba(${st.tint},${(0.35 * fade).toFixed(3)})`);
            grad.addColorStop(1, `rgba(${st.tint},${(0.95 * fade).toFixed(3)})`);
            ctx.strokeStyle = grad;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(headX, headY);
            ctx.stroke();
            const halo = ctx.createRadialGradient(headX, headY, 0, headX, headY, 9);
            halo.addColorStop(0, `rgba(${st.tint},${(0.8 * fade).toFixed(3)})`);
            halo.addColorStop(1, `rgba(${st.tint},0)`);
            ctx.fillStyle = halo;
            ctx.fillRect(headX - 9, headY - 9, 18, 18);
            return true;
          });
          ctx.restore();
        }
      }
      if (!reduce && !liteRef.current) raf = requestAnimationFrame(draw);
    };

    const onMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * -2;
      pointer.ty = (e.clientY / window.innerHeight - 0.5) * -2;
    };
    const onResize = () => {
      build();
      if (reduce || liteRef.current) draw(performance.now());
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
  }, [starDensity, starBrightness, starTint, twinkle, shooting, meteorStorm]);

  const spaceVars = { '--space-bg': sky.background } as CSSProperties;
  // Colours for the aurora ribbons and the Milky Way band follow the chosen nebula tone.
  const tone = NEBULA_TONES.find((t) => t.id === sky.nebulaTone) ?? NEBULA_TONES[0];
  const rgb = (c?: [number, number, number]) => (c ?? [255, 255, 255]).join(', ');
  const auroraStyle = {
    opacity: Math.min(1, Math.max(0, sky.aurora ?? 0)) * 0.95,
    '--ar1': '90, 255, 180',
    '--ar2': rgb(tone.colors[0]),
    '--ar3': rgb(tone.colors[1]),
  } as CSSProperties;
  const bandStyle = {
    opacity: Math.min(1, Math.max(0, sky.milkyWay ?? 0)),
    '--band1': rgb(tone.colors[2]),
    '--band2': rgb(tone.colors[0]),
    '--band-star': starTints(sky.starTint)[1],
  } as CSSProperties;

  return (
    <div className="space" aria-hidden="true" style={spaceVars}>
      <svg className="space-defs" width="0" height="0" focusable="false">
        <filter id={warp} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.0045 0.0085" numOctaves="3" seed="11" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="130" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <div className="space-nebula" style={{ animationDuration: `${(140 / Math.max(0.2, sky.nebulaSpeed)).toFixed(2)}s` }}>
        <div className="space-nebula-inner" style={{ filter: `url(#${warp})`, backgroundImage: nebulaBackground(sky) }} />
      </div>
      {cosmicRift > 0 && (
        <div className="space-rift" style={{ opacity: Math.min(1, Math.max(0, cosmicRift)) } as CSSProperties} aria-hidden="true" />
      )}
      {(sky.milkyWay ?? 0) > 0 && <div className="space-band" style={bandStyle} />}
      {(sky.aurora ?? 0) > 0 && (
        <div className="space-aurora" style={auroraStyle} aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      )}
      {(sky.pillars ?? 0) > 0 && (
        <div
          className="space-pillars"
          style={{ opacity: Math.min(1, Math.max(0, sky.pillars)), '--pl1': rgb(tone.colors[0]), '--pl2': rgb(tone.colors[1]) } as CSSProperties}
          aria-hidden="true"
        >
          {Array.from({ length: 6 }, (_, i) => (
            <i key={i} style={{ '--pi': i } as CSSProperties} />
          ))}
        </div>
      )}
      <canvas ref={canvasRef} className="space-stars" />
      {(sky.starRain ?? 0) > 0 && (
        <div className="space-starrain" style={{ opacity: Math.min(1, Math.max(0, sky.starRain)) } as CSSProperties} aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => (
            <i key={i} style={{ '--ri': i } as CSSProperties} />
          ))}
        </div>
      )}
      {meteorStorm > 0 && (
        <div className="space-meteors" style={{ opacity: Math.min(1, Math.max(0, meteorStorm)) } as CSSProperties} aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} style={{ '--mi': i } as CSSProperties} />
          ))}
        </div>
      )}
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
