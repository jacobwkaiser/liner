/**
 * What a song sounds like, moment by moment, so the sun can move with it. The song is studied on its
 * own, apart from the player, so nothing here can interrupt or change what you hear.
 */

export const BANDS = 16;
/** One moment holds: the 16 bands from low to high, the bass, the overall energy, and a drum hit. */
const STRIDE = BANDS + 3;
const RATE = 22050;
const SIZE = 1024;
const HOP = SIZE / 2;
/** Longer or heavier songs move with their saved waveform instead. */
const MAX_SECONDS = 15 * 60;
const MAX_BYTES = 90 * 1024 * 1024;

export type SongSound = { moments: Float32Array; count: number };
export type SoundMoment = { bands: Float32Array; low: number; energy: number; hit: number };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** An in-place fast Fourier transform of SIZE points. */
function makeFft() {
  const bits = Math.log2(SIZE);
  const order = Uint16Array.from({ length: SIZE }, (_, i) => {
    let r = 0;
    for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
    return r;
  });
  const cos = Float32Array.from({ length: SIZE / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / SIZE));
  const sin = Float32Array.from({ length: SIZE / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / SIZE));
  return (re: Float32Array, im: Float32Array) => {
    for (let i = 0; i < SIZE; i++) {
      const j = order[i];
      if (j > i) {
        const t = re[i];
        re[i] = re[j];
        re[j] = t;
      }
    }
    for (let half = 1; half < SIZE; half *= 2) {
      const step = SIZE / (half * 2);
      for (let start = 0; start < SIZE; start += half * 2) {
        for (let k = 0; k < half; k++) {
          const a = start + k;
          const b = a + half;
          const c = cos[k * step];
          const s = sin[k * step];
          const x = re[b] * c + im[b] * s;
          const y = im[b] * c - re[b] * s;
          re[b] = re[a] - x;
          im[b] = im[a] - y;
          re[a] += x;
          im[a] += y;
        }
      }
    }
  };
}

async function study(url: string, signal: AbortSignal): Promise<SongSound | null> {
  // The player may have left a copy in the browser that this page is not allowed to read, so ask again if so.
  const res = await fetch(url, { signal }).catch(() => fetch(url, { signal, cache: 'reload' }));
  if (!res.ok || Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) {
    void res.body?.cancel();
    return null;
  }
  const file = await res.arrayBuffer();
  if (signal.aborted) return null;
  const audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(file);
  if (signal.aborted) return null;

  const left = audio.getChannelData(0);
  const right = audio.numberOfChannels > 1 ? audio.getChannelData(1) : left;
  const count = Math.max(0, Math.floor((left.length - SIZE) / HOP));
  const moments = new Float32Array(count * STRIDE);
  const fft = makeFft();
  const re = new Float32Array(SIZE);
  const im = new Float32Array(SIZE);
  const smooth = new Float32Array(SIZE / 2);
  const level = new Float32Array(SIZE / 2);
  const taper = Float32Array.from({ length: SIZE }, (_, i) => {
    const a = (2 * Math.PI * i) / SIZE;
    return 0.42 - 0.5 * Math.cos(a) + 0.08 * Math.cos(2 * a);
  });
  const bin = RATE / SIZE;
  const span = (from: number, to: number) => {
    const a = Math.max(1, Math.floor(from / bin));
    return [a, Math.min(SIZE / 2, Math.max(a + 1, Math.ceil(to / bin)))] as const;
  };
  const average = ([a, b]: readonly [number, number]) => {
    let sum = 0;
    for (let i = a; i < b; i++) sum += level[i];
    return sum / (b - a);
  };
  const spans = Array.from({ length: BANDS }, (_, i) => span(45 * 220 ** (i / BANDS), 45 * 220 ** ((i + 1) / BANDS)));
  const bass = span(35, 150);
  const dt = HOP / RATE;
  const tops = new Float32Array(BANDS).fill(0.12);
  let bassTop = 0.2;
  let bassWas = 0;
  let usual = 0;
  let lastHit = -1;
  let rest = performance.now();

  for (let n = 0; n < count; n++) {
    let sum = 0;
    for (let i = 0, at = n * HOP; i < SIZE; i++, at++) {
      const v = (left[at] + right[at]) / 2;
      sum += v * v;
      re[i] = v * taper[i];
    }
    im.fill(0);
    fft(re, im);
    for (let i = 0; i < SIZE / 2; i++) {
      smooth[i] = smooth[i] * 0.33 + (Math.hypot(re[i], im[i]) / SIZE) * 0.67;
      level[i] = clamp01((20 * Math.log10(smooth[i] + 1e-9) + 100) / 70);
    }
    const o = n * STRIDE;
    // Each part of the sound is measured against its own loudest recent moment, so quiet mixes still move.
    for (let i = 0; i < BANDS; i++) {
      const v = average(spans[i]);
      tops[i] = Math.max(v, tops[i] * Math.exp(-dt / 14), 0.12);
      moments[o + i] = clamp01((v / tops[i] - 0.58) / 0.42) ** 1.4 * clamp01(tops[i] * 2.5);
    }
    const kick = average(bass);
    bassTop = Math.max(kick, bassTop * Math.exp(-dt / 12), 0.2);
    moments[o + BANDS] = clamp01((kick / bassTop - 0.72) / 0.28) ** 1.3;
    moments[o + BANDS + 1] = Math.sqrt(sum / SIZE);
    // A drum hit is a jump in the bass that stands out from the usual ones.
    const jump = Math.max(0, kick - bassWas);
    bassWas += (kick - bassWas) * 0.72;
    if (jump > usual * 2 + 0.035 && (n - lastHit) * dt > 0.17) {
      lastHit = n;
      moments[o + BANDS + 2] = Math.min(1, Math.max(0.35, jump * 5));
    }
    usual += (jump - usual) * (1 - Math.exp(-dt / 0.8));
    // Work in short bursts so the page never stutters.
    if (performance.now() - rest > 5) {
      await new Promise((r) => setTimeout(r, 0));
      if (signal.aborted) return null;
      rest = performance.now();
    }
  }

  // Energy is set against the loudest part of the whole song, so verses stay calm and choruses let go.
  const loud = Float32Array.from({ length: count }, (_, n) => moments[n * STRIDE + BANDS + 1]).sort();
  const top = Math.max(0.01, loud[Math.floor(count * 0.95)] ?? 0);
  for (let n = 0; n < count; n++) {
    const o = n * STRIDE + BANDS + 1;
    moments[o] = clamp01((moments[o] / top - 0.25) / 0.65);
  }
  return { moments, count };
}

const known = new Map<string, SongSound | null>();

/** Studies a song and remembers the last few. Gives null when it can't be studied. */
export async function loadSongSound(url: string, seconds: number, signal: AbortSignal): Promise<SongSound | null> {
  const before = known.get(url);
  if (before !== undefined) return before;
  if (seconds > MAX_SECONDS || typeof OfflineAudioContext === 'undefined') return null;
  let sound: SongSound | null = null;
  try {
    sound = await study(url, signal);
  } catch (err) {
    if (!signal.aborted) console.warn('The sun could not study this song, so it follows the saved waveform.', err);
  }
  if (signal.aborted) return null;
  known.set(url, sound);
  if (known.size > 8) known.delete(known.keys().next().value as string);
  return sound;
}

/** Reads a song at the exact playing time. Returns the same object each time, so drawing allocates nothing. */
export function createSoundReader() {
  const moment: SoundMoment = { bands: new Float32Array(BANDS), low: 0, energy: 0, hit: 0 };
  let from: SongSound | null = null;
  let last = -1;
  return {
    at(sound: SongSound, time: number): SoundMoment {
      const { moments, count } = sound;
      const n = Math.min(count - 1, Math.max(0, Math.floor((time * RATE) / HOP)));
      moment.hit = 0;
      if (count < 1) return moment;
      // Catch every drum hit since the last look, but not the ones skipped over by seeking.
      if (from === sound && n > last && n - last < 12) {
        for (let i = last + 1; i <= n; i++) moment.hit = Math.max(moment.hit, moments[i * STRIDE + BANDS + 2]);
      }
      from = sound;
      last = n;
      const o = n * STRIDE;
      for (let i = 0; i < BANDS; i++) moment.bands[i] = moments[o + i];
      moment.low = moments[o + BANDS];
      moment.energy = moments[o + BANDS + 1];
      return moment;
    },
    /** Until the song is studied, or when it can't be, the saved waveform gives a rough idea of it. */
    rough(peaks: number[], time: number, seconds: number): SoundMoment {
      const peak = peaks.length ? peaks[Math.min(peaks.length - 1, Math.floor((time / (seconds || 1)) * peaks.length))] : 0.6;
      const level = clamp01(peak) ** 2.2;
      for (let i = 0; i < BANDS; i++) moment.bands[i] = level * (0.4 + 0.4 * Math.sin(time * (2.1 + i * 0.37) + i * 1.9));
      moment.low = level * (0.4 + 0.3 * Math.sin(time * 5));
      moment.energy = level * 0.8;
      moment.hit = 0;
      from = null;
      return moment;
    },
  };
}
