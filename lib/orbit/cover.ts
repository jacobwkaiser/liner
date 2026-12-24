/** Finds the main colors of a cover, for its planet. */
import { lum, sat, type Rgb } from './world';

/** Six main colors, darkest first, and the strongest one. */
export type CoverColors = { list: Rgb[]; vivid: Rgb };

const pixels = new Map<string, Promise<Rgb[]>>();
const read = (url: string) => {
  let p = pixels.get(url);
  if (!p) {
    p = (async () => {
      const n = 40, img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url;
      await img.decode();
      const cv = document.createElement('canvas');
      cv.width = cv.height = n;
      const g = cv.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      g.drawImage(img, 0, 0, n, n);
      const d = g.getImageData(0, 0, n, n).data;
      return Array.from({ length: n * n }, (_, i): Rgb => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
    })();
    pixels.set(url, p);
  }
  return p;
};

/** The same turn around the color wheel as CSS `hue-rotate`. */
export function spinHue(c: Rgb, degrees: number): Rgb {
  if (!degrees) return c;
  const a = (degrees * Math.PI) / 180, s = Math.sin(a), k = Math.cos(a), [r, g, b] = c;
  return [
    r * (0.213 + k * 0.787 - s * 0.213) + g * (0.715 - k * 0.715 - s * 0.715) + b * (0.072 - k * 0.072 + s * 0.928),
    r * (0.213 - k * 0.213 + s * 0.143) + g * (0.715 + k * 0.285 + s * 0.14) + b * (0.072 - k * 0.072 - s * 0.283),
    r * (0.213 - k * 0.213 - s * 0.787) + g * (0.715 - k * 0.715 + s * 0.715) + b * (0.072 + k * 0.928 + s * 0.072),
  ].map((v) => Math.min(255, Math.max(0, v))) as Rgb;
}

const found = new Map<string, CoverColors>();
export async function coverColors(url: string, hue: number): Promise<CoverColors> {
  let base = found.get(url);
  if (!base) {
    const pts = [...(await read(url))].sort((a, b) => lum(a) - lum(b)), k = 6;
    let mid = Array.from({ length: k }, (_, i) => pts[Math.floor(((i + 0.5) / k) * pts.length)]);
    const vivid = [...pts].sort((a, b) => sat(b) * lum(b) - sat(a) * lum(a))[20];
    mid[3] = vivid;
    for (let round = 0; round < 9; round++) {
      const sum = mid.map(() => [0, 0, 0, 0]);
      for (const p of pts) {
        let best = 0, near = Infinity;
        mid.forEach((m, i) => {
          const q = (p[0] - m[0]) ** 2 + (p[1] - m[1]) ** 2 + (p[2] - m[2]) ** 2;
          if (q < near) { near = q; best = i; }
        });
        for (let i = 0; i < 3; i++) sum[best][i] += p[i];
        sum[best][3]++;
      }
      mid = mid.map((m, i) => (sum[i][3] ? (sum[i].slice(0, 3).map((v) => v / sum[i][3]) as Rgb) : m));
    }
    base = { list: mid.sort((a, b) => lum(a) - lum(b)), vivid };
    found.set(url, base);
    pixels.delete(url);
  }
  return { list: base.list.map((c) => spinHue(c, hue)), vivid: spinHue(base.vivid, hue) };
}
