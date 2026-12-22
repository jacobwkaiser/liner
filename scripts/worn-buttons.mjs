// Draws the scuffed, glossy button faces in public/ui: grey (worn-*) and orange (hot-*). Run: node scripts/worn-buttons.mjs
// Each picture is used as a nine-slice border-image at half size (12px slices, 6px borders).
// The middle stretches to the button's height, so the shine always stops halfway down.
import sharp from 'sharp';

const EDGE = 12;
const W = 800 + EDGE * 2;
const H = 56 + EDGE * 2;
const FACE = [196, 193, 186];
const HOT = [255, 134, 38];

// Shine as [stop, r, g, b, strength], top to bottom, with a hard line at the middle.
const SHINE = {
  grey: [[0, 255, 255, 255, 0.72], [0.49, 255, 255, 255, 0.3], [0.5, 20, 30, 60, 0.12], [0.8, 20, 30, 60, 0.02], [1, 255, 255, 255, 0.3]],
  greyDown: [[0, 20, 30, 60, 0.26], [0.49, 20, 30, 60, 0.12], [0.5, 20, 30, 60, 0.22], [1, 255, 255, 255, 0.12]],
  hot: [[0, 255, 240, 215, 0.66], [0.49, 255, 200, 140, 0.26], [0.5, 240, 90, 0, 0.26], [1, 255, 190, 110, 0.3]],
  hotDown: [[0, 120, 40, 0, 0.3], [1, 120, 40, 0, 0.1]],
};

function shineAt(stops, t) {
  const j = Math.max(1, stops.findIndex((s) => s[0] >= t));
  const [a, b] = [stops[j - 1], stops[j]];
  const f = (t - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((v, k) => v + (b[k + 1] - v) * f);
}

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noise(rand, size) {
  const cols = Math.ceil(W / size) + 2;
  const grid = Float32Array.from({ length: cols * (Math.ceil(H / size) + 2) }, rand);
  const smooth = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const gx = Math.floor(x / size), gy = Math.floor(y / size);
    const fx = smooth(x / size - gx), fy = smooth(y / size - gy);
    const at = (i, j) => grid[(gy + j) * cols + gx + i];
    return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
  };
}

async function draw(name, seed, down, hot = false) {
  const shine = SHINE[`${hot ? 'hot' : 'grey'}${down ? 'Down' : ''}`];
  const rand = random(seed);
  const [patch, mid, fine, grit] = [46, 13, 4, 1.7].map((size) => noise(rand, size));
  const px = Buffer.alloc(W * H * 4);

  const scratches = Array.from({ length: 18 }, () => ({
    x: rand() * W, y: rand() * H, dx: 1, dy: (rand() - 0.5) * 1.1, len: 18 + rand() * 80, light: rand() > 0.45, a: 0.18 + rand() * 0.4,
  }));
  const scratch = new Float32Array(W * H);
  for (const s of scratches) {
    for (let i = 0; i < s.len; i++) {
      if (rand() < 0.16) continue;
      const x = Math.round(s.x + s.dx * i), y = Math.round(s.y + s.dy * i);
      if (x >= 0 && y >= 0 && x < W && y < H) scratch[y * W + x] = (s.light ? 1 : -1) * s.a;
    }
  }

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const [l, t, r, b] = [x, y, W - 1 - x, H - 1 - y];
      const edge = Math.min(l, t, r, b);
      const corner = Math.min(l, r) + Math.min(t, b);
      const lit = Math.min(l, t) < Math.min(r, b);

      // Raised (or pressed) edge, two steps like an old system button.
      let v = 0;
      if (edge < 3) v = lit !== down ? 56 : -112;
      else if (edge < 6) v = lit !== down ? 30 : -62;
      if (down && edge >= 6) v -= 26;

      // Grime in soft patches, then specks. The label sits in the middle, so keep that band clean.
      const off = Math.abs(y - H / 2) / 2;
      const clear = Math.min(1, Math.max(0.12, (off - 5) / 9));
      const worn = patch(x, y) * 0.6 + mid(x, y) * 0.4;
      v += (mid(x, y) - 0.5) * 14 + (rand() - 0.5) * 12;
      v += scratch[i] * 95 * Math.max(0.35, clear);
      if (worn > 0.5 && fine(x, y) * 0.5 + grit(x, y) * 0.5 > 0.86 - (worn - 0.5) * 0.9 * clear) v -= 78 * clear + 10;

      // Missing chips along the edges and corners, so the outline is not perfectly straight.
      const bite = Math.max(0, worn - 0.4) * 7 * fine(x, y) + (grit(x, y) > 0.84 ? 0.9 : 0);
      const nick = 5 * mid(x, y) - 0.5;
      const gone = edge < bite - 0.5 || corner < nick;

      const o = i * 4;
      const gloss = edge >= 4 ? shineAt(shine, (y - 4) / (H - 9)) : null;
      const k0 = (191 + v) / 192;
      FACE.forEach((c, k) => {
        let n = c + v - (k === 2 && v < -30 ? 3 : 0);
        // Orange keeps the grey's shading: dark marks darken it, bright edges fade towards white.
        if (hot) n = HOT[k] * Math.min(k0, 1) + (255 - HOT[k]) * Math.min(Math.max(0, k0 - 1) * 2.2, 1) * 0.7;
        if (gloss) n += (gloss[k] - n) * gloss[3];
        px[o + k] = Math.max(0, Math.min(255, n));
      });
      px[o + 3] = gone ? 0 : 255;
    }
  }
  await sharp(px, { raw: { width: W, height: H, channels: 4 } })
    .png({ palette: true, colours: 96, compressionLevel: 9 })
    .toFile(`public/ui/${hot ? 'hot' : 'worn'}-${name}${down ? '-down' : ''}.png`);
}

for (const [name, seed] of [['a', 11], ['b', 47], ['c', 203]]) {
  await draw(name, seed, false);
  await draw(name, seed, true);
}
await draw('a', 11, false, true);
await draw('a', 11, true, true);
