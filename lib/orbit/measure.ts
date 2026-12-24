/**
 * Listens to a whole song once and writes down what its planet needs: a small map of its sound, how
 * punchy it is and how much bass it has. The result is saved with the song, so it only happens once.
 */
import { makeFft, unpack } from './songSound';
import type { SoundPrint } from './world';

const RATE = 22050, SIZE = 2048, HOP = 512, MOMENTS = 160, PITCHES = 24;

/** Lets the page breathe. Unlike a timer, it keeps its pace when the tab is in the background. */
const rest = () => new Promise<void>((done) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); done(); };
  port2.postMessage(0);
});

export async function measureSong(url: string, signal: AbortSignal): Promise<SoundPrint | null> {
  const audio = await unpack(url, signal);
  if (!audio) return null;
  const left = audio.getChannelData(0), right = audio.numberOfChannels > 1 ? audio.getChannelData(1) : left;
  const count = Math.floor((left.length - SIZE) / HOP) + 1;
  if (count < MOMENTS) return quiet();

  const fft = makeFft(SIZE), re = new Float32Array(SIZE), im = new Float32Array(SIZE), power = new Float32Array(SIZE / 2 + 1);
  const taper = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (SIZE - 1)));
  const edge = Array.from({ length: PITCHES + 1 }, (_, i) => 45 * 200 ** (i / PITCHES));
  const spans = edge.slice(0, -1).map((a, i) => {
    const bins: number[] = [];
    for (let k = 0; k <= SIZE / 2; k++) if ((k * RATE) / SIZE >= a && (k * RATE) / SIZE < Math.max(edge[i + 1], a + 11)) bins.push(k);
    return bins;
  });
  const sums = new Float64Array(MOMENTS * PITCHES), held = new Float64Array(MOMENTS), was = new Float64Array(PITCHES);
  let low = 0, total = 0, jumps = 0, slot = 0, began = performance.now();
  for (let n = 0; n < count; n++) {
    for (let i = 0, at = n * HOP; i < SIZE; i++, at++) re[i] = ((left[at] + right[at]) / 2) * taper[i];
    im.fill(0);
    fft(re, im);
    for (let k = 0; k <= SIZE / 2; k++) power[k] = re[k] * re[k] + im[k] * im[k];
    while (slot < MOMENTS - 1 && n >= Math.floor(((slot + 1) * count) / MOMENTS)) slot++;
    held[slot]++;
    for (let p = 0; p < PITCHES; p++) {
      let v = 0;
      for (const k of spans[p]) v += power[k];
      v /= spans[p].length || 1;
      sums[slot * PITCHES + p] += v;
      total += v;
      if (p < 8) low += v;
      const loud = Math.log(v + 1e-6);
      if (n) jumps += Math.max(0, loud - was[p]);
      was[p] = loud;
    }
    if (performance.now() - began > 6) {
      await rest();
      if (signal.aborted) return null;
      began = performance.now();
    }
  }
  if (total < 1e-3) return quiet();

  // Each pitch is set against its own average, so every song fills its map whatever its mix.
  const level = sums.map((v, i) => 10 * Math.log10(v / (held[Math.floor(i / PITCHES)] || 1) + 1e-9));
  const top = level.reduce((a, b) => Math.max(a, b), -Infinity), clamp = (v: number) => Math.min(1, Math.max(0, v));
  const n = level.map((v) => clamp((v - top + 62) / 62)), usual = Array.from({ length: PITCHES }, (_, p) => {
    let sum = 0;
    for (let t = 0; t < MOMENTS; t++) sum += n[t * PITCHES + p];
    return sum / MOMENTS;
  });
  const map = Array.from(n, (v, i) => Math.floor(clamp(0.45 + (v - usual[i % PITCHES]) * 2.2 + (v - 0.5) * 0.35) * 35).toString(36)).join('');
  return { map, hits: Math.round((jumps / ((count - 1) * PITCHES)) * 1000) / 1000, bass: Math.round((low / total) * 1000) / 1000 };
}

/** A silent or tiny file still gets a plain planet. */
const quiet = (): SoundPrint => ({ map: '8'.repeat(MOMENTS * PITCHES), hits: 0.15, bass: 0.9 });
