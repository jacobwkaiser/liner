/**
 * A real 3D star globe: the surface is painted into a flat "map" and wrapped around a
 * sphere drawn with WebGL. Turning the camera turns the sphere, so features foreshorten
 * at the limb, pass around the back and come round again, and looking up or down shows
 * the poles, like spinning a globe.
 */
import {
  CLOUD_BANDS,
  CLOUD_PUFFS,
  CLOUD_WISPS,
  CONTINENT_PATHS,
  CRATERS,
  LAKES,
  LAND_PEAKS,
  RIVERS,
  STORMS,
  landWorld,
  type LandTerrain,
  type LandWorld,
  type SunSettings,
} from './customize';

export type SunGlobe = {
  /** `cssSize` is the on-screen width in CSS pixels. Passing it avoids a layout read every frame. */
  update(yaw: number, pitch: number, spin: number, cssSize?: number, allowResize?: boolean): void;
  dispose(): void;
};

// Drawing buffer sizes for the star sphere. The canvas only resizes when the star crosses
// one of these steps while zooming, never on every frame.
const SIZE_STEPS = [32, 48, 64, 96, 128, 192, 256, 384, 512, 640];
const TEX_W = 1024;
const TEX_H = 512;
const DISC = 512;
const PITCH0 = 0.6;
const AXIS_LEAN = -0.34;

type RGB = [number, number, number];

function hexRgb(hex: string, fallback = '#808080'): RGB {
  let v = typeof hex === 'string' ? hex.trim() : '';
  if (/^#[0-9a-f]{3}$/i.test(v)) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  if (!/^#[0-9a-f]{6}$/i.test(v)) v = fallback;
  return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  const k = Math.min(1, Math.max(0, t));
  return [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)];
}

function rgba(c: RGB, a = 1): string {
  return `rgba(${c[0]},${c[1]},${c[2]},${Math.min(1, Math.max(0, a)).toFixed(3)})`;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function makeRng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 1000003) / 1000003;
  };
}

const BIOME_COLORS: Record<string, string> = {
  forest: '#2f7a45',
  jungle: '#1c6f5e',
  savanna: '#b39a4a',
  desert: '#dfb26a',
  highland: '#8a7d6e',
  tundra: '#a9c3d2',
  ice: '#e6f2fa',
  crystal: '#8f7be8',
  meadow: '#7fc45a',
};

/* ---------- star plasma surface, painted straight onto the globe map ---------- */

function paintPlasma(ctx: CanvasRenderingContext2D, sun: SunSettings, rnd: () => number) {
  const W = TEX_W;
  const H = TEX_H;
  const core = hexRgb(sun.core, '#fff6d8');
  const mid = hexRgb(sun.mid, '#ffb347');
  const edge = hexRgb(sun.edge, '#d8431a');
  const dark = mix(edge, [0, 0, 0], 0.62);
  const deep = mix(edge, [0, 0, 0], 0.86);
  const base = mix(mid, edge, 0.32);
  const bright = mix(core, mid, 0.25);
  const hot = mix(core, [255, 255, 255], 0.35);

  ctx.fillStyle = rgba(base);
  ctx.fillRect(0, 0, W, H);

  // One gradient serves all wrapped copies (gradient coordinates follow the canvas
  // transform at paint time). Tiny blobs are plain dots: a fill is much cheaper than a
  // radial gradient and looks the same at this size.
  const blob = (x: number, y: number, rx: number, ry: number, c0: RGB, a0: number, a1 = 0, inner = 0) => {
    if (rx <= 8) {
      // A smaller, softer dot matches the weight of the old gradient blob.
      ctx.fillStyle = rgba(c0, a0 * 0.42);
      for (const dx of [-W, 0, W]) {
        const px = x + dx;
        if (px + rx < 0 || px - rx > W) continue;
        ctx.beginPath();
        ctx.ellipse(px, y, rx * 0.8, ry * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    const g = ctx.createRadialGradient(0, 0, rx * inner, 0, 0, rx);
    g.addColorStop(0, rgba(c0, a0));
    g.addColorStop(1, rgba(c0, a1));
    ctx.fillStyle = g;
    for (const dx of [-W, 0, W]) {
      if (x + dx + rx < 0 || x + dx - rx > W) continue;
      ctx.save();
      ctx.translate(x + dx, y);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  // broad bright and dark plasma seas
  for (let i = 0; i < 46; i++) {
    const y = rnd() * H;
    const lat = (0.5 - y / H) * Math.PI;
    const stretch = 1 / Math.max(0.4, Math.cos(lat));
    const rx = (45 + rnd() * 115) * stretch;
    const ry = 34 + rnd() * 74;
    const lit = rnd() < 0.55;
    blob(rnd() * W, y, rx, ry, lit ? bright : mix(mid, edge, 0.9), 0.08 + rnd() * 0.16);
  }

  // churning granulation cells
  for (let i = 0; i < 1000; i++) {
    const y = rnd() * H;
    const lat = (0.5 - y / H) * Math.PI;
    const stretch = 1 / Math.max(0.35, Math.cos(lat));
    const rx = (2 + rnd() * 7) * stretch;
    const ry = rx * (0.5 + rnd() * 0.5) / stretch;
    const lit = rnd() < 0.52;
    blob(rnd() * W, y, rx, Math.max(1.5, ry), lit ? mix(bright, core, rnd() * 0.4) : dark, 0.07 + rnd() * 0.17);
  }

  // fine bright flecks and dark pores
  for (let i = 0; i < 1000; i++) {
    const y = rnd() * H;
    const lat = (0.5 - y / H) * Math.PI;
    const stretch = 1 / Math.max(0.4, Math.cos(lat));
    const rx = (0.7 + rnd() * 1.7) * stretch;
    const lit = rnd() < 0.6;
    blob(rnd() * W, y, rx, rx / stretch, lit ? hot : deep, 0.12 + rnd() * 0.28);
  }

  // soft bright plasma rivers twisting over the surface. The softness comes from three
  // stacked strokes (wide and faint, then narrow and brighter) instead of a canvas blur
  // filter, which is very slow to paint.
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const x0 = rnd() * W;
    const y0 = H * (0.12 + rnd() * 0.76);
    const len = 60 + rnd() * 160;
    const rise = (rnd() - 0.5) * 90;
    const bend = rise + (rnd() - 0.5) * 70;
    const col = mix(core, [255, 255, 255], 0.3);
    const a = 0.08 + rnd() * 0.13;
    const lw = 2 + rnd() * 6;
    for (const pass of [
      [3.2, 0.2],
      [1.7, 0.3],
      [1, 0.45],
    ]) {
      ctx.strokeStyle = rgba(col, a * pass[1]);
      ctx.lineWidth = lw * pass[0];
      for (const dx of [-W, 0, W]) {
        const px = x0 + dx;
        if (px + len / 2 + lw * 2 < 0 || px - len / 2 - lw * 2 > W) continue;
        ctx.beginPath();
        ctx.moveTo(px - len / 2, y0);
        ctx.quadraticCurveTo(px, y0 + bend, px + len / 2, y0 + rise);
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // bright active regions: soft glowing plage with hot flecks and short bright filaments.
  // They are always bright, so no star shows round dark marks unless the Craters slider is up.
  const regions = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < regions; i++) {
    // the first two sit near the starting face, so the very first view shows surface detail
    const y = i === 0 ? H * 0.42 : i === 1 ? H * 0.6 : H * (0.18 + rnd() * 0.64);
    const lat = (0.5 - y / H) * Math.PI;
    const stretch = 1 / Math.max(0.45, Math.cos(lat));
    const r = i === 0 ? 24 : i === 1 ? 16 : 10 + rnd() * 12;
    const x = i === 0 ? W * 0.38 : i === 1 ? W * 0.6 : rnd() * W;
    for (const dx of [-W, 0, W]) {
      const px = x + dx;
      if (px + r * stretch * 2 < 0 || px - r * stretch * 2 > W) continue;
      ctx.save();
      ctx.translate(px, y);
      ctx.scale(stretch, 1);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.5);
      glow.addColorStop(0, rgba(hot, 0.24));
      glow.addColorStop(0.55, rgba(bright, 0.11));
      glow.addColorStop(1, rgba(bright, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2);
      ctx.fill();
      // hot flecks scattered through the region
      for (let f = 0; f < 24; f++) {
        const ang = rnd() * Math.PI * 2;
        const rad = r * (0.12 + rnd() * 0.9);
        ctx.fillStyle = rgba(mix(hot, bright, rnd() * 0.5), 0.16 + rnd() * 0.3);
        ctx.beginPath();
        ctx.ellipse(
          Math.cos(ang) * rad,
          Math.sin(ang) * rad * 0.72,
          0.9 + rnd() * 2.2,
          0.7 + rnd() * 1.5,
          ang,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      // a few bright filaments curling away from the region
      ctx.lineCap = 'round';
      for (let k = 0; k < 4; k++) {
        const a0 = rnd() * Math.PI * 2;
        const len = r * (0.7 + rnd() * 1.1);
        ctx.strokeStyle = rgba(hot, 0.1 + rnd() * 0.14);
        ctx.lineWidth = 1 + rnd() * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a0) * r * 0.25, Math.sin(a0) * r * 0.18);
        ctx.quadraticCurveTo(
          Math.cos(a0 + 0.5) * len * 0.55,
          Math.sin(a0 + 0.5) * len * 0.4,
          Math.cos(a0 + 0.25) * len,
          Math.sin(a0 + 0.25) * len * 0.7,
        );
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

/* ---------- optional surface layers, painted on the flat star disc ---------- */

function fillPath(ctx: CanvasRenderingContext2D, d: string, fill: string) {
  ctx.fillStyle = fill;
  ctx.fill(new Path2D(d));
}

function strokePath(ctx: CanvasRenderingContext2D, d: string, stroke: string, width: number) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke(new Path2D(d));
}

const TER_COLORS: Record<string, [string, string, string, string]> = {
  pine: ['#1d4b2c', '#2f6a3a', '#1d4b2c', '#2f6a3a'],
  tree: ['#0e5646', '#3f9160', '#0e5646', '#3f9160'],
  rock: ['#635a50', '#a89d8c', '#635a50', '#a89d8c'],
  snow: ['#ffffff', '#d6ecfa', '#ffffff', '#d6ecfa'],
  bloom: ['#ffe680', '#ff9fbe', '#ffffff', '#ffe680'],
  spark: ['#ffffff', '#ffe9ff', '#ffffff', '#ffe9ff'],
  shard: ['#a58bff', '#6b55c9', '#a58bff', '#6b55c9'],
  grass: ['#8a6a2a', '#a5823a', '#6b6a52', '#2d6b40'],
  cliff: ['#342e28', '#fffdf2', '#342e28', '#fffdf2'],
  dune: ['#f0d9a0', '#8a5e2c', '#f0d9a0', '#8a5e2c'],
};

function toneColor(kind: string, tone: string | undefined): string {
  const list = TER_COLORS[kind];
  if (!list) return '#ffffff';
  const idx = tone === 'b' ? 1 : tone === 'c' ? 2 : tone === 'd' ? 3 : 0;
  return list[idx];
}

function drawTerrain(ctx: CanvasRenderingContext2D, world: LandWorld) {
  for (const t of world.terrain as LandTerrain[]) {
    if (t.kind === 'dune') {
      strokePath(ctx, t.d, toneColor('dune', t.tone), 0.55);
      continue;
    }
    if (t.kind === 'crack') {
      strokePath(ctx, t.d, '#4c7f9e', 0.34);
      continue;
    }
    if (t.kind === 'pine') {
      const s = t.s ?? 1;
      ctx.fillStyle = toneColor('pine', t.tone);
      ctx.beginPath();
      ctx.moveTo(t.x, t.y - s);
      ctx.lineTo(t.x - s * 0.55, t.y + s * 0.15);
      ctx.lineTo(t.x + s * 0.55, t.y + s * 0.15);
      ctx.closePath();
      ctx.fill();
      continue;
    }
    if (t.kind === 'shard') {
      const s = t.s ?? 1;
      ctx.fillStyle = toneColor('shard', t.tone);
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 0.18;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y - 1.7 * s);
      ctx.lineTo(t.x - 0.55 * s, t.y + 0.25 * s);
      ctx.lineTo(t.x - 0.3 * s, t.y + 0.35 * s);
      ctx.lineTo(t.x + 0.45 * s, t.y + 0.3 * s);
      ctx.lineTo(t.x + 0.62 * s, t.y + 0.05 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      continue;
    }
    if (t.kind === 'grass' || t.kind === 'cliff' || t.kind === 'drift') {
      if (t.d) {
        const width = t.kind === 'grass' ? 0.34 : 0.5;
        const color = t.kind === 'drift' ? '#ffffff' : toneColor(t.kind, t.tone);
        strokePath(ctx, t.d, color, width);
      }
      continue;
    }
    const color = toneColor(t.kind, t.tone);
    ctx.fillStyle = color;
    if (t.kind === 'tree' || t.kind === 'bloom' || t.kind === 'spark') {
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r ?? 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const rx = t.r ?? 0.5;
      ctx.beginPath();
      ctx.ellipse(t.x, t.y, rx, rx * (t.kind === 'rock' ? 0.62 : 0.5), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function paintDiscLayers(ctx: CanvasRenderingContext2D, sun: SunSettings) {
  const k = DISC / 120;
  const hasLayers = sun.craters > 0 || sun.water > 0 || sun.land > 0 || sun.clouds > 0 || sun.storm > 0;
  if (!hasLayers) return false;

  const waterC = hexRgb(sun.waterColor, '#49b8ff');
  const landC = hexRgb(sun.landColor, '#4f9d69');

  ctx.save();
  // clip everything to the star's disc, then work in the 120 x 120 art units
  ctx.beginPath();
  ctx.arc(DISC / 2, DISC / 2, 60 * k - 1.4, 0, Math.PI * 2);
  ctx.clip();
  ctx.scale(k, k);

  if (sun.craters > 0) {
    // A small boost keeps the slider readable: even a low setting shows the rim and bowl.
    const a = clamp(sun.craters * 1.15, 0, 1);
    for (const c of CRATERS) {
      fillPath(ctx, c.rim, `rgba(255,244,230,${clamp(c.rimO * a, 0, 1)})`);
      fillPath(ctx, c.bowl, `rgba(12,6,3,${clamp(c.bowlO * a, 0, 1)})`);
      fillPath(ctx, c.core, `rgba(8,3,1,${clamp(c.coreO * a, 0, 1)})`);
      if (c.peak) fillPath(ctx, c.peak, `rgba(255,238,214,${clamp((c.peakO ?? 0) * a, 0, 1)})`);
    }
  }

  if (sun.water > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(sun.water, 0, 1);
    const g = ctx.createRadialGradient(36, 32, 3, 58, 60, 82);
    g.addColorStop(0, rgba(mix(waterC, [255, 255, 255], 0.34), 0.94));
    g.addColorStop(0.5, rgba(waterC, 0.86));
    g.addColorStop(1, rgba(mix(waterC, [0, 12, 44], 0.34), 0.78));
    ctx.fillStyle = g;
    if (sun.land > 0) {
      const sea = new Path2D();
      sea.rect(0, 0, 120, 120);
      for (const d of CONTINENT_PATHS) sea.addPath(new Path2D(d));
      ctx.fill(sea, 'evenodd');
    } else {
      ctx.fillRect(0, 0, 120, 120);
    }
    ctx.restore();
  }

  if (sun.land > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(sun.land, 0, 1);
    const world = landWorld(sun);
    for (let i = 0; i < CONTINENT_PATHS.length; i++) {
      const p = new Path2D(CONTINENT_PATHS[i]);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.38)';
      ctx.shadowBlur = 1.4;
      ctx.shadowOffsetY = 0.6;
      ctx.fillStyle = rgba(mix(landC, [0, 0, 0], 0.08));
      ctx.fill(p);
      ctx.restore();
      const biome = world.biomes[i] ?? 'forest';
      ctx.fillStyle = rgba(mix(landC, hexRgb(BIOME_COLORS[biome] ?? '#2f7a45'), 0.58), 0.9);
      ctx.fill(p);
      ctx.strokeStyle = rgba(mix(landC, [255, 255, 255], 0.4), 0.32);
      ctx.lineWidth = 0.32;
      ctx.stroke(p);
    }
    drawTerrain(ctx, world);
    for (const p of LAND_PEAKS) {
      fillPath(ctx, p.light, 'rgba(255,255,255,0.4)');
      fillPath(ctx, p.dark, 'rgba(0,0,0,0.42)');
      if (p.cap) fillPath(ctx, p.cap, 'rgba(255,255,255,0.82)');
    }
    ctx.restore();
  }

  if (sun.land > 0 && sun.water > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, sun.water * 1.35);
    for (const l of LAKES) {
      fillPath(ctx, l.d, rgba(mix(waterC, [255, 255, 255], 0.18), 0.95));
      ctx.lineCap = 'round';
      strokePath(ctx, l.shine, rgba(mix(waterC, [255, 255, 255], 0.72), 0.55), 0.26);
    }
    for (const r of RIVERS) {
      ctx.lineCap = 'round';
      strokePath(ctx, r.d, rgba(mix(waterC, [0, 24, 60], 0.42), 0.5), r.w + 0.55);
      strokePath(ctx, r.d, rgba(mix(waterC, [255, 255, 255], 0.22), 0.95), r.w);
    }
    ctx.restore();
  }

  if (sun.clouds > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(sun.clouds * 0.92, 0, 1);
    ctx.lineCap = 'round';
    ctx.filter = 'blur(1.8px)';
    for (const b of CLOUD_BANDS) {
      ctx.strokeStyle = `rgba(255,255,255,${b.o})`;
      ctx.lineWidth = b.w;
      ctx.stroke(new Path2D(b.d));
    }
    ctx.filter = 'blur(1.2px)';
    for (const w of CLOUD_WISPS) {
      ctx.strokeStyle = `rgba(255,255,255,${w.o})`;
      ctx.lineWidth = w.w;
      ctx.stroke(new Path2D(w.d));
    }
    ctx.filter = 'blur(0.9px)';
    ctx.fillStyle = '#ffffff';
    for (const p of CLOUD_PUFFS) {
      ctx.save();
      ctx.translate(p.cx, p.cy);
      ctx.rotate((p.rot * Math.PI) / 180);
      ctx.globalAlpha = clamp(sun.clouds * p.o * 3.4, 0, 1);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  if (sun.storm > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(sun.storm, 0, 1);
    ctx.lineCap = 'round';
    ctx.filter = 'blur(0.5px)';
    for (const s of STORMS) {
      ctx.save();
      ctx.translate(s.cx, s.cy);
      ctx.rotate((s.rot * Math.PI) / 180);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.ellipse(0, 0, s.rx, s.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      for (const b of s.bands) {
        ctx.strokeStyle = b.dark ? `rgba(0,0,0,${b.o * 1.55})` : `rgba(255,255,255,${b.o})`;
        ctx.lineWidth = b.w;
        ctx.stroke(new Path2D(b.d));
      }
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath();
      ctx.ellipse(0, 0, s.er, s.er * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0, 0, s.er * 0.4, s.er * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.restore();
  return true;
}

/** Wrap the flat disc art around the whole sphere so its front view matches the old look. */
function wrapDiscIntoMap(disc: HTMLCanvasElement): HTMLCanvasElement {
  const src = disc.getContext('2d')!.getImageData(0, 0, DISC, DISC).data;
  const out = document.createElement('canvas');
  out.width = TEX_W;
  out.height = TEX_H;
  const octx = out.getContext('2d')!;
  const img = octx.createImageData(TEX_W, TEX_H);
  const o = img.data;
  const D = DISC;
  const max = D - 1.001;
  for (let j = 0; j < TEX_H; j++) {
    const lat = (0.5 - (j + 0.5) / TEX_H) * Math.PI;
    const cosLat = Math.cos(lat);
    const y = Math.sin(lat);
    const fy = (0.5 - 0.5 * y) * (D - 1);
    const y0 = Math.floor(fy);
    const y1 = Math.min(D - 1, y0 + 1);
    const wy = fy - y0;
    for (let i = 0; i < TEX_W; i++) {
      const lon = ((i + 0.5) / TEX_W - 0.5) * Math.PI * 2;
      const x = cosLat * Math.sin(lon);
      let fx = (0.5 + 0.5 * x) * (D - 1);
      if (fx < 0) fx = 0;
      if (fx > max) fx = max;
      const x0 = Math.floor(fx);
      const x1 = Math.min(D - 1, x0 + 1);
      const wx = fx - x0;
      const i00 = (y0 * D + x0) * 4;
      const i10 = (y0 * D + x1) * 4;
      const i01 = (y1 * D + x0) * 4;
      const i11 = (y1 * D + x1) * 4;
      const k = (j * TEX_W + i) * 4;
      for (let c = 0; c < 4; c++) {
        const top = src[i00 + c] + (src[i10 + c] - src[i00 + c]) * wx;
        const bot = src[i01 + c] + (src[i11 + c] - src[i01 + c]) * wx;
        o[k + c] = Math.round(top + (bot - top) * wy);
      }
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

const texCache = new Map<string, HTMLCanvasElement>();

function textureKey(sun: SunSettings): string {
  return [
    sun.core,
    sun.mid,
    sun.edge,
    sun.glow,
    sun.landColor,
    sun.waterColor,
    sun.land,
    sun.water,
    sun.clouds,
    sun.storm,
    sun.craters,
  ].join('|');
}

function buildTexture(sun: SunSettings): HTMLCanvasElement {
  const key = textureKey(sun);
  const hit = texCache.get(key);
  if (hit) return hit;

  const map = document.createElement('canvas');
  map.width = TEX_W;
  map.height = TEX_H;
  const ctx = map.getContext('2d')!;
  const rnd = makeRng(`${sun.core}|${sun.mid}|${sun.edge}|${sun.glow}`);
  paintPlasma(ctx, sun, rnd);

  const disc = document.createElement('canvas');
  disc.width = DISC;
  disc.height = DISC;
  const dctx = disc.getContext('2d')!;
  if (paintDiscLayers(dctx, sun)) {
    ctx.drawImage(wrapDiscIntoMap(disc), 0, 0);
  }

  if (texCache.size >= 12) texCache.clear();
  texCache.set(key, map);
  return map;
}

/* ---------- WebGL sphere ---------- */

const VERT = `
attribute vec2 aPos;
varying vec2 vP;
void main() {
  vP = aPos;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
varying vec2 vP;
uniform sampler2D uTex;
uniform mat3 uRot;
uniform vec3 uGlow;
void main() {
  float r2 = dot(vP, vP);
  if (r2 > 1.0) discard;
  float z = sqrt(max(0.0, 1.0 - r2));
  vec3 vn = vec3(vP.x, vP.y, z);
  vec3 n = uRot * vn;
  float lat = asin(clamp(n.y, -1.0, 1.0));
  float lon = atan(n.x, n.z);
  vec2 uv = vec2(0.5 + lon / 6.283185307, 0.5 - lat / 3.141592654);
  vec3 col = texture2D(uTex, uv).rgb;
  // self-luminous ball: gentle limb darkening, a soft key light and a glowing rim
  float light = clamp(dot(vn, normalize(vec3(-0.42, 0.5, 0.76))), 0.0, 1.0);
  float limb = pow(z, 0.55);
  col *= mix(0.46, 1.06, limb);
  col *= mix(0.84, 1.12, light);
  float rim = pow(1.0 - z, 3.0);
  col += uGlow * rim * 0.55;
  float a = smoothstep(1.0, 0.985, sqrt(r2));
  gl_FragColor = vec4(col * a, a);
}`;

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export function createSunGlobe(canvas: HTMLCanvasElement, sun: SunSettings): SunGlobe | null {
  let gl: WebGLRenderingContext | null = null;
  try {
    gl =
      (canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        powerPreference: 'default',
      }) as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
  } catch {
    gl = null;
  }
  if (!gl) return null;
  const g = gl;

  const vs = compile(g, g.VERTEX_SHADER, VERT);
  const fs = compile(g, g.FRAGMENT_SHADER, FRAG);
  const program = g.createProgram();
  if (!vs || !fs || !program) return null;
  g.attachShader(program, vs);
  g.attachShader(program, fs);
  g.linkProgram(program);
  g.deleteShader(vs);
  g.deleteShader(fs);
  if (!g.getProgramParameter(program, g.LINK_STATUS)) {
    g.deleteProgram(program);
    return null;
  }

  const buf = g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER, buf);
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
  const aPos = g.getAttribLocation(program, 'aPos');
  const uRot = g.getUniformLocation(program, 'uRot');
  const uGlow = g.getUniformLocation(program, 'uGlow');
  const uTex = g.getUniformLocation(program, 'uTex');

  const tex = g.createTexture();
  g.activeTexture(g.TEXTURE0);
  g.bindTexture(g.TEXTURE_2D, tex);
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, 0);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, buildTexture(sun));
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
  g.generateMipmap(g.TEXTURE_2D);

  const glowRgb = hexRgb(sun.glow, '#ffb050').map((n) => (n / 255) * 0.9);
  const spinSpeed = 0.08 * clamp(sun.churn, 0.15, 2.5);

  // Set the fixed GL state once. Every globe has its own context, so it stays set.
  g.useProgram(program);
  g.bindBuffer(g.ARRAY_BUFFER, buf);
  g.enableVertexAttribArray(aPos);
  g.vertexAttribPointer(aPos, 2, g.FLOAT, false, 0, 0);
  g.activeTexture(g.TEXTURE0);
  g.bindTexture(g.TEXTURE_2D, tex);
  if (uTex) g.uniform1i(uTex, 0);
  g.uniform3f(uGlow, glowRgb[0], glowRgb[1], glowRgb[2]);

  const cLean = Math.cos(AXIS_LEAN);
  const sLean = Math.sin(AXIS_LEAN);
  // Reused column-major matrix, so a draw allocates nothing.
  const mat = new Float32Array(9);

  let lastYaw = NaN;
  let lastPitch = NaN;
  let lastSpin = NaN;
  let lost = false;

  return {
    update(yaw: number, pitch: number, spin: number, cssSize?: number, allowResize = true) {
      if (lost || g.isContextLost()) return;
      // Use the size the stage already knows. Reading layout here would force the
      // browser to recalculate the whole stage every frame.
      const cssW = cssSize === undefined ? canvas.getBoundingClientRect().width : cssSize;
      if (cssW < 2) return;
      const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
      const want = cssW * dpr;
      let size = SIZE_STEPS[SIZE_STEPS.length - 1];
      for (let i = 0; i < SIZE_STEPS.length; i++) {
        if (SIZE_STEPS[i] >= want) {
          size = SIZE_STEPS[i];
          break;
        }
      }
      let resized = false;
      // While the camera is zooming, keep the current buffer size. Resizing a WebGL canvas
      // mid-gesture causes stutter and flicker; we snap to the right size when it stops.
      if (allowResize && canvas.width !== size) {
        canvas.width = size;
        canvas.height = size;
        resized = true;
      }
      const effSpin = spin * spinSpeed;
      if (!resized && Math.abs(yaw - lastYaw) < 1e-4 && Math.abs(pitch - lastPitch) < 1e-4 && Math.abs(effSpin - lastSpin) < 1e-5) {
        return;
      }
      lastYaw = yaw;
      lastPitch = pitch;
      lastSpin = effSpin;

      const tilt = clamp(pitch - PITCH0, -1.2, 1.2);
      // rot = rotZ(AXIS_LEAN) * rotY(yaw + spin) * rotX(-tilt), written out to avoid
      // building several small arrays on every frame.
      const a = yaw + effSpin;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      // Ry * Rx(-tilt)
      const m00 = ca;
      const m01 = -sa * st;
      const m02 = sa * ct;
      const m10 = 0;
      const m11 = ct;
      const m12 = -st;
      const m20 = -sa;
      const m21 = -ca * st;
      const m22 = ca * ct;
      // Rz(AXIS_LEAN) * above, stored column-major for WebGL.
      mat[0] = cLean * m00 - sLean * m10;
      mat[1] = sLean * m00 + cLean * m10;
      mat[2] = m20;
      mat[3] = cLean * m01 - sLean * m11;
      mat[4] = sLean * m01 + cLean * m11;
      mat[5] = m21;
      mat[6] = cLean * m02 - sLean * m12;
      mat[7] = sLean * m02 + cLean * m12;
      mat[8] = m22;

      g.viewport(0, 0, canvas.width, canvas.height);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
      g.uniformMatrix3fv(uRot, false, mat);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      if (lost) return;
      lost = true;
      try {
        g.deleteTexture(tex);
        g.deleteBuffer(buf);
        g.deleteProgram(program);
      } catch {
        // context already gone
      }
      // Free the GPU context only when the canvas has really left the page. A rebuild
      // (for example after a look change) reuses the same canvas and its context.
      setTimeout(() => {
        if (canvas.isConnected) return;
        try {
          g.getExtension('WEBGL_lose_context')?.loseContext();
        } catch {
          // ignore
        }
      }, 0);
    },
  };
}
