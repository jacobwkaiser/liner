/**
 * Draws a song as a CD: its cover printed on the label side, a clear hub around the hole, a silver lip,
 * and a rainbow that slides over the grooves as the disc turns. Painted dot by dot like everything else
 * in the solar system, straight from the cover, so a disc costs about as much as a planet.
 */
import { spinHue } from './cover';
import { BAYER, clamp, lerp, lum, rand, TAU, tone, type Rgb } from './world';

type Vec = [number, number, number];
/** The cover at one size. */
type Print = { n: number; dots: Uint8Array };
export type Face = {
  /** Small prints for discs far away, biggest first. */
  small: Print[];
  /** Fine prints for a close look. Made when needed and dropped again after. */
  fine: Print[] | null;
};

/** How far from the disc the eye sits, in disc radii. Closer would bend it more. */
const EYE = 4.6;
/** How thick the disc is. Real ones are thinner, but would lose their edge in dots this big. */
const THICK = 0.05;
/** Where each part of the disc ends, measured from the middle. */
const HOLE = 0.125, CLEAR = 0.27, MIRROR = 0.325, LIP = 0.972;
const FINE = 256, SMALL = 64;

/* ---------- covers ---------- */

/** Only while loading. The browser keeps the pictures themselves. */
const pictures = new Map<string, Promise<Uint8ClampedArray>>();
const read = (url: string) => {
  let p = pictures.get(url);
  if (!p) {
    p = (async () => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url;
      await img.decode();
      const cv = document.createElement('canvas'), side = Math.min(img.naturalWidth, img.naturalHeight);
      cv.width = cv.height = FINE;
      const g = cv.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, FINE, FINE);
      return g.getImageData(0, 0, FINE, FINE).data;
    })();
    pictures.set(url, p);
    const forget = () => pictures.delete(url);
    p.then(forget, forget);
  }
  return p;
};
/** Shrinks a cover and keeps it to a few flat shades, like the planets. */
const print = (from: Uint8ClampedArray, n: number, hue: number): Print => {
  // Few dots, so stronger color, or a crowd of discs turns grey.
  const push = n > SMALL ? 1 : n > 32 ? 1.12 : 1.45, dots = new Uint8Array(n * n * 3), step = FINE / n, all = step * step, c: Rgb = [0, 0, 0];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      c[0] = c[1] = c[2] = 0;
      for (let q = 0; q < step; q++) for (let p = 0; p < step; p++) for (let k = 0, o = ((y * step + q) * FINE + x * step + p) * 4; k < 3; k++) c[k] += from[o + k] / all;
      const turned = spinHue(c, hue), grey = lum(turned) * 255;
      for (let k = 0; k < 3; k++) dots[(y * n + x) * 3 + k] = clamp(Math.round((grey + (turned[k] - grey) * push) / 17) * 17, 0, 255);
    }
  }
  return { n, dots };
};
export async function loadFace(url: string, hue: number): Promise<Face> {
  const from = await read(url);
  return { small: [SMALL, 32, 16].map((n) => print(from, n, hue)), fine: null };
}
export async function loadFine(face: Face, url: string, hue: number) {
  const from = await read(url);
  face.fine = [FINE, 128].map((n) => print(from, n, hue));
}

/* ---------- how it hangs in space ---------- */

/** Turns a disc away from edge-on, so there is always a cover to see. */
const show = (x: number, y: number, z: number, least: number): Vec => {
  const m = Math.hypot(x, y, z) || 1, front = Math.max(z / m, least), flat = Math.hypot(x, y) || 1, side = Math.sqrt(1 - front * front) / flat;
  return [x * side, y * side, front];
};
/**
 * Which way the label side faces, seen from the camera: right, up, and towards you. Among the others a
 * disc lies loosely along its orbit and leans to the sun. On a visit it stands up to be looked at.
 */
export function poseOf(seed: number, clock: number, at: Vec, camera: { yaw: number; pitch: number; sideYaw: number; sidePitch: number }, visit: number): Vec {
  const far = Math.hypot(...at) || 1, a = rand(seed, 41) * TAU + clock * 0.05, tip = 0.14 + 0.26 * rand(seed, 42);
  const x = Math.cos(a) * tip - (at[0] / far) * 0.3, z = Math.sin(a) * tip - (at[2] / far) * 0.3;
  const sy = Math.sin(camera.yaw), cy = Math.cos(camera.yaw), sp = Math.sin(camera.pitch), cp = Math.cos(camera.pitch), away = -x * sy + z * cy;
  const N = show(x * cy + z * sy, cp + away * sp, sp - away * cp, 0.64);
  if (visit <= 0) return N;
  const sway = Math.sin(clock * 0.42 + seed) * 0.13, turn = -0.52 + sway - camera.sideYaw, nod = 0.42 + Math.cos(clock * 0.31 + seed) * 0.08 + camera.sidePitch;
  const V = show(Math.sin(turn) * Math.cos(nod), Math.sin(nod), Math.cos(turn) * Math.cos(nod), 0.4);
  return show(lerp(N[0], V[0], visit), lerp(N[1], V[1], visit), lerp(N[2], V[2], visit), 0.4);
}
/** How far down the screen the disc reaches, in radii. */
export const dropOf = (N: Vec) => Math.sqrt(1 - N[1] * N[1]) * (1 + 0.5 / EYE) + THICK;
/** How far from the middle a spot on the screen lands on the disc: under 1 is on it. `x` and `y` are in radii, y down. */
export const reachOf = (N: Vec, x: number, y: number) => {
  const s = 1 / Math.max(0.05, 1 - (N[0] * x - N[1] * y) / (N[2] * EYE));
  return Math.hypot(x * s, y * s, EYE * (1 - s));
};
/** Two directions lying flat on the disc: the cover's right and the cover's up, before it spins. */
const flatOf = (N: Vec): [Vec, Vec] => {
  const m = Math.sqrt(1 - N[1] * N[1]) || 1, V: Vec = [(-N[1] * N[0]) / m, m, (-N[1] * N[2]) / m];
  return [[V[1] * N[2] - V[2] * N[1], V[2] * N[0] - V[0] * N[2], V[0] * N[1] - V[1] * N[0]], V];
};
/** Finds spots around the disc on the screen, for anything drawn in the same plane. */
export function ringOf(N: Vec, x: number, y: number, R: number) {
  const [U, V] = flatOf(N);
  return (angle: number, r: number): [number, number] => {
    const c = Math.sin(angle) * r, s = Math.cos(angle) * r, near = (R * EYE) / (EYE - (c * U[2] + s * V[2]));
    return [x + (c * U[0] + s * V[0]) * near, y - (c * U[1] + s * V[1]) * near];
  };
}

/* ---------- the disc ---------- */

/** The colors a CD breaks light into. */
const RAINBOW: Rgb[] = [[255, 74, 96], [255, 158, 62], [250, 236, 96], [96, 236, 134], [70, 214, 246], [92, 126, 255], [196, 98, 255]];

export type DiscJob = {
  x: number;
  y: number;
  R: number;
  N: Vec;
  spin: number;
  /** Towards the sun, y down the screen like the planets. */
  light: Vec;
  face: Face;
  /** The song's waveform, pressed into the grooves from the inside out. */
  peaks: number[];
  /** 0 to 1: how much it catches the sun because it is playing, and where the sunbeam is on its way across. */
  sunlit: number;
  glint: number;
  keep: number;
  dark: number;
  /** 0 in the whole system, 1 on a visit. */
  deep: number;
};
export function paintDisc(d: Uint8ClampedArray, W: number, H: number, job: DiscJob) {
  const { N, R, light, face, peaks, keep, deep, sunlit } = job, [U, V] = flatOf(N), cs = Math.cos(job.spin), sn = Math.sin(job.spin);
  const cx = Math.round(job.x), cy = Math.round(job.y), M = Math.ceil(R * 1.24) + 1, dark = job.dark;
  const prints = face.fine && R > 24 ? face.fine : face.small, page = prints.find((p, i) => i === prints.length - 1 || p.n < R * 3.2) as Print, n = page.n, art = page.dots;
  // A tiny disc still needs a hole you can see, and gives the rest of its dots to the cover.
  const tiny = R < 15;
  const hole = Math.max(HOLE, Math.min(0.27, 2.1 / R)), clear = tiny ? hole : Math.max(CLEAR, hole + 0.7 / R), mirror = tiny ? hole + 0.9 / R : Math.max(MIRROR, clear + 0.8 / R), lip = tiny ? 1 : Math.min(LIP, 1 - 0.9 / R);
  const holeWide = hole * hole, ridge = lerp(hole, clear, 0.55), ridgeWide = Math.max(0.018, 0.5 / R);
  const ly = -light[1], flat = N[0] * light[0] + N[1] * ly + N[2] * light[2];
  const lu = U[0] * light[0] + U[1] * ly + U[2] * light[2], lv = V[0] * light[0] + V[1] * ly + V[2] * light[2];
  // The shine lies where the grooves bounce the sun at you, and a fainter one crosses it.
  const hu = lu + U[2] * 0.6, hv = lv + V[2] * 0.6, hm = Math.hypot(hu, hv) || 1, gx = hu / hm, gy = hv / hm;
  const slide = (N[0] * 1.9 + N[1] * 1.3 + 8) * 1.2, wide = lerp(0.36, 0.34, deep), strong = (tiny ? 0.5 : 0.78);
  const beam = 1.35 - job.glint * 2.7, burnWide = Math.max(0.035, 1.3 / R) * (1 + sunlit * 0.9);
  const steps = deep > 0.6 ? 7 : 5, night = lerp(0.22, 0.27, deep), bright = lerp(1.04, 1, deep), last = peaks.length - 1;
  const down = N[2] * EYE, x0 = Math.max(-M, -cx), x1 = Math.min(M, W - 1 - cx), y0 = Math.max(-M, -cy), y1 = Math.min(M, H - 1 - cy);
  for (let py = y0; py <= y1; py++) {
    const y = -py / R;
    for (let px = x0; px <= x1; px++) {
      const grain = BAYER[((cy + py) & 3) * 4 + ((cx + px) & 3)];
      if (grain > keep) continue;
      const x = px / R, tilt = down - N[0] * x - N[1] * y;
      if (tilt <= 0) continue;
      let s = down / tilt, z = EYE * (1 - s);
      const far = s * s * (x * x + y * y) + z * z, o = ((cy + py) * W + cx + px) * 4;
      let r: number, g: number, b: number;
      if (far > 1 || far < holeWide) {
        // Off the label. The edge of the disc may still show below it, or on the far side of the hole.
        s = (down + THICK) / tilt;
        z = EYE * (1 - s);
        const X = s * x, Y = s * y, back = X * X + Y * Y + z * z - THICK * THICK;
        if (far > 1 ? back > 1 : back < holeWide || R < 14) continue;
        const m = Math.sqrt(back) || 1, out = far > 1 ? 1 : -1, sun = ((X * light[0] + Y * ly + z * light[2]) / m) * out;
        const f = Math.floor(clamp(sun * 1.25 + 0.1) * 5 + grain) / 5;
        r = lerp(70, 255, f) * dark;
        g = lerp(84, 226, f) * dark;
        b = lerp(124, 188, f) * dark;
      } else {
        const rho = Math.sqrt(far), X = s * x, Y = s * y, u = X * U[0] + Y * U[1] + z * U[2], v = X * V[0] + Y * V[1] + z * V[2];
        const across = u * lu + v * lv;
        // Light falls off over the disc as if it were slightly domed, which gives it a day and a night side.
        const lit = clamp(flat * 0.62 + across * lerp(0.5, 0.86, deep) + lerp(0.34, 0.2, deep)), f = Math.floor(lit * steps + grain) / steps;
        const streak = (u * gx + v * gy) / rho, off = (v * gx - u * gy) / rho, cut = Math.abs(off) / wide;
        const groove = 0.45 + 0.75 * (peaks[Math.round(clamp((rho - mirror) / (lip - mirror)) * last)] ?? 0.6);
        let shine = cut < 1 ? (1 - cut * cut) * (streak > 0 ? 1 : 0.62) * strong : 0;
        const tint = RAINBOW[Math.floor((((rho * 1.15 + off * 1.25 * (streak > 0 ? 1 : -1) + slide) % 1) + 1) * 7 + grain * 0.8) % 7];
        if (rho < clear) {
          // Clear plastic: space shows through, with a moulded ring that catches light.
          const under = d[o + 3] / 255, ring = R > 20 && (Math.abs(rho - ridge) < ridgeWide || rho < hole + 1 / R || rho > clear - 0.9 / R);
          const a = ring ? 0.82 : 0.4, k = ring ? 0.3 + f * 0.7 : 0.18 + f * 0.36 + shine * 0.3;
          d[o] = lerp(d[o] * under, 196 * k * dark, a);
          d[o + 1] = lerp(d[o + 1] * under, 216 * k * dark, a);
          d[o + 2] = lerp(d[o + 2] * under, 244 * k * dark, a);
          d[o + 3] = Math.max(d[o + 3], ring ? 235 : 150);
          continue;
        }
        if (rho < mirror || rho > lip) {
          // Bare metal, where the print stops.
          const k = (night + 0.1 + f * (R < 16 ? 0.5 : 0.75)) * dark;
          r = 206 * k;
          g = 214 * k;
          b = 232 * k;
          shine *= 1.2;
        } else {
          const a = u * cs - v * sn, c = u * sn + v * cs, t = (Math.min(n - 1, ((0.5 - c / 2) * n) | 0) * n + Math.min(n - 1, ((0.5 + a / 2) * n) | 0)) * 3;
          const k = f * bright;
          r = art[t] * (k * 1.04 + night * 0.85) * dark;
          g = art[t + 1] * (k + night * 0.95) * dark;
          b = art[t + 2] * (k * 0.95 + night * 1.3) * dark;
          shine *= groove;
        }
        if (shine > grain) {
          const hard = shine > grain + 0.62 ? 0.8 : 0.56, k = (0.35 + 0.65 * f) * dark;
          const white = shine > grain + 0.62 ? 0.55 : 0;
          r = lerp(r, lerp(tint[0], 255, white) * k, hard);
          g = lerp(g, lerp(tint[1], 255, white) * k, hard);
          b = lerp(b, lerp(tint[2], 255, white) * k, hard);
        }
        if (sunlit) {
          // Warm where the sun reaches it, with a beam that slides slowly over the disc towards the dark side.
          const warm = sunlit * clamp(across * 1.3 + 0.1);
          r = Math.min(255, r * (1 + 0.24 * warm));
          b *= 1 - 0.24 * warm;
          const at = Math.abs(u * gx + v * gy + (u * gy - v * gx) * 0.35 - beam);
          if (at < 0.15 && (1 - at / 0.15) * (0.3 + 0.7 * warm) * sunlit * 0.75 > grain) {
            r = lerp(r, 255 * dark, 0.42);
            g = lerp(g, 206 * dark, 0.42);
            b = lerp(b, 118 * dark, 0.42);
          }
        }
        // The side turned to the sun burns.
        const burn = R > 7 ? (rho - (1 - burnWide)) * Math.max(4, R * 0.6) : 0;
        if (burn > 0 && across > 0.12 && across * 1.7 > grain) {
          r = lerp(r, 255 * dark, 0.8);
          g = lerp(g, 214 * dark, 0.8);
          b = lerp(b, 150 * dark, 0.8);
        }
      }
      d[o] = r;
      d[o + 1] = g;
      d[o + 2] = b;
      d[o + 3] = 255;
    }
  }
}

/** The color for the part of the song already heard. */
export const heardColor = (vivid: Rgb | undefined) => tone(vivid ?? [255, 160, 60], 0.68, 1.2);
