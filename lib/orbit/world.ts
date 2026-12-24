/**
 * Turns a song into a planet. Its colors come from the cover, its land from the sound, its size from
 * the length. Plain math with no page access, so it can run in the background (see worldWorker.ts).
 */
export type Rgb = [number, number, number];

/** What was measured from a song's audio when it was added. */
export type SoundPrint = {
  /** 160 moments × 24 pitches, low to high, one base-36 digit each. */
  map: string;
  /** How often the sound jumps, 0 to about 0.4. */
  hits: number;
  /** How much of it is low, 0 to 1. */
  bass: number;
};

export type WorldJob = { seed: number; colors: Rgb[]; vivid: Rgb; sound: SoundPrint; width: number; height: number };
export type World = {
  width: number;
  height: number;
  /** Ground height, 0 to 1. */
  land: Float32Array;
  color: Uint8Array;
  slope: Float32Array;
  kind: WorldKind;
};
export type WorldKind = 'gas' | 'rock' | 'land';

export const TAU = Math.PI * 2;
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rand = (i: number, s: number) => {
  const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/* ---------- color ---------- */

export const lum = (c: number[]) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
export const sat = (c: number[]) => {
  const a = Math.max(...c);
  return a ? (a - Math.min(...c)) / a : 0;
};
/** Same hue, set to a chosen brightness, with its color pushed a little. */
export function tone(c: Rgb, level: number, push = 1.3): Rgb {
  const l0 = lum(c) * 255;
  const k = c.map((v) => l0 + (v - l0) * push);
  const l = Math.max(8, lum(k) * 255);
  let out = k.map((v) => (v * level * 255) / l);
  const over = Math.max(...out);
  if (over > 255) out = out.map((v) => lerp((v * 255) / over, 255, Math.min(0.5, (over - 255) / 700)));
  return out.map((v) => clamp(v, 0, 255)) as Rgb;
}

/* ---------- noise ---------- */

const hash = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147478647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const soft = (t: number) => t * t * (3 - 2 * t);
export function noise(x: number, y: number, z: number) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const u = soft(x - X), v = soft(y - Y), w = soft(z - Z);
  const a = lerp(lerp(hash(X, Y, Z), hash(X + 1, Y, Z), u), lerp(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), u), v);
  const b = lerp(lerp(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), u), lerp(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), u), v);
  return lerp(a, b, w);
}
export function fbm(x: number, y: number, z: number, octaves = 4) {
  let sum = 0, a = 0.5, total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y, z) * a;
    total += a;
    a /= 2;
    x *= 2.03;
    y *= 2.03;
    z *= 2.03;
  }
  return sum / total;
}

/* ---------- worlds ---------- */

const roughness = (s: SoundPrint) => clamp((s.hits - 0.12) / 0.2);
export const kindOf = (s: SoundPrint): WorldKind => (s.bass < 0.8 ? 'rock' : s.hits < 0.172 ? 'gas' : 'land');
/** How far mountains stick out past the edge of the globe. */
export const reliefOf = (s: SoundPrint) => (kindOf(s) === 'gas' ? 0 : lerp(0.07, 0.2, roughness(s)));
/** Half a minute makes the smallest world and five minutes the biggest. */
export const sizeOf = (seconds: number) => lerp(0.34, 0.62, clamp((Math.log2(Math.max(20, seconds)) - 5) / 3.3));

export function buildWorld({ seed: id, colors: c, vivid, sound: s, width: W, height: H }: WorldJob): World {
  const kind = kindOf(s), rough = roughness(s), seed = (id % 997) * 17 + 3;
  const seaLevel = kind === 'land' ? lerp(0.3, 0.62, clamp((s.bass - 0.94) / 0.05)) : 0;
  const accent = tone(vivid, 0.62, 1.4);
  // The song's own sound map: time runs around the world, low notes sit at the middle and high notes at the poles.
  const T = 160, B = 24;
  const map = Float32Array.from({ length: T * B }, (_, i) => (parseInt(s.map[i], 36) || 0) / 35);
  const heard = (u: number, b: number) => {
    const x = u * T, x0 = Math.floor(x), fx = x - x0, y = clamp(b, 0, 0.999) * (B - 1), y0 = Math.floor(y), fy = y - y0;
    const at = (a: number, k: number) => map[(((a % T) + T) % T) * B + Math.min(B - 1, k)];
    return lerp(lerp(at(x0, y0), at(x0 + 1, y0), fx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), fx), fy);
  };
  const craters = kind === 'rock' ? Array.from({ length: 70 }, (_, k) => {
    const z = rand(k + seed, 5) * 2 - 1, a = rand(k + seed, 6) * TAU, q = Math.sqrt(1 - z * z);
    return [q * Math.cos(a), z, q * Math.sin(a), 0.05 + 0.22 * rand(k + seed, 7) ** 3];
  }) : [];

  const land = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const lat = (y / (H - 1) - 0.5) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let x = 0; x < W; x++) {
      const lon = (x / W) * TAU, X = cl * Math.cos(lon), Z = cl * Math.sin(lon);
      let h: number;
      if (kind === 'gas') {
        const warp = fbm(X * 2.2 + seed, sl * 5, Z * 2.2, 3) - 0.5;
        const l = sl + warp * 0.16 + (heard(x / W, Math.abs(sl)) - 0.5) * 0.05;
        h = noise(seed, l * 7 + 40, 1.5) + (fbm(X * 3 + seed, l * 22, Z * 3, 3) - 0.5) * 0.5;
      } else {
        const big = fbm(X * 1.5 + seed, sl * 1.5, Z * 1.5, 5), bend = fbm(X * 3 + seed + 50, sl * 3, Z * 3, 3) - 0.5;
        const blur = 0.012 + 0.05 * (1 - cl), su = x / W + bend * 0.1, sb = Math.abs(sl + bend * 0.55);
        const snd = (heard(su - blur, sb) + heard(su - blur / 2, sb) + heard(su, sb) + heard(su + blur / 2, sb) + heard(su + blur, sb)) / 5;
        const ridge = 1 - Math.abs(fbm(X * 3.4 + seed, sl * 3.4, Z * 3.4, 4) * 2 - 1);
        h = big + (snd - 0.5) * lerp(0.3, 0.44, rough) * cl + (ridge - 0.7) * lerp(0.12, 0.4, rough) + (fbm(X * 9 + seed, sl * 9, Z * 9, 2) - 0.5) * 0.1;
        for (const [a, b, e, r] of craters) {
          const d = Math.acos(clamp(X * a + sl * b + Z * e, -1, 1)) / r;
          if (d < 1.25) h += d < 0.82 ? -0.16 * (1 - d * d * 0.6) : 0.12 * (1 - Math.abs(d - 1) / 0.25);
        }
      }
      land[y * W + x] = h;
    }
  }

  // Spread the heights out evenly, so every world uses all of its colors.
  const sorted = Float32Array.from(land).sort();
  const share = (h: number) => {
    let a = 0, b = sorted.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (sorted[m] < h) a = m + 1;
      else b = m;
    }
    return a / sorted.length;
  };
  const sea = [tone(accent, 0.16, 1.1), tone(accent, 0.27, 1.1), tone(accent, 0.42, 1)];
  const ground = [tone(c[1], 0.3), tone(c[2], 0.4), tone(c[3], 0.5), tone(c[4], 0.62), tone(c[5], 0.76), tone(c[5], 0.93, 0.7)];
  const gas = [tone(c[1], 0.26), tone(c[2], 0.38), tone(accent, 0.5, 1), tone(c[4], 0.56), tone(c[3], 0.46), tone(c[5], 0.74), tone(c[4], 0.64)];
  const stone = [tone(c[1], 0.17), tone(c[2], 0.27), tone(c[3], 0.38), tone(c[4], 0.5), tone(c[5], 0.66)];
  const color = new Uint8Array(W * H * 3);
  for (let k = 0; k < land.length; k++) {
    const q = share(land[k]), dot = BAYER[(((k / W) | 0) & 3) * 4 + (k & 3)] - 0.5;
    let p: Rgb;
    if (kind === 'gas') p = gas[clamp(Math.floor(q * 7 + dot * 0.7), 0, 6)];
    else if (kind === 'rock') p = stone[clamp(Math.floor(q * 5 + dot * 0.6), 0, 4)];
    else if (q < seaLevel) p = sea[clamp(Math.floor((q / seaLevel) ** 1.6 * 3 + dot * 0.5), 0, 2)];
    else p = ground[clamp(Math.floor(((q - seaLevel) / (1 - seaLevel)) ** 1.15 * 6 + dot * 0.7), 0, 5)];
    color.set(p, k * 3);
    land[k] = kind === 'gas' ? 0.5 : Math.max(0, (q - seaLevel) / (1 - seaLevel));
  }
  // Slopes, for light and shade on the hills.
  const slope = new Float32Array(W * H), fine = W / 512;
  for (let y = 0; y < H; y++) {
    const a = y * W, u = Math.max(0, y - 1) * W, d = Math.min(H - 1, y + 1) * W;
    for (let x = 0; x < W; x++) {
      slope[a + x] = ((land[a + ((x + 1) % W)] - land[a + ((x + W - 1) % W)]) * 1.1 + (land[d + x] - land[u + x]) * 0.8) * Math.min(1, fine * 2);
    }
  }
  return { width: W, height: H, land, color, slope, kind };
}

/* ---------- sky ---------- */

export type SkyJob = { width: number; height: number; colors: Rgb[]; shift: number; rich: number };
const CLOUDS = [
  [0.26, 0.32, 0.4, 0.42, 0.62], [0.74, 0.62, 0.38, 0.4, 0.6], [0.54, 0.86, 0.3, 0.26, 0.42], [0.84, 0.22, 0.26, 0.26, 0.36],
  [0.12, 0.76, 0.28, 0.28, 0.42], [0.5, 0.16, 0.34, 0.2, 0.4], [0.94, 0.84, 0.26, 0.3, 0.46], [0.04, 0.12, 0.24, 0.26, 0.4],
];

/** A dithered nebula. `rich` runs from 0 to 1: a fuller group gets more clouds and stronger color. */
export function paintSky({ width: w, height: h, colors, shift, rich }: SkyJob): Uint32Array<ArrayBuffer> {
  const C = 4, gw = Math.ceil(w / C) + 2, gh = Math.ceil(h / C) + 2, grid = new Float32Array(gw * gh * 3), used = 5 + Math.round(rich * 3);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const fx = x / gw, fy = y / gh;
      const wisp = Math.max(0, (fbm(fx * 6, fy * 4, shift) - 0.3) * 2.3), dust = Math.max(0, (fbm(fx * 6, fy * 4, shift + 9) - 0.5) * 2.4);
      for (let i = 0; i < used; i++) {
        const [cx, cy, rx, ry, a] = CLOUDS[i];
        const d = Math.hypot((fx - cx) / rx, (fy - cy) / ry);
        if (d > 1.25) continue;
        const m = Math.max(0, soft(1 - d / 1.25) * wisp - dust * 0.4) * a * lerp(0.95, 1.45, rich);
        const c = colors[i % colors.length], o = (y * gw + x) * 3;
        for (let k = 0; k < 3; k++) grid[o + k] += c[k] * m;
      }
    }
  }
  const out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const X = (x / C) | 0, Y = (y / C) | 0, fx = x / C - X, fy = y / C - Y, a = (Y * gw + X) * 3, b = a + gw * 3;
      const dot = BAYER[(y & 3) * 4 + (x & 3)];
      let v = 0xff000000;
      for (let k = 0; k < 3; k++) {
        const level = lerp(lerp(grid[a + k], grid[a + 3 + k], fx), lerp(grid[b + k], grid[b + 3 + k], fx), fy);
        v |= Math.min(255, 5 + Math.floor(level / 26 + dot) * 26) << (k * 8);
      }
      out[y * w + x] = v;
    }
  }
  return out;
}
