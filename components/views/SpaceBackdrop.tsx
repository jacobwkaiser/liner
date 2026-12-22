'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { DEFAULT_CUSTOMIZATION, NEBULA_TONES, readCustomization, type SkySettings } from '@/lib/customize';

/** Every sky pixel is this many CSS pixels wide, so the space looks like an old picture. */
const PIXEL = 2;
/** The sky redraws in steps, like an animated GIF. */
const FRAME_MS = 60;
/** The nebula reaches this far past the screen, so panning never shows its edge. */
const BLEED = 0.2;

/** Where the five nebula clouds sit, as fractions of the picture: centre, then radius. */
const CLOUDS = [
  { x: 0.26, y: 0.32, rx: 0.4, ry: 0.42, a: 0.62 },
  { x: 0.74, y: 0.62, rx: 0.38, ry: 0.4, a: 0.6 },
  { x: 0.54, y: 0.86, rx: 0.3, ry: 0.26, a: 0.42 },
  { x: 0.84, y: 0.22, rx: 0.26, ry: 0.26, a: 0.36 },
  { x: 0.12, y: 0.76, rx: 0.28, ry: 0.28, a: 0.42 },
];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);

type Star = { x: number; y: number; layer: number; kind: number; tint: number; bright: number; speed: number; phase: number };
type Streak = { x: number; y: number; dx: number; dy: number; t: number; dur: number; len: number; tint: number };

/** Smooth noise that repeats every `period` cells sideways, so the nebula can scroll forever. */
function noiseField(period: number) {
  let seed = 90210;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const rows = 64;
  const cells = Float32Array.from({ length: period * rows }, random);
  return (x: number, y: number) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const at = (cx: number, cy: number) => cells[(((cy % rows) + rows) % rows) * period + (((cx % period) + period) % period)];
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * u;
    const low = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * u;
    return top + (low - top) * v;
  };
}

/** Paints the nebula in a few flat shades, with a dot pattern blending between them. */
function paintNebula(canvas: HTMLCanvasElement, sky: SkySettings) {
  const g = canvas.getContext('2d');
  if (!g) return;
  const { width: w, height: h } = canvas;
  const tone = NEBULA_TONES.find((t) => t.id === sky.nebulaTone) ?? NEBULA_TONES[0];
  const keep = Math.min(1.5, Math.max(0, sky.nebulaOpacity));
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(sky.background);
  const base = hex ? hex.slice(1).map((n) => parseInt(n, 16)) : [5, 5, 12];

  // Work out the clouds on a coarse grid, then stretch it. The dots go on at full size.
  const CELL = 6;
  const gw = Math.ceil(w / CELL);
  const gh = Math.ceil(h / CELL) + 1;
  const grid = new Float32Array(gw * gh * 3);
  const layers = [6, 12, 24, 48].map((period) => ({ period, at: noiseField(period) }));
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const fx = x / gw;
      const fy = y / gh;
      const fbm = (shift: number) => {
        let sum = 0;
        let weight = 0.5;
        for (const { period, at } of layers) {
          sum += at(fx * period, fy * period * (h / w) + shift) * weight;
          weight /= 2;
        }
        return sum;
      };
      const wisps = Math.max(0, (fbm(0) - 0.3) * 2.3);
      const dust = Math.max(0, (fbm(31) - 0.5) * 2.4);
      for (let i = 0; i < CLOUDS.length; i++) {
        const c = CLOUDS[i];
        let dx = Math.abs(fx - c.x);
        if (dx > 0.5) dx = 1 - dx;
        const d = Math.hypot(dx / c.rx, (fy - c.y) / c.ry);
        if (d >= 1.25) continue;
        const fall = 1 - d / 1.25;
        const a = Math.max(0, fall * fall * (3 - 2 * fall) * wisps - dust * 0.4) * c.a * keep * 1.45;
        const at = (y * gw + x) * 3;
        for (let k = 0; k < 3; k++) grid[at + k] += tone.colors[i][k] * a;
      }
    }
  }

  const image = g.createImageData(w, h);
  const out = image.data;
  const STEP = 34;
  for (let y = 0; y < h; y++) {
    const gy = y / CELL;
    const y0 = Math.floor(gy);
    const v = gy - y0;
    const y1 = Math.min(gh - 1, y0 + 1);
    for (let x = 0; x < w; x++) {
      const gx = (x / w) * gw;
      const x0 = Math.floor(gx);
      const u = gx - x0;
      const x1 = (x0 + 1) % gw;
      const dot = BAYER[(y & 3) * 4 + (x & 3)];
      const o = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) {
        const top = grid[(y0 * gw + x0) * 3 + k] * (1 - u) + grid[(y0 * gw + x1) * 3 + k] * u;
        const low = grid[(y1 * gw + x0) * 3 + k] * (1 - u) + grid[(y1 * gw + x1) * 3 + k] * u;
        out[o + k] = base[k] + Math.floor((top * (1 - v) + low * v) / STEP + dot) * STEP;
      }
      out[o + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
}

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

/**
 * The home screen's sky, drawn like the backgrounds of old web pages: big square pixels, a
 * nebula in a handful of flat shades, blinking stars, an occasional shooting star, a dark
 * vignette and scan lines. Everything sits behind the covers.
 * Colours and density follow the customization settings.
 */
export function SpaceBackdrop({ sky = DEFAULT_CUSTOMIZATION.sky, parallax = 1, lite = false }: SpaceBackdropProps = {}) {
  const nebulaRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Read in the draw loop, so changing these never rebuilds the stars and makes them jump.
  const live = useRef({ parallax, lite, twinkle: sky.twinkle, brightness: sky.starBrightness, shooting: 0 });
  live.current = {
    parallax, lite, twinkle: sky.twinkle, brightness: sky.starBrightness, shooting: sky.shooting,
  };
  const { starDensity, starTint, nebulaTone, nebulaOpacity, nebulaSpeed, background } = sky;

  // ---------- Nebula ----------
  useEffect(() => {
    const canvas = nebulaRef.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const picture = document.createElement('canvas');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let shift = 0;
    const show = () => {
      g.drawImage(picture, -shift, 0);
      if (shift) g.drawImage(picture, picture.width - shift, 0);
    };
    const build = () => {
      const w = Math.ceil((window.innerWidth * (1 + BLEED * 2)) / PIXEL);
      const h = Math.ceil((window.innerHeight * (1 + BLEED * 2)) / PIXEL);
      if (canvas.width === w && canvas.height === h && picture.width === w) return;
      canvas.width = picture.width = w;
      canvas.height = picture.height = h;
      canvas.style.width = `${w * PIXEL}px`;
      canvas.style.height = `${h * PIXEL}px`;
      shift %= w;
      paintNebula(picture, sky);
      show();
    };
    build();
    let resizing = 0;
    const onResize = () => {
      window.clearTimeout(resizing);
      resizing = window.setTimeout(build, 120);
    };
    window.addEventListener('resize', onResize);
    // It slides past one pixel at a time.
    const slide = still ? 0 : window.setInterval(() => {
      if (document.hidden || live.current.lite) return;
      shift = (shift + 1) % picture.width;
      show();
    }, 900 / Math.max(0.2, nebulaSpeed));
    return () => {
      window.removeEventListener('resize', onResize);
      window.clearTimeout(resizing);
      window.clearInterval(slide);
    };
    // Only these parts of the sky change the nebula.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nebulaTone, nebulaOpacity, nebulaSpeed, background]);

  // ---------- Stars ----------
  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tints = starTints(starTint).map((t) => `rgb(${t})`);
    let w = 0;
    let h = 0;
    let stars: Star[] = [];
    let streaks: Streak[] = [];
    let spawnIn = 0.8;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let raf = 0;
    let last = 0;
    let drawn = false;
    const t0 = performance.now();

    const build = () => {
      w = Math.ceil(window.innerWidth / PIXEL);
      h = Math.ceil(window.innerHeight / PIXEL);
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${w * PIXEL}px`;
      canvas.style.height = `${h * PIXEL}px`;
      const count = Math.round(Math.min(900, Math.max(40, ((w * h * PIXEL * PIXEL) / 2300) * starDensity)));
      stars = Array.from({ length: count }, () => {
        const size = Math.random();
        // 0 single pixel, 1 two-pixel block, 2 small plus, 3 big four-pointed sparkle
        const kind = size > 0.985 ? 3 : size > 0.94 ? 2 : size > 0.84 ? 1 : 0;
        return {
          x: Math.random() * w,
          y: Math.random() * h,
          layer: kind > 1 ? 2 : kind === 1 || Math.random() > 0.65 ? 1 : 0,
          kind,
          tint: Math.floor(Math.random() * tints.length),
          bright: kind ? 1 : [0.35, 0.6, 0.9][Math.floor(Math.random() * 3)],
          speed: 1.2 + Math.random() * 2.6,
          phase: Math.floor(Math.random() * 12),
        };
      });
      drawn = false;
    };

    const launch = () => {
      const fromLeft = Math.random() < 0.45;
      const dist = Math.min(w, h) * (0.4 + Math.random() * 0.4);
      const angle = 0.35 + Math.random() * 0.45;
      streaks.push({
        x: fromLeft ? -4 : Math.random() * w * 0.85,
        y: fromLeft ? Math.random() * h * 0.45 : -4,
        dx: Math.cos(angle) * dist * 1.3,
        dy: Math.sin(angle) * dist,
        t: 0,
        dur: 0.6 + Math.random() * 0.5,
        len: 14 + Math.random() * 22,
        tint: Math.random() < 0.6 ? 0 : 1,
      });
    };

    const draw = (now: number) => {
      if (!still) raf = requestAnimationFrame(draw);
      const { parallax: sway, lite: paused, twinkle, brightness, shooting } = live.current;
      if (drawn && (paused || now - last < FRAME_MS)) return;
      const dt = last ? Math.min(0.12, (now - last) / 1000) : 0;
      last = now;
      drawn = true;
      const t = (now - t0) / 1000;
      pointer.x += (pointer.tx - pointer.x) * 0.12;
      pointer.y += (pointer.ty - pointer.y) * 0.12;
      g.clearRect(0, 0, w, h);

      for (const s of stars) {
        const near = 0.35 + s.layer * 0.45;
        // Whole pixels only, so nothing ever blurs.
        const x = Math.floor((((s.x + t * near * 2.2 + pointer.x * 8 * sway * near) % w) + w) % w);
        const y = Math.floor((((s.y + pointer.y * 6 * sway * near) % h) + h) % h);
        const frame = still ? 0 : (Math.floor(t * s.speed) + s.phase) % 12;
        const dip = s.kind ? [0, 0, 0, 0, 0, 0.35, 0.65, 0.35, 0, 0, 0, 0][frame] : frame === 6 ? 0.5 : 0;
        const alpha = Math.min(1, s.bright * brightness * (1 - Math.min(1, dip * twinkle)));
        if (alpha < 0.02) continue;
        g.fillStyle = tints[s.tint];
        g.globalAlpha = alpha;
        if (s.kind === 0) g.fillRect(x, y, 1, 1);
        else if (s.kind === 1) g.fillRect(x, y, 2, 2);
        else {
          const arm = s.kind === 2 ? 1 : dip > 0.5 ? 2 : 4;
          g.fillRect(x, y, 1, 1);
          for (let i = 1; i <= arm; i++) {
            g.globalAlpha = alpha * (1 - (i - 0.4) / (arm + 0.6));
            g.fillRect(x + i, y, 1, 1);
            g.fillRect(x - i, y, 1, 1);
            g.fillRect(x, y + i, 1, 1);
            g.fillRect(x, y - i, 1, 1);
          }
          if (s.kind === 3) {
            g.globalAlpha = alpha * 0.4;
            g.fillRect(x - 1, y - 1, 3, 3);
          }
        }
      }

      if (!still && shooting > 0) {
        spawnIn -= dt;
        if (spawnIn <= 0) {
          launch();
          spawnIn = (0.35 + Math.random() * 1.9) / (0.35 + shooting * 1.9);
        }
        streaks = streaks.filter((st) => (st.t += dt) < st.dur);
        for (const st of streaks) {
          const p = st.t / st.dur;
          const far = Math.hypot(st.dx, st.dy);
          g.fillStyle = tints[st.tint];
          for (let i = 0; i < st.len; i++) {
            const x = Math.floor(st.x + st.dx * p - (st.dx / far) * i);
            const y = Math.floor(st.y + st.dy * p - (st.dy / far) * i);
            // The tail fades in four flat steps, then breaks into dots.
            if (i > st.len * 0.6 && i % 2) continue;
            g.globalAlpha = Math.ceil((1 - i / st.len) * 4) / 4;
            g.fillRect(x, y, i < 2 ? 2 : 1, i < 2 ? 2 : 1);
          }
        }
      }
      g.globalAlpha = 1;
    };

    const onMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * -2;
      pointer.ty = (e.clientY / window.innerHeight - 0.5) * -2;
    };
    const onResize = () => {
      build();
      if (still) draw(performance.now());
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
  }, [starDensity, starTint]);

  const spaceVars = { '--space-bg': sky.background } as CSSProperties;
  return (
    <div className="space" aria-hidden="true" style={spaceVars}>
      <div className="space-nebula"><canvas ref={nebulaRef} className="space-nebula-inner" /></div>
      <canvas ref={canvasRef} className="space-stars" />
      <div className="space-vignette" />
      <div className="space-grain-mask">
        <div className="space-grain" />
      </div>
    </div>
  );
}

/** Faint scan lines over everything, covers included, like an old monitor. */
export function SpaceGrainOverlay() {
  return (
    <div className="space-grain-mask is-top" aria-hidden="true">
      <div className="space-grain-top" />
    </div>
  );
}

/** The same space behind the ordinary pages: library, albums, shared songs and Discover. */
export function PageSky() {
  const [look, setLook] = useState(DEFAULT_CUSTOMIZATION);
  useEffect(() => setLook(readCustomization()), []);
  return <div className="page-sky"><SpaceBackdrop sky={look.sky} parallax={look.motion.parallax} /></div>;
}
