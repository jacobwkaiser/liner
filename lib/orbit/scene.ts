/**
 * A group's solar system: the liquid sun in the middle, and every song as a pixel planet around it.
 *
 * Everything but the sun is painted dot by dot into two pictures, one for what is behind the sun and one
 * for what is in front, so a full system costs little more than an empty one. Far planets are twinkling
 * stars and turn into detailed worlds as you come closer.
 */
import { coverColors, type CoverColors } from './cover';
import { dropOf, heardColor, loadFace, loadFine, paintDisc, poseOf, reachOf, ringOf, type Face } from './disc';
import { layOut, seedOf, type Group, type GroupSong, type Layout } from './layout';
import { AMBER, createLiquidSun, SUN_REACH, type LiquidSun } from './liquidSun';
import { bassAt, loadSongSound, type SongSound } from './songSound';
import { DEFAULT_SKY, NEBULA_TONES } from '../sky';
import { BAYER, clamp, lerp, rand, reliefOf, sizeOf, TAU, tone, type Rgb, type SkyJob, type World, type WorldJob } from './world';

/** Screen dots per picture dot, so it matches the rest of orbit's pixel sky. */
const PX = 2;
/** Below this size in dots a planet is a star. */
const STAR = 2.3;
/** From this size up a planet needs its detailed map. */
const DETAIL = 22;
/** Worlds are drawn far too big to be seen from afar. On a visit they drop to this share of that, so the others look truly far off. */
const TRUE_SIZE = 0.09;
/** The same clouds as behind every page. */
const HOME_SKY = NEBULA_TONES[DEFAULT_SKY.nebulaTone];

/** What a song looks like. The public orbit shows discs. */
export type Look = 'planets' | 'discs';
/** Discs are flat, so they need to be wider than a planet to weigh the same. Less so in a crowd. */
const DISC_SIZE = [1.75, 1.3];

type Vec = [number, number, number];
type Layer = { data: Uint8ClampedArray; ints: Uint32Array; image: ImageData; g: CanvasRenderingContext2D };
type Lens = { R: number; M: number; n: number; u: Float32Array; v: Float32Array; nx: Float32Array; ny: Float32Array; nz: Float32Array; up: Float32Array };
type View = { x: number; y: number; z: number; yaw: number; pitch: number; D: number; ox: number; oy: number };

type Body = {
  song: GroupSong;
  seed: number;
  color: Rgb;
  /** Orbit now, and where it is easing to. */
  R: number;
  angle: number;
  lean: number;
  node: number;
  to: { R: number; angle: number; lean: number; node: number };
  arc: number;
  firm: number;
  r: number;
  tilt: number;
  relief: number;
  /** Goes up when the song's cover or sound changes, so late drawings of the old one are dropped. */
  look: number;
  cover: CoverColors | null;
  star: Rgb;
  near: World | null;
  far: World | null;
  asked: { near: boolean; far: boolean };
  seen: number;
  lens: Lens | null;
  /** When it flew out of the sun, for a song that was just added. */
  born: number;
  ring: number;
  /** How much sunlight it catches: 1 while it plays. */
  sunlit: number;
  /** How much it is being played this week, 0 to 1, easing to `hot`. */
  heat: number;
  hot: number;
  q: Vec;
  sx: number;
  sy: number;
  sr: number;
  on: boolean;
  label: HTMLButtonElement | null;
  wide: number;
  /** Only for discs: the printed cover, how far it has spun, how fast, and which way it faces. */
  face: Face | null;
  spin: number;
  rate: number;
  faces: Vec;
  /** Its name sits over it, because there was no room below. */
  above: boolean;
};

export type Playing = { id: string; playing: boolean; time: () => number };
export type SceneEvents = {
  hover(song: GroupSong | null, x: number, y: number, r: number): void;
  open(song: GroupSong): void;
  leave(): void;
};

const GOLD: Rgb = [255, 196, 104], EMBER: Rgb = [255, 122, 48];
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const DASH = [0, 4, 2, 6, 1, 5, 3, 7].map((n) => (n + 0.5) / 8);
/** The same random-looking number for the same spot every time. */
const scatter = (n: number) => {
  let h = Math.imul(n ^ (n >>> 9), 1540483477);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const hexRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const turnTo = (from: number, to: number) => {
  const d = (to - from) % TAU;
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d;
};

/** Two helpers in the background, always handed the most urgent job first. */
function createHelpers() {
  type Waiting = { job: { world?: WorldJob; sky?: SkyJob }; rank: number; done: (result: never) => void };
  const waiting: Waiting[] = [];
  const crew = Array.from({ length: 2 }, () => ({ worker: new Worker(new URL('./worldWorker.ts', import.meta.url)), now: null as Waiting | null }));
  const next = () => {
    for (const helper of crew) {
      if (helper.now || !waiting.length) continue;
      let best = 0;
      for (let i = 1; i < waiting.length; i++) if (waiting[i].rank < waiting[best].rank) best = i;
      helper.now = waiting.splice(best, 1)[0];
      helper.worker.postMessage({ id: 0, ...helper.now.job });
    }
  };
  for (const helper of crew) {
    helper.worker.onmessage = ({ data }) => {
      const was = helper.now;
      helper.now = null;
      next();
      was?.done(data.result as never);
    };
  }
  return {
    world: (job: WorldJob, rank: number, done: (w: World) => void) => { waiting.push({ job: { world: job }, rank, done }); next(); },
    sky: (job: SkyJob, done: (s: Uint32Array) => void) => { waiting.push({ job: { sky: job }, rank: -1, done }); next(); },
    clear: () => { waiting.length = 0; },
    stop: () => crew.forEach((h) => h.worker.terminate()),
  };
}

export function createScene(at: { back: HTMLCanvasElement; sun: HTMLCanvasElement; front: HTMLCanvasElement; names: HTMLElement }, on: SceneEvents, look: Look = 'planets') {
  const discs = look === 'discs';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const helpers = createHelpers();
  const ruler = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
  ruler.font = '12px Arial, Helvetica, sans-serif';

  let W = 0, H = 0, vw = 0, vh = 0;
  let back!: Layer, front!: Layer;
  let group: Group | null = null, plan: Layout | null = null;
  let bodies: Body[] = [];
  const byId = new Map<string, Body>();
  let sky: Uint32Array | null = null, skyWas: Uint32Array | null = null, skyMix = 1;
  let songSky: { id: string; dots: Uint32Array } | null = null, skyAsk = 0;
  let dust = { count: 0, at: new Float32Array(0), color: new Uint8Array(0) };
  let liquid: LiquidSun | null = null;

  const cam = { yaw: 0.4, pitch: 0.6, D: 20, x: 0, z: 0, toYaw: 0.4, toPitch: 0.6, toD: 20, toX: 0, toZ: 0, sideYaw: 0, sidePitch: 0 };
  let home = 20;
  let focus: Body | null = null, leaving: Body | null = null, flight = 1, from: View | null = null, near = 0, nearFrom = 0, viewNow: View | null = null;
  let hot: Body | null = null, only: string | null = null;
  let play: Playing | null = null, sound: SongSound | null = null, soundFor = '', soundStop: AbortController | null = null, beat = 0;
  /** The sun's own slow movement. It never listens to the music. */
  let flow = 30;
  let clock = 0, last = performance.now(), raf = 0, pickAt = 0, gone = false;
  let insets = { right: 0, bottom: 0, top: 0 }, drawn = '';
  /** The slow glide in after pressing the logo. */
  let glide = 1, glideFrom = 0;
  const spent = { frames: 0, ms: 0, worst: 0 };

  /* ---------- pictures ---------- */

  const layer = (canvas: HTMLCanvasElement): Layer => {
    canvas.width = W;
    canvas.height = H;
    canvas.style.width = `${W * PX}px`;
    canvas.style.height = `${H * PX}px`;
    const image = new ImageData(W, H);
    return { image, data: image.data, ints: new Uint32Array(image.data.buffer), g: canvas.getContext('2d') as CanvasRenderingContext2D };
  };
  const lensF = () => 1120 * clamp(Math.min(vw / 1280, vh / 760), 0.5, 1.6);
  const homeDistance = () => {
    if (!plan) return 20;
    const F = lensF(), wide = (vw - insets.right) * (vw < 700 ? 0.6 : 0.49), tall = (vh - insets.top - insets.bottom) * 0.55;
    const need = Math.max(plan.reach / wide, (plan.reach * Math.sin(cam.toPitch) + plan.reach * 0.12) / tall);
    return F * need + plan.reach * lerp(0.72, 0.4, plan.full);
  };
  const resize = () => {
    vw = innerWidth;
    vh = innerHeight;
    W = Math.ceil(vw / PX);
    H = Math.ceil(vh / PX);
    back = layer(at.back);
    front = layer(at.front);
    at.sun.style.width = `${W * PX}px`;
    at.sun.style.height = `${H * PX}px`;
    makeGloom();
    sky = skyWas = songSky = null;
    askSky();
    const zoom = cam.toD / home;
    home = homeDistance();
    cam.D = cam.toD = home * zoom;
  };
  /** Mixes one dot into a picture. The front picture is see-through, so it keeps its own opacity. */
  const dot = (l: Layer, x: number, y: number, c: ArrayLike<number>, a: number, o = 0) => {
    if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
    const k = (y * W + x) * 4, d = l.data, under = d[k + 3] / 255;
    if (a > 1) a = 1;
    if (under >= 1) {
      d[k] += (c[o] - d[k]) * a;
      d[k + 1] += (c[o + 1] - d[k + 1]) * a;
      d[k + 2] += (c[o + 2] - d[k + 2]) * a;
      return;
    }
    const all = a + under * (1 - a), t = a / all;
    d[k] = d[k] * (1 - t) + c[o] * t;
    d[k + 1] = d[k + 1] * (1 - t) + c[o + 1] * t;
    d[k + 2] = d[k + 2] * (1 - t) + c[o + 2] * t;
    d[k + 3] = all * 255;
  };
  const line = (l: Layer, x0: number, y0: number, x1: number, y1: number, c: ArrayLike<number>, a: number, wide = 1) => {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    if (n > 600) return;
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
      for (let p = 0; p < wide; p++) for (let q = 0; q < wide; q++) dot(l, x + p, y + q, c, a);
    }
  };
  const ball = (l: Layer, x: number, y: number, r: number, c: Rgb) => {
    for (let b = -Math.ceil(r); b <= r; b++) for (let a = -Math.ceil(r); a <= r; a++) if (a * a + b * b <= r * r) dot(l, Math.round(x) + a, Math.round(y) + b, c, 1);
  };

  /* ---------- sky ---------- */

  const skyColors = (): Rgb[] => {
    // The public orbit keeps the app's own sky. A fuller group brings its members' colors into it.
    if (group?.open) return HOME_SKY;
    const own = (plan?.bands ?? []).map((b) => tone(hexRgb(b.member.color), 0.42, 1.5));
    const t = (plan?.full ?? 0) * 0.75;
    return Array.from({ length: 8 }, (_, i) => {
      const base = HOME_SKY[i % HOME_SKY.length], c = own[i % Math.max(1, own.length)] ?? base;
      return base.map((v, k) => lerp(v, c[k], i < 2 ? t * 0.5 : t)) as Rgb;
    });
  };
  const askSky = () => {
    const ask = ++skyAsk;
    helpers.sky({ width: W, height: H, colors: skyColors(), shift: 2.5, rich: plan?.full ?? 0 }, (dots) => {
      if (gone || ask !== skyAsk || dots.length !== W * H) return;
      skyWas = sky;
      sky = dots;
      skyMix = skyWas ? 0 : 1;
    });
  };
  const askSongSky = (b: Body) => {
    if (songSky?.id === b.song.id || !b.cover) return;
    const c = b.cover.list, colors = [tone(b.cover.vivid, 0.5), tone(c[2], 0.42), tone(c[4], 0.5), tone(c[3], 0.42), tone(c[1], 0.36)] as Rgb[];
    helpers.sky({ width: W, height: H, colors, shift: 4 + (b.seed % 60), rich: 0.4 }, (dots) => {
      if (!gone && dots.length === W * H) songSky = { id: b.song.id, dots };
    });
  };
  const paintSkies = (dt: number) => {
    if (skyMix < 1) skyMix = Math.min(1, skyMix + dt / 1800);
    if (!sky) return void back.ints.fill(0xff080505);
    const out = back.ints, song = near > 0.01 && songSky ? songSky.dots : null, was = skyMix < 1 ? skyWas : null;
    if (!song && !was) return void out.set(sky);
    // One sky gives way to the other dot by dot instead of fading.
    for (let y = 0, k = 0; y < H; y++) {
      for (let x = 0; x < W; x++, k++) {
        const t = BAYER[(y & 3) * 4 + (x & 3)];
        out[k] = song && t < near ? song[k] : was && t > skyMix ? was[k] : sky[k];
      }
    }
  };
  /** Lights go down on a visit: a darker sky, and darker still towards the corners. */
  let gloom = new Uint8Array(0);
  const makeGloom = () => {
    gloom = new Uint8Array(W * H);
    for (let y = 0, k = 0; y < H; y++) {
      for (let x = 0; x < W; x++, k++) {
        const far = Math.hypot((x / W - 0.5) * 1.5, (y / H - 0.5) * 1.35);
        gloom[k] = Math.floor(clamp(0.42 + far * 0.75) * 6 + BAYER[(y & 3) * 4 + (x & 3)]);
      }
    }
  };
  const dimSky = () => {
    if (near < 0.02) return;
    const d = back.data, keep = Array.from({ length: 8 }, (_, i) => 1 - Math.min(0.94, (i / 6) * near));
    for (let k = 0, o = 0; k < gloom.length; k++, o += 4) {
      const f = keep[gloom[k]];
      d[o] *= f;
      d[o + 1] *= f;
      d[o + 2] *= f;
    }
  };
  const lights = Array.from({ length: 760 }, (_, i) => ({ x: rand(i, 1), y: rand(i, 2), d: 0.2 + 0.8 * rand(i, 3), big: rand(i, 4) > 0.94, p: rand(i, 5) * 9 }));
  const WHITE = [255, 255, 255];
  const paintLights = (v: View, now: number) => {
    const count = Math.round(lerp(190, 760, plan?.full ?? 0) * clamp((W * H) / 256000, 0.35, 1.4));
    for (let i = 0; i < Math.min(count, lights.length); i++) {
      const t = lights[i];
      const x = ((((t.x + v.yaw * 0.16 * t.d) % 1) + 1) % 1) * W | 0, y = ((((t.y - v.pitch * 0.2 * t.d) % 1) + 1) % 1) * H | 0;
      const a = clamp(0.3 + 0.7 * Math.sin(calm ? t.p : now / 900 + t.p) ** 2) * (0.35 + 0.6 * t.d);
      dot(back, x, y, WHITE, a);
      if (t.big) for (let k = 1; k <= 3; k++) for (const [p, q] of [[k, 0], [-k, 0], [0, k], [0, -k]]) dot(back, x + p, y + q, WHITE, a * (k === 1 ? 0.8 : 0.3));
    }
  };

  /* ---------- star dust: what makes a full system read as a galaxy ---------- */

  const makeDust = () => {
    if (!plan || !group) return;
    const small = vw < 700, songs = group.songs.length, count = songs < 2 ? 0 : Math.min(small ? 4500 : 13000, songs * (small ? 34 : 60) + 90);
    const data = new Float32Array(count * 5), color = new Uint8Array(count * 3);
    const total = plan.bands.reduce((n, b) => n + b.songs, 0) || 1;
    let i = 0;
    for (const b of plan.bands) {
      const mine = Math.floor((b.songs / total) * count * 0.7), c = hexRgb(b.member.color);
      for (let k = 0; k < mine && i < count; k++, i++) {
        const s = i * 1.37 + 11, spread = (rand(s, 1) + rand(s, 2) - 1) * 0.9, R = lerp(b.from - 0.35, b.to + 0.35, rand(s, 3)) + spread * 0.5;
        // Two arms winding outwards, with loose dust in between.
        const arm = rand(s, 4) < 0.68 ? (rand(s, 5) > 0.5 ? Math.PI : 0) + Math.log(Math.max(1, R)) * 1.9 + (rand(s, 6) + rand(s, 7) - 1) * 0.75 : rand(s, 6) * TAU;
        const x0 = R * Math.cos(arm), z0 = R * Math.sin(arm), lift = (rand(s, 8) + rand(s, 9) - 1) * 0.28;
        const y = z0 * Math.sin(b.lean) + lift, z = z0 * Math.cos(b.lean);
        data.set([x0 * Math.cos(b.node) + z * Math.sin(b.node), y, -x0 * Math.sin(b.node) + z * Math.cos(b.node), rand(s, 10), rand(s, 11) * 9], i * 5);
        const white = rand(s, 12) ** 2 * 0.8;
        for (let q = 0; q < 3; q++) color[i * 3 + q] = lerp(c[q], 255, white);
      }
    }
    // Loose dust in and past the last orbit, so the system has no hard edge.
    for (; i < count; i++) {
      const s = i * 1.37 + 11, R = plan.reach * (0.3 + 1.15 * rand(s, 3) ** 0.8), c = hexRgb(plan.bands[Math.floor(rand(s, 13) * plan.bands.length)].member.color);
      const w = (rand(s, 5) > 0.5 ? Math.PI : 0) + Math.log(Math.max(1, R)) * 1.9 + (rand(s, 6) + rand(s, 7) - 1) * 1.1;
      data.set([R * Math.cos(w), (rand(s, 8) + rand(s, 9) - 1) * 0.05 * R, R * Math.sin(w), rand(s, 10), rand(s, 11) * 9], i * 5);
      for (let q = 0; q < 3; q++) color[i * 3 + q] = lerp(c[q], 255, rand(s, 12) * 0.6);
    }
    dust = { count: i, at: data, color };
  };

  /* ---------- planets ---------- */

  const lensCache = new Map<string, Lens>();
  /** Which spot on the globe each dot shows. Only worked out again when the size changes. */
  const makeLens = (R: number, tilt: number, relief: number, old: Lens | null): Lens => {
    const M = Math.ceil(R * (1 + relief * 1.25)) + 1, n = M * 2 + 1, all = n * n;
    const fits = old && old.u.length >= all ? old : null, make = () => new Float32Array(old ? Math.ceil(all * 1.4) : all);
    const L: Lens = { R, M, n, u: fits?.u ?? make(), v: fits?.v ?? make(), nx: fits?.nx ?? make(), ny: fits?.ny ?? make(), nz: fits?.nz ?? make(), up: fits?.up ?? make() };
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    for (let y = -M, k = 0; y <= M; y++) {
      for (let x = -M; x <= M; x++, k++) {
        const d = Math.hypot(x, y) / R;
        let X = x / R, Y = y / R, Z = 0;
        if (d <= 1) {
          Z = Math.sqrt(1 - d * d);
          L.up[k] = 0;
        } else if (d - 1 > relief * 1.25) {
          L.up[k] = -1;
          continue;
        } else {
          X /= d;
          Y /= d;
          L.up[k] = d - 1;
        }
        L.nx[k] = X;
        L.ny[k] = Y;
        L.nz[k] = Z;
        L.v[k] = Math.asin(clamp(-X * st + Y * ct, -1, 1)) / Math.PI + 0.5;
        L.u[k] = Math.atan2(X * ct + Y * st, Z) / TAU + 1;
      }
    }
    return L;
  };
  const lensOf = (b: Body, R: number) => {
    if (R > 24) {
      if (b.lens?.R !== R) b.lens = makeLens(R, b.tilt, b.relief, b.lens);
      return b.lens;
    }
    // Small planets share, because hundreds of them change size together while you zoom.
    const tilt = Math.round(b.tilt * 8) / 8, relief = Math.round(b.relief * 16) / 16, key = `${R}|${tilt}|${relief}`;
    let L = lensCache.get(key);
    if (!L) {
      if (lensCache.size > 900) lensCache.clear();
      lensCache.set(key, (L = makeLens(R, tilt, relief, null)));
    }
    return L;
  };
  const askWorld = (b: Body, detail: boolean, rank: number) => {
    const side = detail ? 'near' : 'far';
    if (b.asked[side] || !b.cover || !b.song.sound) return;
    b.asked[side] = true;
    const look = b.look;
    const width = detail ? 512 : 96;
    helpers.world({ seed: b.seed, colors: b.cover.list, vivid: b.cover.vivid, sound: b.song.sound, width, height: width / 2 }, rank, (world) => {
      if (gone) return;
      if (byId.get(b.song.id) !== b || b.look !== look) return;
      b[side] = world;
      if (!detail) return;
      // Only the last few detailed maps are kept.
      const kept = bodies.filter((o) => o.near && o !== focus).sort((p, q) => q.seen - p.seen);
      for (const o of kept.slice(vw < 700 ? 7 : 14)) {
        o.near = null;
        o.asked.near = false;
      }
    });
  };
  const askFine = (b: Body) => {
    const face = b.face;
    if (!face || face.fine || b.asked.near) return;
    b.asked.near = true;
    void loadFine(face, b.song.art, b.song.hue ?? 0).then(() => {
      b.asked.near = false;
      const kept = bodies.filter((o) => o.face?.fine && o !== focus && o !== b).sort((p, q) => q.seen - p.seen);
      for (const o of kept.slice(vw < 700 ? 7 : 14)) if (o.face) o.face.fine = null;
    }).catch(() => undefined);
  };
  /** A disc, the older versions circling it as little discs, and its waveform around the edge while it plays. */
  const paintDiscSong = (l: Layer, b: Body, face: Face, light: Vec, keep: number, dark: number, deep: number, heard: number) => {
    const R = b.sr, N = b.faces, lean = Math.max(0.25, N[2]);
    const olds = (forward: boolean) => {
      if (R < 11) return;
      for (let i = 1; i < Math.min(5, b.song.versions); i++) {
        const a = clock * 0.28 + i * 2.1 + b.seed, sn = Math.sin(a);
        if (sn > 0 !== forward) continue;
        const [x, y] = ringOf(N, b.sx, b.sy, R)(a + Math.PI / 2, lerp(1.3, 1.62, b.ring) + i * 0.05);
        paintDisc(l.data, W, H, { x, y, R: Math.max(1.8, R * 0.15), N, spin: -b.spin, light, face, peaks: b.song.peaks, sunlit: 0, glint: 0, keep, dark: dark * 0.8, deep: 0 });
      }
    };
    olds(false);
    if (b.ring > 0.03) {
      const spot = ringOf(N, b.sx, b.sy, R), bars = R > 60 ? 150 : R > 24 ? 80 : 40, done = heardColor(b.cover?.vivid);
      for (let k = 0; k < bars; k++) {
        const f = (k + 0.5) / bars, peak = (b.song.peaks[Math.floor(f * b.song.peaks.length)] ?? 0.5) ** 2.2, here = clamp(1 - Math.abs(f - heard) * 26);
        const [x0, y0] = spot(f * TAU, 1.13), [x1, y1] = spot(f * TAU, 1.13 + (0.04 + 0.24 * peak + here * beat * 0.2) * b.ring);
        const now = here > 0.55, gap = (Math.hypot(x0 - b.sx, y0 - b.sy) * TAU) / bars;
        line(l, x0, y0, x1, y1, now || f > heard ? WHITE : done, keep * b.ring * clamp(gap / Math.max(2.4, R * 0.036), 0.2, 1) * (now || f <= heard ? 1 : 0.27) * lerp(1, lean, 0.3), R > 70 ? 2 : 1);
      }
    }
    paintDisc(l.data, W, H, { x: b.sx, y: b.sy, R, N, spin: b.spin, light, face, peaks: b.song.peaks, sunlit: Math.max(b.sunlit, b.heat * 0.8), glint: calm ? 0.32 : (clock * 0.09) % 1, keep, dark, deep });
    olds(true);
    // A hot song wears a warm rim, brighter the hotter it is. Small ones only take on the color.
    if (b.heat > 0.2 && deep < 0.5 && R > 9) {
      const spot = ringOf(N, b.sx, b.sy, R), n = Math.ceil(R * 7);
      for (let i = 0; i < n; i++) {
        const [x, y] = spot((i / n) * TAU, 1 + 1.2 / R), px = Math.round(x), py = Math.round(y);
        if ((px + py) & 1 && b.heat < 0.75) continue;
        dot(l, px, py, b.heat > 0.6 ? GOLD : EMBER, keep * dark * lerp(0.5, 0.95, b.heat));
      }
    }
  };
  const paintWorld = (l: Layer, b: Body, world: World, size: number, light: Vec, turn: number, jump: number, keep: number, dark: number, deep: number, sunlit: number) => {
    const R = size > 40 ? Math.round(size / 2) * 2 : Math.max(2, Math.round(size)), L = lensOf(b, R), { M, n } = L;
    const px = Math.round(b.sx) - M, py = Math.round(b.sy) - M, grow = b.relief * (0.75 + jump * 0.5), TW = world.width, TH = world.height;
    const x0 = Math.max(0, -px), x1 = Math.min(n, W - px), y0 = Math.max(0, -py), y1 = Math.min(n, H - py), d = l.data, bumpy = 1.5 * (R > 26 ? 1 : 0.5);
    // `deep` goes from the even light of the whole system to the hard light of a visit: a black night side,
    // a warm day side and a thin burning edge where the sun catches the air.
    const steps = deep > 0.6 ? 7 : 5, bright = lerp(1, 1.08, deep) * dark, night = lerp(0.085, 0.045, deep) * dark, edge = lerp(0.12, 0.02, deep), cut = lerp(1.3, 1.55, deep);
    const towns = world.kind !== 'gas' && R > 40, rim = R > 9 ? lerp(0.35, 1, deep) * dark : 0;
    // The song you hear catches the sun: warmer where it is lit, a wider burning edge and a gold glint.
    const edgeWide = 0.5 + 0.2 * sunlit, warm = 0.2 * sunlit;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const k = y * n + x;
        if (L.up[k] < 0) continue;
        const grain = BAYER[(y & 3) * 4 + (x & 3)];
        if (grain > keep) continue;
        const u = L.u[k] + turn, t = Math.min(TH - 1, (L.v[k] * TH) | 0) * TW + Math.min(TW - 1, ((u - Math.floor(u)) * TW) | 0);
        // Mountains stick out past the edge of the globe, and jump with the beat.
        if (L.up[k] > 0 && L.up[k] > world.land[t] ** 2.2 * grow) continue;
        const facing = L.nx[k] * light[0] + L.ny[k] * light[1] + L.nz[k] * light[2];
        // Hills only catch light on the day side, so the night side stays dark.
        const lit = clamp((facing - world.slope[t] * bumpy * clamp(facing * 3 + 0.7)) * cut + edge);
        const f = (bright * Math.floor(lit * steps + grain)) / steps, c = t * 3, o = ((py + y) * W + px + x) * 4;
        // Lights come on along the dark side.
        if (towns && L.up[k] === 0 && lit < 0.16 && world.land[t] > 0.3 && scatter(t) > 0.984) {
          d[o] = 255;
          d[o + 1] = 214;
          d[o + 2] = 130;
        } else {
          const glow = rim && L.nz[k] < edgeWide && facing > 0.05 && (1 - L.nz[k] / edgeWide) * facing * rim * (1.5 + sunlit * 0.6) > grain ? rim * 0.62 : sunlit && (facing - 0.9) * 6 * sunlit > grain ? 0.42 * dark : 0;
          const r = Math.min(255, world.color[c] * (f * (1.06 + warm) + night * 0.7)), g = world.color[c + 1] * (f + night * 0.85), b0 = world.color[c + 2] * (f * (0.92 - warm) + night * 1.5);
          d[o] = r + (255 - r) * glow;
          d[o + 1] = g + (206 - g) * glow;
          d[o + 2] = b0 + (138 - b0) * glow;
        }
        d[o + 3] = 255;
      }
    }
  };
  const paintStar = (l: Layer, b: Body, now: number, dark: number, size: number) => {
    const blink = calm ? 0.85 : 0.62 + 0.38 * Math.sin(now / 620 + b.seed), x = Math.round(b.sx), y = Math.round(b.sy), a = blink * dark;
    dot(l, x, y, b.star, 0.35 + a);
    const arms = Math.min(3, Math.round(size * 0.8 + b.firm * 1.4));
    for (let k = 1; k <= arms; k++) for (const [p, q] of [[k, 0], [-k, 0], [0, k], [0, -k]]) dot(l, x + p, y + q, b.star, (a * 0.85) / k);
  };
  /** The song's waveform as a ring. Half goes behind the world, half in front. */
  const paintRing = (l: Layer, b: Body, R: number, forward: boolean, heard: number, light: Vec) => {
    const bars = R > 60 ? 150 : R > 24 ? 80 : 40, roll = b.tilt + 0.28, cr = Math.cos(roll), sr = Math.sin(roll), done = tone(b.cover?.vivid ?? [255, 160, 60], 0.68, 1.2);
    for (let k = 0; k < bars; k++) {
      const f = (k + 0.5) / bars, a = Math.PI / 2 + f * TAU, sn = Math.sin(a), cs = Math.cos(a);
      if (sn > 0 !== forward) continue;
      const peak = (b.song.peaks[Math.floor(f * b.song.peaks.length)] ?? 0.5) ** 2.2, here = clamp(1 - Math.abs(f - heard) * 26);
      const r0 = R * 1.5, r1 = r0 + R * (0.06 + 0.4 * peak + here * beat * 0.3) * b.ring;
      const spot = (r: number) => [b.sx + cs * r * cr - sn * r * 0.27 * sr, b.sy + cs * r * sr + sn * r * 0.27 * cr];
      const [x0, y0] = spot(r0), [x1, y1] = spot(r1), gap = (Math.hypot(sn, cs * 0.27) * r0 * TAU) / bars;
      const c = here > 0.55 || f > heard ? WHITE : done;
      // The world's shadow falls across the part of the ring behind it.
      const ox = (x0 - b.sx) / R, oy = (y0 - b.sy) / R, oz = -sn * 1.45, along = ox * light[0] + oy * light[1] + oz * light[2];
      const shade = along < 0 && Math.hypot(ox - along * light[0], oy - along * light[1], oz - along * light[2]) < 1 ? 0.1 : 1;
      line(l, x0, y0, x1, y1, c, b.ring * clamp(gap / Math.max(2.4, R * 0.036), 0.15, 1) * (f <= heard || here > 0.55 ? 1 : 0.27) * (here > 0.55 ? 1 : lerp(1, shade, near)), R > 70 ? 2 : 1);
    }
  };
  /** Sparks drifting from the sun to the song you hear and, on a visit, a faint shaft of its light. */
  const paintSunlight = (l: Layer, b: Body, sx: number, sy: number, sr: number, near: number) => {
    const dx = b.sx - sx, dy = b.sy - sy, all = Math.hypot(dx, dy) || 1, ux = dx / all, uy = dy / all, start = sr * 1.12, long = all - start - b.sr * 0.6;
    if (long < 6) return;
    const x0 = sx + ux * start, y0 = sy + uy * start;
    if (near > 0.02) {
      const x1 = x0 + ux * long, y1 = y0 + uy * long, w0 = sr * 0.5, w1 = b.sr * 0.8, most = Math.max(w0, w1);
      const left = Math.max(0, Math.floor(Math.min(x0, x1) - most)), right = Math.min(W - 1, Math.ceil(Math.max(x0, x1) + most)), low = Math.min(H - 1, Math.ceil(Math.max(y0, y1) + most));
      for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - most)); y <= low; y++) {
        for (let x = left; x <= right; x++) {
          const f = ((x - x0) * ux + (y - y0) * uy) / long;
          if (f < 0 || f > 1) continue;
          const side = Math.abs((x - x0) * uy - (y - y0) * ux) / lerp(w0, w1, f);
          if (side < 1 && (1 - side) * 0.34 * b.sunlit * near * Math.min(1, f * 6) > BAYER[(y & 3) * 4 + (x & 3)]) dot(l, x, y, GOLD, 0.16);
        }
      }
    }
    for (let i = 0; i < 16; i++) {
      const go = rand(i, 61) + clock * (0.035 + 0.03 * rand(i, 62)), f = go - Math.floor(go), off = (rand(i + Math.floor(go) * 17, 63) - 0.5) * lerp(sr, b.sr * 1.2, f) + Math.sin(clock * 0.5 + i * 2) * 1.5;
      const a = b.sunlit * Math.sin(f * Math.PI) * (0.35 + 0.5 * rand(i, 64)), x = Math.round(x0 + ux * long * f - uy * off), y = Math.round(y0 + uy * long * f + ux * off);
      dot(l, x, y, GOLD, a);
      if (near > 0.5 && i % 4 === 0) { dot(l, x + 1, y, GOLD, a * 0.6); dot(l, x, y + 1, GOLD, a * 0.6); }
    }
  };
  /** One moon for each older version of the song. */
  const paintMoons = (l: Layer, b: Body, R: number, forward: boolean, light: Vec) => {
    if (R < 4) return;
    for (let i = 1; i < Math.min(5, b.song.versions); i++) {
      const a = clock * 0.35 + i * 2.4 + b.seed, sn = Math.sin(a);
      if (sn > 0 !== forward) continue;
      const d = R * (1.3 + i * 0.08), x = b.sx + Math.cos(a) * d, y = b.sy - Math.cos(a) * d * 0.3 + sn * d * 0.22, r = Math.max(0.6, R * 0.085);
      ball(l, x, y, r, [34, 35, 46]);
      if (r > 1) ball(l, x + light[0] * r * 0.34, y + light[1] * r * 0.34, r * 0.66, [206, 196, 184]);
    }
  };

  /* ---------- camera ---------- */

  const place = (b: Body): Vec => {
    // A new song flies out of the sun in a spiral.
    const out = b.born ? clamp((performance.now() - b.born) / 2600) : 1, far = 1 - (1 - out) ** 3;
    if (out >= 1) b.born = 0;
    const R = b.R * lerp(0.05, 1, far), a = b.angle - (1 - far) * 3.2 + (clock * 0.07) / b.R;
    const x0 = R * Math.cos(a), z0 = R * Math.sin(a), z = z0 * Math.cos(b.lean);
    return [x0 * Math.cos(b.node) + z * Math.sin(b.node), z0 * Math.sin(b.lean), -x0 * Math.sin(b.node) + z * Math.cos(b.node)];
  };
  /** Where the camera should be to look at a world up close, with the sun off to the left. */
  const closeUp = (b: Body): View => {
    const p = place(b), small = vw < 700, want = small ? Math.min(vw * 0.27, vh * 0.17) : Math.min(vh * 0.27, vw * 0.2);
    return {
      x: p[0], y: p[1], z: p[2], yaw: Math.atan2(-p[2], -p[0]) - Math.PI / 2 - (small ? 0.24 : 0.55) + cam.sideYaw, pitch: (small ? 0.2 : 0.1) + cam.sidePitch,
      D: (b.r * TRUE_SIZE * lensF()) / want, ox: small ? 0 : vw * 0.13, oy: small ? -vh * 0.17 : -vh * 0.03,
    };
  };
  const wide = (): View => ({ x: cam.x, y: 0, z: cam.z, yaw: cam.yaw, pitch: cam.pitch, D: cam.D, ox: -insets.right / 2, oy: (insets.top - insets.bottom) / 2 });
  const between = (a: View, b: View, t: number): View => {
    const m = (k: keyof View) => lerp(a[k], b[k], t);
    return { x: m('x'), y: m('y'), z: m('z'), pitch: m('pitch'), ox: m('ox'), oy: m('oy'), yaw: a.yaw + turnTo(a.yaw, b.yaw) * t, D: Math.exp(lerp(Math.log(a.D), Math.log(b.D), t)) };
  };

  /* ---------- names ---------- */

  const spare: HTMLButtonElement[] = [];
  const nameFor = (b: Body) => {
    if (b.label) return b.label;
    const el = spare.pop() ?? document.createElement('button');
    el.type = 'button';
    el.textContent = b.song.title;
    el.style.setProperty('--who', b.song.memberId ? `rgb(${b.color.join(' ')})` : '#fff');
    el.onclick = () => on.open(b.song);
    el.onpointerenter = el.onfocus = () => setHot(b);
    el.onpointerleave = el.onblur = () => setHot(null);
    el.classList.remove('is-gone');
    at.names.append(el);
    return (b.label = el);
  };
  const dropName = (b: Body) => {
    const el = b.label;
    if (!el) return;
    b.label = null;
    el.classList.add('is-gone');
    setTimeout(() => { el.remove(); if (spare.length < 30) spare.push(el); }, 160);
  };
  const nameSpot = (b: Body) => (discs ? {
    x: b.sx * PX - b.wide / 2, y: (b.sy + (b.above ? -1 : 1) * (b.sr * dropOf(b.faces) * lerp(1.04, 1.42, b.ring) + 2)) * PX - (b.above ? 20 : 0),
  } : { x: b.sx * PX - b.wide / 2, y: (b.sy + b.sr * (1.1 + b.relief) + 2 + (b.ring > 0.3 ? b.sr * 0.6 : 0)) * PX });
  const pickNames = (sunBoxes: { x: number; y: number; w: number; h: number }[]) => {
    const most = near > 0.3 ? 0 : vw < 700 ? 6 : 14, taken = [...sunBoxes];
    const score = (b: Body) => (b === hot ? 1e6 : b.song.id === play?.id ? 1e5 : 0) + b.sr * (1 + b.firm * 0.9 + b.heat * 3) * (b.label ? 1.4 : 1);
    const lined = bodies.filter((b) => b.on && (b === hot || b.song.id === play?.id || ((b.sr > (vw < 700 ? 3.4 : 4.2) || b.heat > 0.4 || !!only) && !(only && b.song.memberId !== only)))).sort((p, q) => score(q) - score(p));
    const chosen = new Set<Body>();
    for (const b of lined) {
      if (chosen.size >= most) break;
      const fits = () => {
        const s = nameSpot(b), box = { x: s.x - 5, y: s.y - 2, w: b.wide + 10, h: 20 };
        if (box.x < 4 || box.x + box.w > vw - insets.right - 4 || box.y < insets.top || box.y > vh - insets.bottom - 24) return null;
        if (b !== hot && taken.some((o) => box.x < o.x + o.w && box.x + box.w > o.x && box.y < o.y + o.h && box.y + box.h > o.y)) return null;
        // Not across the face of a nearer planet either.
        if (b !== hot && bodies.some((o) => o !== b && o.on && o.sr > 7 && Math.abs(o.sx * PX - (s.x + b.wide / 2)) < o.sr * PX * 0.8 + b.wide * 0.3 && Math.abs(o.sy * PX - s.y - 8) < o.sr * PX * 0.8)) return null;
        return box;
      };
      let box = fits();
      if (!box && discs) {
        b.above = !b.above;
        box = fits();
        if (!box) b.above = false;
      }
      if (!box) continue;
      taken.push(box);
      chosen.add(b);
    }
    for (const b of bodies) if (chosen.has(b)) nameFor(b); else dropName(b);
  };

  /* ---------- one frame ---------- */

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const began = performance.now(), dt = Math.min(80, now - last), k = 1 - Math.exp(-dt / 130), slow = 1 - Math.exp(-dt / (group?.open ? 2200 : 700));
    last = now;
    if (!plan || !group) return;
    if (!calm) { clock += dt / 1000; flow += dt * 0.00055; }
    if (flight < 1) flight = calm ? 1 : Math.min(1, flight + dt / 2300);
    cam.yaw += (cam.toYaw - cam.yaw) * k;
    cam.pitch += (cam.toPitch - cam.pitch) * k;
    if (glide < 1) {
      glide = Math.min(1, glide + dt / 1300);
      cam.D = Math.exp(lerp(Math.log(glideFrom), Math.log(cam.toD), ease(glide)));
    } else cam.D += (cam.toD - cam.D) * k;
    cam.x += (cam.toX - cam.x) * k;
    cam.z += (cam.toZ - cam.z) * k;
    const target = focus ? closeUp(focus) : wide(), v = flight < 1 && from ? between(from, target, ease(flight)) : target;
    viewNow = v;
    near = lerp(nearFrom, focus ? 1 : 0, ease(flight));
    if (leaving && flight >= 1) leaving = null;

    const current = play ? byId.get(play.id) : undefined, time = play?.time() ?? 0;
    beat = calm ? 0 : lerp(beat, play?.playing && current ? bassAt(soundFor === current.song.id ? sound : null, current.song.peaks, time, current.song.seconds) : 0, 0.4);

    const F = lensF() / PX, cx = W / 2 + v.ox / PX, cy = H / 2 + v.oy / PX;
    const sy = Math.sin(v.yaw), cY = Math.cos(v.yaw), sp = Math.sin(v.pitch), cp = Math.cos(v.pitch);
    const view = (x: number, y: number, z: number, out: Vec) => {
      x -= v.x;
      y -= v.y;
      z -= v.z;
      const z1 = -x * sy + z * cY;
      out[0] = x * cY + z * sy;
      out[1] = y * cp + z1 * sp;
      out[2] = v.D - y * sp + z1 * cp;
    };
    const sunAt: Vec = [0, 0, 0];
    view(0, 0, 0, sunAt);
    const seen = sunAt[2] > 0.8, sf = F / Math.max(0.8, sunAt[2]), full = plan.sun * sf, most = Math.min(vh * 0.135, vw * 0.19) / PX;
    // Beside a world that orbits close in, the sun shrinks back instead of filling the screen.
    const sr = lerp(full, Math.min(full, most), near), sx = cx + sunAt[0] * sf, syy = cy - sunAt[1] * sf;
    /** Pulled right back, dust glows and everything else thins out. */
    const galaxy = clamp(Math.log(v.D / home) / Math.log(2.4)), p: Vec = [0, 0, 0];

    paintSkies(dt);
    dimSky();
    paintLights(v, now);
    front.ints.fill(0);

    // dust
    const shine = lerp(0.78, 1.15, galaxy) * (1 - near * 0.65) * clamp(v.D / (home * 0.45), 0.25, 1) * (only ? 0.45 : 1);
    const spin = calm ? 0 : clock * 0.006, cs = Math.cos(spin), sn = Math.sin(spin);
    for (let i = 0, o = 0; i < dust.count; i++, o += 5) {
      const x = dust.at[o], z = dust.at[o + 2];
      view(x * cs - z * sn, dust.at[o + 1], x * sn + z * cs, p);
      if (p[2] < 0.8) continue;
      const f = F / p[2], X = Math.round(cx + p[0] * f), Y = Math.round(cy - p[1] * f), b = dust.at[o + 3];
      const a = shine * (0.2 + 0.8 * b * b) * (calm ? 0.8 : 0.72 + 0.28 * Math.sin(now / 800 + dust.at[o + 4]));
      dot(p[2] > sunAt[2] ? back : front, X, Y, dust.color, a, i * 3);
    }

    // orbits: solid behind new songs, breaking up into dots as they age
    const settle = 1 - Math.exp(-dt / 500);
    for (const b of bodies) {
      b.R += (b.to.R - b.R) * slow;
      b.angle += turnTo(b.angle, b.to.angle) * slow;
      b.lean += (b.to.lean - b.lean) * slow;
      b.node += turnTo(b.node, b.to.node) * slow;
      b.heat += (b.hot - b.heat) * slow;
      if (b.born) continue;
      const lit = b === hot || b.song.id === play?.id, dim = only && b.song.memberId !== only ? 0.22 : 1;
      const firm = lit ? Math.max(0.85, b.firm) : b.firm, a = (0.27 + 0.42 * firm) * (1 - near * 0.8) * dim * lerp(1, 0.55, galaxy), full = lerp(0.45, 1, Math.min(1, firm * 1.35));
      const steps = Math.max(3, Math.ceil((b.arc / TAU) * 96)), turn = b.angle + (clock * 0.07) / b.R;
      const cl = Math.cos(b.lean), sl = Math.sin(b.lean), cn = Math.cos(b.node), nn = Math.sin(b.node);
      let X0 = 0, Y0 = 0, pen = false, count = 0;
      for (let i = 0; i <= steps; i++) {
        const w = turn - (i / steps) * b.arc, x0 = b.R * Math.cos(w), z0 = b.R * Math.sin(w), z = z0 * cl;
        view(x0 * cn + z * nn, z0 * sl, -x0 * nn + z * cn, p);
        if (p[2] < 0.8) { pen = false; continue; }
        const f = F / p[2], X = cx + p[0] * f, Y = cy - p[1] * f;
        if (pen && !((X < 0 && X0 < 0) || (Y < 0 && Y0 < 0) || (X > W && X0 > W) || (Y > H && Y0 > H))) {
          const l = p[2] > sunAt[2] ? back : front, long = Math.max(1, Math.round(Math.max(Math.abs(X - X0), Math.abs(Y - Y0))));
          if (long < 900) {
            for (let s = 0; s < long; s++, count++) {
              if (DASH[count & 7] > full) continue;
              const x = Math.round(X0 + ((X - X0) * s) / long), y = Math.round(Y0 + ((Y - Y0) * s) / long);
              dot(l, x, y, b.color, a);
              if (firm > 0.55) dot(l, x, y + 1, b.color, a * (firm - 0.5) * 0.8);
            }
          }
        }
        X0 = X;
        Y0 = Y;
        pen = true;
      }
    }

    // planets, furthest first. Coming closer opens up the space between them faster than it makes them grow.
    const size = TRUE_SIZE ** near * lerp(clamp(v.D / home, 0.08, 1) ** 0.4, 1, near);
    for (const b of bodies) {
      const [x, y, z] = place(b);
      view(x, y, z, b.q);
      if (discs) b.faces = poseOf(b.seed, clock, [x, y, z], { yaw: v.yaw, pitch: v.pitch, sideYaw: cam.sideYaw, sidePitch: cam.sidePitch }, b === (focus ?? leaving) ? near : 0);
      b.on = b.q[2] > lerp(0.5, 0.04, near);
      if (!b.on) { b.sr = 0; continue; }
      const f = F / b.q[2];
      b.sx = cx + b.q[0] * f;
      b.sy = cy - b.q[1] * f;
      b.sr = b.r * size * f;
      b.on = b.sx > -b.sr * 2 && b.sx < W + b.sr * 2 && b.sy > -b.sr * 2 && b.sy < H + b.sr * 2;
    }
    const order = bodies.filter((b) => b.on).sort((a, b) => b.q[2] - a.q[2]), star = focus ?? leaving;
    for (const b of order) {
      const q = b.q, R = b.sr, l = q[2] > sunAt[2] ? back : front, mine = b === current;
      b.ring += ((mine ? 1 : 0) - b.ring) * settle;
      const basks = mine && play?.playing ? 1 : 0;
      b.sunlit = calm || Math.abs(basks - b.sunlit) < 0.004 ? basks : b.sunlit + (basks - b.sunlit) * (1 - Math.exp(-dt / 900));
      const dark = (only && b.song.memberId !== only ? 0.3 : 1) * (b === star ? 1 : lerp(group.open && !mine && b !== hot ? lerp(0.7, 1, Math.max(b.heat, b.firm * 0.7)) : 1, 0.6, near));
      // Whatever drifts between you and the world you are visiting gives way.
      const blocks = star && b !== star && q[2] < star.q[2] + star.r * size, keep = Math.min(blocks ? 1 - near * 1.1 : 1, clamp((190 - R) / 40));
      if (keep <= 0) continue;
      const world = R >= DETAIL ? b.near ?? b.far : b.far;
      if (R >= DETAIL || b === focus) { b.seen = now; if (discs) askFine(b); else askWorld(b, true, b === focus ? 0 : 1); }
      if (discs) {
        // Every disc drifts round slowly. The one you hear speeds up, but not so much that its cover smears.
        b.rate += ((mine && play?.playing ? 0.62 : 0.1) - b.rate) * settle;
        if (!calm) b.spin += (b.rate * dt) / 1000;
      }
      if (R < STAR || !(discs ? b.face : world)) {
        paintStar(l, b, now, dark, world || b.face || R < STAR ? R : 2);
        continue;
      }
      // Light comes from the sun, plus a little from where you stand.
      let L: Vec = [sunAt[0] - q[0], q[1] - sunAt[1], q[2] - sunAt[2]];
      const m = Math.hypot(...L) || 1;
      L = [L[0] / m, L[1] / m - 0.15, L[2] / m + (b === star ? lerp(0.95, 0.72, near) : 0.95)];
      const m2 = Math.hypot(...L);
      L = [L[0] / m2, L[1] / m2, L[2] / m2];
      const heard = mine && b.song.seconds ? time / b.song.seconds : 0, turn = calm ? b.seed : clock * 0.012 + b.seed * 0.13;
      if (b.sunlit && seen) paintSunlight(l, b, sx, syy, sr, near);
      if (discs && b.face) {
        paintDiscSong(l, b, b.face, L, keep, dark, b === star ? near : 0, heard);
        if (b === hot && !focus) {
          const spot = ringOf(b.faces, b.sx, b.sy, R), out = 1 + 4 / R;
          for (let i = 0, n = Math.ceil(R * 7); i < n; i += 2) { const [x, y] = spot((i / n) * TAU, out); dot(l, Math.round(x), Math.round(y), b.color, 1); }
        }
        continue;
      }
      if (!world) continue;
      if (b.ring > 0.03) paintRing(l, b, R, false, heard, L);
      paintMoons(l, b, R, false, L);
      paintWorld(l, b, world, R, L, turn, mine ? beat : 0, keep, dark, b === star ? lerp(0.35, 1, near) : 0.35, b.sunlit);
      if (R < STAR + 1.4 && b.firm > 0.3) paintStar(l, b, now, dark * 0.5, R);
      paintMoons(l, b, R, true, L);
      if (b.ring > 0.03) paintRing(l, b, R, true, heard, L);
      if (b === hot && !focus) for (let i = 0, n = Math.ceil(R * 7); i < n; i += 2) dot(l, Math.round(b.sx + Math.cos((i / n) * TAU) * (R * (1 + b.relief) + 3)), Math.round(b.sy + Math.sin((i / n) * TAU) * (R * (1 + b.relief) + 3)), b.color, 1);
    }
    back.g.putImageData(back.image, 0, 0);
    front.g.putImageData(front.image, 0, 0);

    // the sun, between the two pictures
    const wideSun = sr * SUN_REACH, showSun = seen && sx + wideSun > 0 && sx - wideSun < W && syy + wideSun > 0 && syy - wideSun < H;
    at.sun.style.visibility = showSun ? '' : 'hidden';
    if (showSun) {
      liquid ??= createLiquidSun(at.sun, AMBER, () => undefined);
      // Its fire comes into view as you get closer, a little at a time.
      const big = sr * PX, soft = (t: number) => t * t * (3 - 2 * t);
      const detail = Math.max(soft(clamp((big - 58) / 110)), near * soft(clamp((big - 24) / 50)));
      liquid?.update({ width: W, height: H, x: sx, y: syy, r: sr, yaw: v.yaw, pitch: v.pitch, spin: clock, flow, detail });
    }

    // names
    const title = at.names.querySelector<HTMLElement>('[data-sun]');
    const sunBoxes: { x: number; y: number; w: number; h: number }[] = [];
    // Song names stay off the sun as well as off its name.
    if (seen) sunBoxes.push({ x: (sx - sr) * PX, y: (syy - sr) * PX, w: sr * 2 * PX, h: sr * 2 * PX });
    if (title) {
      const show = showSun && near < 0.2;
      title.style.opacity = show ? '1' : '0';
      if (show) {
        const w = title.offsetWidth, h = title.offsetHeight, x = sx * PX - w / 2, under = sr * 1.25;
        // Pulled right back, the name moves below the whole system.
        const y = (syy + lerp(under, plan.reach * sf * (Math.sin(v.pitch) + 0.16) + 6, clamp(galaxy * 2))) * PX;
        title.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        sunBoxes.push({ x: x - 4, y, w: w + 8, h });
      }
    }
    if (now > pickAt) { pickAt = now + 160; pickNames(sunBoxes); }
    for (const b of bodies) {
      if (!b.label) continue;
      const s = nameSpot(b);
      b.label.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      b.label.classList.toggle('is-hot', b === hot);
    }
    if (hot) on.hover(focus || !hot.on ? null : hot.song, hot.sx * PX, hot.sy * PX, hot.sr * PX);

    const cost = performance.now() - began;
    spent.frames++;
    spent.ms += cost;
    spent.worst = Math.max(spent.worst, cost);
  };

  /* ---------- touch and mouse ---------- */

  const setHot = (b: Body | null) => {
    if (b === hot) return;
    hot = b;
    pickAt = 0;
    at.front.style.cursor = b ? 'pointer' : '';
    if (!b) on.hover(null, 0, 0, 0);
  };
  const under = (x: number, y: number, slack: number) => {
    let best: Body | null = null, score = Infinity;
    for (const b of bodies) {
      if (!b.on || (only && b.song.memberId !== only)) continue;
      const dx = x / PX - b.sx, dy = y / PX - b.sy;
      let d = Math.hypot(dx, dy) - b.sr;
      if (discs && b.sr && d < b.sr) {
        const reach = reachOf(b.faces, dx / b.sr, dy / b.sr);
        d = reach > 1 ? Math.hypot(dx, dy) * (1 - 1 / reach) : -1;
      }
      if (d > slack) continue;
      const s = d < 0 ? b.q[2] - 1000 : d;
      if (s < score) { score = s; best = b; }
    }
    return best;
  };
  /** Zooms towards the spot under the pointer, so you can dive into any part of a big system. */
  const zoom = (by: number, x: number, y: number) => {
    if (!plan) return;
    const before = cam.toD, D = clamp(before * by, Math.min(home * 0.4, 2.3 * plan.scale + plan.sun), home * 2.6);
    const v = wide(), F = lensF(), X = (x - vw / 2 - v.ox) / F, Y = (vh / 2 + v.oy - y) / F, sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
    const flat = sp - Y * cp;
    if (by < 1 && Math.abs(flat) > 0.12) {
      const z1 = (Y * before) / flat, x1 = X * (before + z1 * cp), sy = Math.sin(cam.yaw), cY = Math.cos(cam.yaw), t = 1 - D / before;
      cam.toX += (x1 * cY - z1 * sy) * t;
      cam.toZ += (x1 * sy + z1 * cY) * t;
      const far = Math.hypot(cam.toX, cam.toZ), most = plan.reach;
      if (far > most) { cam.toX *= most / far; cam.toZ *= most / far; }
    } else if (by > 1) {
      // Coming back out, the sun drifts back to the middle.
      const left = clamp((home - D) / Math.max(0.01, home - before));
      cam.toX *= left;
      cam.toZ *= left;
    }
    cam.toD = D;
  };

  const fingers = new Map<number, { x: number; y: number }>();
  let moved = 0, pinch = 0, touch = false;
  const down = (e: PointerEvent) => {
    if (!fingers.size) moved = 0;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    touch = e.pointerType === 'touch';
    pinch = 0;
    at.front.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const was = fingers.get(e.pointerId);
    if (!was) return void (e.pointerType !== 'touch' && setHot(focus ? null : under(e.clientX, e.clientY, 4)));
    const dx = e.clientX - was.x, dy = e.clientY - was.y;
    was.x = e.clientX;
    was.y = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    if (fingers.size > 1) {
      moved = 99;
      const [a, b] = [...fingers.values()], wide = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch && !focus) zoom(pinch / wide, (a.x + b.x) / 2, (a.y + b.y) / 2);
      pinch = wide;
      return;
    }
    if (moved < 5) return;
    if (focus) {
      cam.sideYaw = clamp(cam.sideYaw - dx * 0.004, -0.9, 0.9);
      cam.sidePitch = clamp(cam.sidePitch + dy * 0.004, -0.5, 1);
    } else {
      cam.toYaw -= dx * 0.005;
      cam.toPitch = clamp(cam.toPitch + dy * 0.005, 0.06, 1.5);
    }
  };
  const up = (e: PointerEvent) => {
    const had = fingers.delete(e.pointerId);
    pinch = 0;
    if (!had || e.type === 'pointercancel' || moved > 6 || focus) return;
    const b = under(e.clientX, e.clientY, touch ? 12 : 4);
    if (b) on.open(b.song);
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    if (focus) return void (e.deltaY > 30 && flight >= 1 && on.leave());
    zoom(Math.exp(clamp(e.deltaY, -90, 90) * (e.ctrlKey ? 0.008 : 0.0016)), e.clientX, e.clientY);
  };
  const out = () => { if (!fingers.size) setHot(null); };
  at.front.addEventListener('pointerdown', down);
  at.front.addEventListener('pointermove', move);
  at.front.addEventListener('pointerup', up);
  at.front.addEventListener('pointercancel', up);
  at.front.addEventListener('pointerleave', out);
  at.front.addEventListener('wheel', wheel, { passive: false });
  addEventListener('resize', resize);

  /* ---------- what the page can do ---------- */

  const fill = (b: Body, rank: number, song = b.song) => {
    const look = b.look;
    if (discs) {
      void loadFace(song.thumb ?? song.art, song.hue ?? 0).then((face) => {
        if (!gone && byId.get(song.id) === b && b.look === look) b.face = face;
      }).catch(() => undefined);
    }
    void coverColors(song.thumb ?? song.art, song.hue ?? 0).then((cover) => {
      if (gone || byId.get(song.id) !== b || b.look !== look) return;
      b.cover = cover;
      const glow = b.hot;
      b.star = tone(cover.vivid, 0.72, 1.1).map((v, k) => lerp(v, GOLD[k], glow * 0.7)) as Rgb;
      if (!discs) askWorld(b, false, rank);
    }).catch(() => undefined);
  };
  const setGroup = (next: Group) => {
    const same = group?.id === next.id, now = performance.now();
    group = next;
    plan = layOut(next, Date.now());
    if (!same) {
      helpers.clear();
      bodies.forEach(dropName);
      byId.clear();
      focus = leaving = hot = null;
      only = null;
      near = nearFrom = 0;
      flight = 1;
    }
    const colors = new Map(next.members.map((m) => [m.id, hexRgb(m.color)]));
    const keep = new Set(next.songs.map((s) => s.id));
    for (const b of bodies) if (!keep.has(b.song.id)) { dropName(b); byId.delete(b.song.id); }
    bodies = next.songs.map((song, i) => {
      const o = (plan as Layout).orbits.get(song.id)!, to = { R: o.R, angle: o.angle, lean: o.lean, node: o.node };
      let b = byId.get(song.id);
      if (!b) {
        const seed = seedOf(song.id), color = colors.get(song.memberId) ?? [200, 210, 255];
        b = {
          song, seed, color, R: o.R, angle: o.angle, lean: o.lean, node: o.node, to, arc: o.arc, firm: o.firm, r: 1, tilt: (rand(seed, 3) - 0.5) * 0.7,
          relief: 0, look: 0, cover: null, star: tone(color, 0.75), near: null, far: null, asked: { near: false, far: false },
          seen: 0, lens: null, born: same ? now : 0, ring: 0, sunlit: 0, heat: o.heat, hot: o.heat, q: [0, 0, 9], sx: 0, sy: 0, sr: 0, on: false, label: null, wide: Math.ceil(ruler.measureText(song.title).width) + 22,
          face: null, spin: (rand(seed, 43) - 0.5) * 0.9, rate: 0.1, faces: [0, 0, 1], above: false,
        };
        byId.set(song.id, b);
        fill(b, same ? 0 : 2 + i);
      }
      const old = b.song;
      if (old.art !== song.art || old.sound?.map !== song.sound?.map) {
        b.look++;
        b.asked = { near: false, far: false };
        b.near = null;
        fill(b, 0, song);
      }
      if (b.label && old.title !== song.title) dropName(b);
      b.wide = Math.ceil(ruler.measureText(song.title).width) + 22;
      Object.assign(b, { relief: song.sound && !discs ? reliefOf(song.sound) : 0, song, to, arc: o.arc, firm: o.firm, hot: o.heat, r: sizeOf(song.seconds) * (1 + o.heat * lerp(0.35, 0.85, (plan as Layout).full)) * (plan as Layout).scale * (vw < 700 ? 1.25 : 1) * (discs ? lerp(DISC_SIZE[0], DISC_SIZE[1], (plan as Layout).full) : 1) });
      return b;
    });
    const zoomed = same ? cam.toD / home : 1;
    if (!same) {
      cam.toPitch = vw < 700 ? 1.08 : 0.68;
      cam.toX = cam.toZ = cam.x = cam.z = 0;
    }
    home = homeDistance();
    cam.toD = home * zoomed;
    if (!same) {
      cam.pitch = cam.toPitch;
      // Arrive from a little further out.
      cam.D = calm ? cam.toD : cam.toD * 1.9;
    }
    // A few plays move songs about, but the sky and its dust only change when the system itself does.
    const shape = `${next.id} ${next.songs.length} ${next.members.length}`;
    if (shape === drawn) return;
    drawn = shape;
    makeDust();
    askSky();
  };

  resize();
  raf = requestAnimationFrame(frame);

  return {
    setGroup,
    visit(id: string) {
      const b = byId.get(id);
      if (!b || b === focus) return;
      from = viewNow;
      nearFrom = near;
      leaving = null;
      focus = b;
      flight = 0;
      cam.sideYaw = cam.sidePitch = 0;
      setHot(null);
      askSongSky(b);
      if (discs) askFine(b); else askWorld(b, true, 0);
    },
    goHome() {
      if (!focus) {
        cam.toD = home;
        cam.toX = cam.toZ = 0;
        return;
      }
      from = viewNow;
      nearFrom = near;
      leaving = focus;
      focus = null;
      flight = 0;
      cam.yaw = cam.toYaw = from?.yaw ?? cam.yaw;
      cam.D = cam.toD = home;
      cam.x = cam.z = cam.toX = cam.toZ = 0;
    },
    setPlaying(next: Playing | null) {
      const id = next?.id ?? '';
      play = next;
      if (id === soundFor || !next) return;
      soundStop?.abort();
      soundStop = new AbortController();
      soundFor = id;
      sound = null;
      const song = byId.get(id)?.song;
      // A disc's ring moves with the saved waveform, which saves fetching the whole song a second time.
      if (song && !discs) void loadSongSound(song.url, song.seconds, soundStop.signal).then((s) => { if (soundFor === id) sound = s; });
    },
    /** True once there is a sky and a system to show. */
    ready: () => !!sky && !!plan,
    /** Glides in to the usual view from far out. */
    approach() {
      if (calm || focus || !plan) return;
      glideFrom = home * 2.6;
      cam.D = glideFrom;
      glide = 0;
    },
    /** Lights up one member's band and quiets the rest. */
    showOnly(memberId: string | null) { only = memberId; pickAt = 0; },
    zoomBy(by: number) { zoom(by, vw / 2 - insets.right / 2, vh / 2); },
    /** Room taken by boxes on the page, so the system sits in what is left. */
    setInsets(next: { right: number; bottom: number; top: number }) {
      const zoomed = cam.toD / home;
      insets = next;
      home = homeDistance();
      cam.toD = home * zoomed;
    },
    /** How long frames take, for testing. */
    timing() {
      const t = { frames: spent.frames, average: spent.ms / Math.max(1, spent.frames), worst: spent.worst, ready: bodies.filter((b) => (discs ? b.face : b.far)).length, songs: bodies.length };
      spent.frames = spent.ms = spent.worst = 0;
      return t;
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(raf);
      helpers.stop();
      soundStop?.abort();
      liquid?.dispose();
      bodies.forEach((b) => b.label?.remove());
      spare.forEach((el) => el.remove());
      at.front.removeEventListener('pointerdown', down);
      at.front.removeEventListener('pointermove', move);
      at.front.removeEventListener('pointerup', up);
      at.front.removeEventListener('pointercancel', up);
      at.front.removeEventListener('pointerleave', out);
      at.front.removeEventListener('wheel', wheel);
      removeEventListener('resize', resize);
    },
  };
}
export type Scene = ReturnType<typeof createScene>;
